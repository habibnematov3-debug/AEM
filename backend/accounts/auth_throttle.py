"""Limits on wrong passwords and on sign-up and password-reset emails.

The counters live in the database because every Vercel instance has its own
memory, so Django's default cache would give each instance a separate limit.
"""
import ipaddress
from datetime import timedelta

from django.conf import settings
from django.db import connection
from django.db.models import F
from django.utils import timezone
from django.utils.crypto import salted_hmac

from .models import AuthRateLimit


HOUR = timedelta(hours=1)
DAY = timedelta(days=1)
# (requests, window) for one mailbox and one kind of email.
MAILBOX_LIMITS = ((5, HOUR), (10, DAY))
# Wrong passwords for one address, from everywhere together. Anyone can use
# these up for someone else's address, so the window is short and there is no
# daily limit. Google sign-in and password reset never look at this counter.
WRONG_PASSWORD_LIMIT = 10
WRONG_PASSWORD_WINDOW = timedelta(minutes=15)


class RateLimited(Exception):
    def __init__(self, retry_after):
        super().__init__('Too many requests. Please try again later.')
        self.retry_after = retry_after


def client_network(request):
    """The visitor's IP address; for IPv6 the /64 network one subscriber gets."""
    address = request.META.get('REMOTE_ADDR', '')
    if settings.IS_HOSTED:
        # Vercel replaces this header, so visitors cannot forge it there.
        address = request.META.get('HTTP_X_FORWARDED_FOR', '').split(',')[0].strip() or address

    try:
        parsed = ipaddress.ip_address(address)
    except ValueError:
        return address
    if parsed.version == 6:
        return str(ipaddress.ip_network(f'{parsed}/64', strict=False))
    return address


def _counter_key(scope, value):
    # Hashed, so the table does not hold a list of addresses.
    return salted_hmac('accounts.auth-throttle', f'{scope}:{value}', algorithm='sha256').hexdigest()


def _delete_old_counters():
    AuthRateLimit.objects.filter(window_started_at__lt=timezone.now() - DAY).delete()


def _count_request(scope, value, limit, window):
    """Count one request and raise RateLimited when it is over the limit.

    Returns what ``uncount`` needs to take the request back.
    """
    now = timezone.now()
    key = _counter_key(scope, value)
    window_floor = now - window

    # One statement, so parallel requests cannot slip past the limit.
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO auth_rate_limits AS counter (key, window_started_at, hits)
            VALUES (%s, %s, 1)
            ON CONFLICT (key) DO UPDATE SET
                hits = CASE WHEN counter.window_started_at <= %s THEN 1 ELSE counter.hits + 1 END,
                window_started_at = CASE
                    WHEN counter.window_started_at <= %s THEN EXCLUDED.window_started_at
                    ELSE counter.window_started_at
                END
            RETURNING hits, window_started_at
            """,
            [key, now, window_floor, window_floor],
        )
        hits, window_started_at = cursor.fetchone()

    if hits > limit:
        raise RateLimited(max(1, int((window_started_at + window - now).total_seconds())))
    return key, window_started_at


def uncount(*counted):
    for key, window_started_at in counted:
        # A counter that has started a new window no longer holds this request.
        AuthRateLimit.objects.filter(key=key, window_started_at=window_started_at).update(hits=F('hits') - 1)


def limit_auth_email(request, purpose, email):
    _delete_old_counters()
    _count_request('network', client_network(request), settings.AEM_AUTH_EMAILS_PER_IP_PER_HOUR, HOUR)
    for limit, window in MAILBOX_LIMITS:
        _count_request(f'{purpose}:{int(window.total_seconds())}', email.lower(), limit, window)


def _password_key_parts(email):
    # Upper case, because that is how the database compares addresses when it
    # looks for the account. Lower case would give lookalike spellings of one
    # address (a dotless i, for example) a counter each.
    return 'password:email', email.upper()


def count_password_guess(request, email):
    """Count a guess as wrong before the password is checked.

    Counting first keeps parallel guesses within the limit. The caller gives
    the result to ``uncount`` when the password turns out to be right.
    """
    _delete_old_counters()
    network = _count_request(
        'password:network',
        client_network(request),
        settings.AEM_WRONG_PASSWORDS_PER_IP,
        WRONG_PASSWORD_WINDOW,
    )
    try:
        mailbox = _count_request(*_password_key_parts(email), WRONG_PASSWORD_LIMIT, WRONG_PASSWORD_WINDOW)
    except RateLimited:
        # No password gets checked, so one person who keeps trying does not use
        # up the limit of everyone on the same Wi-Fi.
        uncount(network)
        raise
    return network, mailbox


def forget_wrong_passwords(email):
    AuthRateLimit.objects.filter(key=_counter_key(*_password_key_parts(email))).delete()
