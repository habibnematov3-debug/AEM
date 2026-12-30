from django.conf import settings
from django.core import signing

from .models import AEMUser


AUTH_TOKEN_SALT = 'accounts.auth-token'


class AuthTokenError(Exception):
    pass


def issue_auth_token(user):
    return signing.dumps(
        {'user_id': user.id, 'v': user.auth_version},
        salt=AUTH_TOKEN_SALT,
        compress=True,
    )


def get_session_owner(user_id, auth_version):
    """The active user behind a session, or None once the session was revoked."""
    return AEMUser.objects.filter(id=user_id, auth_version=auth_version, is_active=True).first()


def get_token_user(token):
    """The active user a token belongs to. Raises AuthTokenError if it is no longer good."""
    try:
        payload = signing.loads(
            token,
            salt=AUTH_TOKEN_SALT,
            max_age=settings.AEM_AUTH_TOKEN_MAX_AGE_SECONDS,
        )
    except signing.SignatureExpired as exc:
        raise AuthTokenError('Your sign-in token has expired. Please sign in again.') from exc
    except signing.BadSignature as exc:
        raise AuthTokenError('Your sign-in token is invalid. Please sign in again.') from exc

    user_id = payload.get('user_id')
    if not user_id:
        raise AuthTokenError('Your sign-in token is invalid. Please sign in again.')

    # Tokens from before versions existed count as version 0, like the accounts.
    user = get_session_owner(int(user_id), payload.get('v', 0))
    if user is None:
        raise AuthTokenError('You were signed out. Please sign in again.')
    return user
