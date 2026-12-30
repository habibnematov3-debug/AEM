from django.urls import path

from .views import (
    AuthProvidersAPIView,
    CurrentUserAPIView,
    GoogleAuthAPIView,
    LoginAPIView,
    LogoutAPIView,
    PasswordResetAPIView,
    PasswordResetConfirmAPIView,
    SignUpAPIView,
    SignUpConfirmAPIView,
    SignUpResendAPIView,
)

urlpatterns = [
    path('providers/', AuthProvidersAPIView.as_view(), name='auth-providers'),
    path('signup/', SignUpAPIView.as_view(), name='signup'),
    path('signup/confirm/', SignUpConfirmAPIView.as_view(), name='signup-confirm'),
    path('signup/resend/', SignUpResendAPIView.as_view(), name='signup-resend'),
    path('password-reset/', PasswordResetAPIView.as_view(), name='password-reset'),
    path('password-reset/confirm/', PasswordResetConfirmAPIView.as_view(), name='password-reset-confirm'),
    path('google/', GoogleAuthAPIView.as_view(), name='google-auth'),
    path('login/', LoginAPIView.as_view(), name='login'),
    path('logout/', LogoutAPIView.as_view(), name='logout'),
    path('me/', CurrentUserAPIView.as_view(), name='current-user'),
]
