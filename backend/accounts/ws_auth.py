"""WebSocket authentication using the same signed bearer token as the REST API.

The frontend connects to ``/ws/notifications/?token=<auth token>``. Browsers
cannot set an Authorization header on WebSocket requests, so the token is read
from the query string and resolved to an ``AEMUser``.
"""

from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from django.contrib.auth.models import AnonymousUser

from .auth_tokens import AuthTokenError, read_auth_token
from .models import AEMUser


class _AuthenticatedAEMUser:
    """Thin wrapper so consumers can use ``user.is_anonymous`` like Django users."""

    is_anonymous = False
    is_authenticated = True

    def __init__(self, user):
        self._user = user

    def __getattr__(self, name):
        return getattr(self._user, name)


def resolve_token_user(token):
    """Return the active AEMUser for a signed auth token, or AnonymousUser."""
    try:
        user_id = read_auth_token(token)
    except AuthTokenError:
        return AnonymousUser()

    user = AEMUser.objects.filter(id=user_id, is_active=True).first()
    return _AuthenticatedAEMUser(user) if user else AnonymousUser()


_get_user = database_sync_to_async(resolve_token_user)


class TokenAuthMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        query = parse_qs(scope.get('query_string', b'').decode())
        token = (query.get('token') or [''])[0].strip()
        scope = dict(scope)
        scope['user'] = await _get_user(token) if token else AnonymousUser()
        return await self.app(scope, receive, send)
