"""Which email addresses may create a new AEM account.

New accounts can use any Gmail address or a university address
(AEM_ALLOWED_EMAIL_DOMAINS, default ``gmail.com,ajou.uz``). Owner emails (AEM_OWNER_EMAILS) are always allowed.
Accounts that already exist keep signing in as before.
"""
from django.conf import settings


def allowed_email_domains():
    return tuple(getattr(settings, 'AEM_ALLOWED_EMAIL_DOMAINS', ()))


def is_allowed_signup_email(email):
    normalized = (email or '').strip().lower()
    if not normalized or '@' not in normalized:
        return False

    if normalized in getattr(settings, 'AEM_OWNER_EMAILS', ()):
        return True

    domains = allowed_email_domains()
    if not domains:
        return True

    domain = normalized.rsplit('@', 1)[1]
    return any(domain == allowed or domain.endswith(f'.{allowed}') for allowed in domains)


def signup_email_error_message():
    domains = ' or '.join(f'@{domain}' for domain in allowed_email_domains())
    return f'Please sign up with one of these email addresses: {domains}.'
