"""Sign-up and password reset with a one-time code sent by email.

A code only works together with ``public_id``, which is given to the browser
that asked for it. So a stranger who starts a sign-up with someone else's
address gains nothing when the owner reads that email or enters its code in
their own sign-up. (A link in the email would confirm the stranger's sign-up
with one careless click.)

Nothing here tells the requester whether the address has an account: the
answer is the same, one email goes out either way, and only the email differs.
"""
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac

from .account_security import revoke_sessions
from .auth_emails import RESET_CODE, RESET_NO_ACCOUNT, SIGNUP_ACCOUNT_EXISTS, SIGNUP_CODE, send_auth_email
from .auth_throttle import forget_wrong_passwords
from .models import AEMUser, EmailCode, UserSettings


CODE_LENGTH = 6
CODE_LIFETIME = timedelta(minutes=15)
MAX_ATTEMPTS = 5
# How long an unfinished request is kept, so that a new code can still be sent.
REQUEST_LIFETIME = timedelta(days=1)


class EmailCodeError(Exception):
    """``code`` is what the front end translates; the message is the fallback."""

    MESSAGES = {
        'email_unavailable': ('We could not send the email. Try again later or sign in with Google.', 503),
        'code_invalid': ('This code is not correct. Check the newest email from us.', 400),
        'code_expired': ('This code no longer works. Ask for a new one.', 400),
        'request_expired': ('This request is too old. Please start again.', 400),
        'account_exists': ('This email already has an account. Sign in or reset the password.', 409),
        'account_inactive': ('This account is inactive.', 403),
    }

    def __init__(self, code):
        message, self.status_code = self.MESSAGES[code]
        super().__init__(message)
        self.code = code


def _find_user(email):
    return AEMUser.objects.filter(email__iexact=email).first()


def _new_code():
    return ''.join(secrets.choice('0123456789') for _ in range(CODE_LENGTH))


def _hash_code(public_id, code):
    return salted_hmac('accounts.email-code', f'{public_id}:{code}', algorithm='sha256').hexdigest()


def _send(kind, row, code):
    sent = send_auth_email(
        kind,
        recipient=row.email,
        language_code=row.language_code,
        code=code,
        minutes=int(CODE_LIFETIME.total_seconds() // 60),
    )
    if not sent:
        raise EmailCodeError('email_unavailable')


def ensure_email_available():
    """Without email nobody can be confirmed, so nothing may start."""
    if not settings.AEM_EMAIL_ENABLED:
        raise EmailCodeError('email_unavailable')


def _start(kind, **fields):
    now = timezone.now()
    EmailCode.objects.filter(created_at__lt=now - REQUEST_LIFETIME).delete()

    public_id = secrets.token_urlsafe(24)
    code = _new_code()
    row = EmailCode.objects.create(
        public_id=public_id,
        code_hash=_hash_code(public_id, code),
        expires_at=now + CODE_LIFETIME,
        created_at=now,
        **fields,
    )
    _send(kind, row, code)
    return row


def start_signup(*, full_name, email, password, language_code):
    # Hashed in both cases, so that the response time says nothing either.
    password_hash = make_password(password)
    account_exists = _find_user(email) is not None
    return _start(
        SIGNUP_ACCOUNT_EXISTS if account_exists else SIGNUP_CODE,
        purpose=EmailCode.Purposes.SIGNUP,
        email=email,
        full_name=full_name,
        password_hash=None if account_exists else password_hash,
        language_code=language_code,
    )


def get_pending_signup(public_id):
    row = EmailCode.objects.filter(
        public_id=public_id,
        purpose=EmailCode.Purposes.SIGNUP,
        created_at__gte=timezone.now() - REQUEST_LIFETIME,
    ).first()
    if row is None:
        raise EmailCodeError('request_expired')
    return row


def resend_signup_code(row):
    code = _new_code()
    row.code_hash = _hash_code(row.public_id, code)
    row.attempts = 0
    row.expires_at = timezone.now() + CODE_LIFETIME
    row.save(update_fields=['code_hash', 'attempts', 'expires_at'])
    _send(SIGNUP_CODE if row.password_hash else SIGNUP_ACCOUNT_EXISTS, row, code)
    return row


def start_password_reset(*, email, language_code):
    return _start(
        RESET_CODE if _find_user(email) is not None else RESET_NO_ACCOUNT,
        purpose=EmailCode.Purposes.PASSWORD_RESET,
        email=email,
        language_code=language_code,
    )


def _check_code(public_id, purpose, code):
    # The try is counted before the code is compared, so parallel guesses
    # cannot get more tries than allowed.
    open_rows = EmailCode.objects.filter(
        public_id=public_id,
        purpose=purpose,
        expires_at__gt=timezone.now(),
        attempts__lt=MAX_ATTEMPTS,
    )
    if not open_rows.update(attempts=F('attempts') + 1):
        raise EmailCodeError('code_expired')

    row = EmailCode.objects.filter(public_id=public_id).first()
    if row is None:
        raise EmailCodeError('code_expired')
    if not constant_time_compare(row.code_hash, _hash_code(public_id, code)):
        raise EmailCodeError('code_expired' if row.attempts >= MAX_ATTEMPTS else 'code_invalid')
    return row


def _use_up(row):
    """Codes work once. The pending name and password go with the row."""
    deleted, _ = EmailCode.objects.filter(id=row.id).delete()
    if not deleted:
        raise EmailCodeError('code_expired')


def confirm_signup(public_id, code):
    row = _check_code(public_id, EmailCode.Purposes.SIGNUP, code)
    if not row.password_hash:
        # The address already had an account and no code was sent.
        raise EmailCodeError('code_invalid')

    now = timezone.now()
    try:
        with transaction.atomic():
            _use_up(row)
            # Someone may have signed in with Google meanwhile.
            if _find_user(row.email) is not None:
                raise EmailCodeError('account_exists')

            user = AEMUser.objects.create(
                full_name=row.full_name,
                email=row.email,
                password_hash=row.password_hash,
                role=AEMUser.Roles.STUDENT,
                is_active=True,
                email_verified_at=now,
                last_seen_at=now,
                created_at=now,
                updated_at=now,
            )
            UserSettings.objects.create(
                user=user,
                notifications_enabled=True,
                theme=UserSettings.Themes.LIGHT,
                language_code=row.language_code,
                profile_image_url=None,
                created_at=now,
                updated_at=now,
            )
    except IntegrityError as exc:
        raise EmailCodeError('account_exists') from exc
    return user


def confirm_password_reset(public_id, code, password):
    row = _check_code(public_id, EmailCode.Purposes.PASSWORD_RESET, code)

    now = timezone.now()
    with transaction.atomic():
        _use_up(row)
        user = AEMUser.objects.select_for_update().filter(email__iexact=row.email).first()
        if user is None:
            raise EmailCodeError('code_invalid')
        if not user.is_active:
            raise EmailCodeError('account_inactive')

        user.set_password(password)
        user.email_verified_at = user.email_verified_at or now
        user.last_seen_at = now
        user.updated_at = now
        revoke_sessions(user)
        user.save(
            update_fields=['password_hash', 'email_verified_at', 'auth_version', 'last_seen_at', 'updated_at'],
        )
        # Other codes sent for this account are of no use now.
        EmailCode.objects.filter(
            purpose=EmailCode.Purposes.PASSWORD_RESET,
            email__iexact=row.email,
        ).delete()
        # Guesses at the old password must not block the new one on another device.
        forget_wrong_passwords(user.email)
    return user
