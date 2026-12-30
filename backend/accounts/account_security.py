"""Ending sessions, and handing an account to the person who owns its mailbox."""
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction


logger = logging.getLogger(__name__)


def _close_live_connections(user_id):
    try:
        async_to_sync(get_channel_layer().group_send)(f'user_{user_id}', {'type': 'session_revoked'})
    except Exception:
        logger.exception('Could not close live connections of user %s', user_id)


def revoke_sessions(user):
    """Make every token and session cookie issued so far stop working.

    The caller saves ``auth_version`` in the same transaction.
    """
    user.auth_version += 1
    transaction.on_commit(lambda: _close_live_connections(user.id))


def claim_with_google(user, now):
    """Mark the mailbox as confirmed after Google vouched for it.

    If it never was confirmed, whoever chose the password may be a stranger who
    typed this address, so that password and its sessions end here. Returns the
    changed field names.
    """
    if user.email_verified_at is not None:
        return []

    user.email_verified_at = now
    if not user.has_usable_password():
        return ['email_verified_at']

    user.set_unusable_password()
    revoke_sessions(user)
    return ['email_verified_at', 'password_hash', 'auth_version']
