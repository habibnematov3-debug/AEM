"""Signing in with an email address and a password.

The answer and the time it takes are the same whether or not the address has an
account, so signing in cannot be used to find out who is registered.
"""
from django.contrib.auth.hashers import make_password

from .auth_throttle import count_password_guess, uncount
from .models import AEMUser


class PasswordSignInError(Exception):
    """``code`` is what the front end translates; the message is the fallback."""

    MESSAGES = {
        'wrong_password': 'Invalid email or password.',
        'account_inactive': 'This account is inactive.',
    }

    def __init__(self, code):
        super().__init__(self.MESSAGES[code])
        self.code = code


def _password_matches(user, password):
    if user is None:
        # Takes as long as checking a real password.
        make_password(password)
        return False
    return user.check_password(password)


def sign_in_with_password(request, email, password):
    counted = count_password_guess(request, email)

    user = AEMUser.objects.filter(email__iexact=email).first()
    if not _password_matches(user, password):
        raise PasswordSignInError('wrong_password')

    uncount(*counted)
    if not user.is_active:
        raise PasswordSignInError('account_inactive')
    return user
