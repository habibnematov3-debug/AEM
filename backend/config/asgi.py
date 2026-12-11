"""
ASGI config for config project.

Serves HTTP (Django) and WebSocket (Django Channels) traffic. Vercel uses this
entrypoint because ASGI_APPLICATION is set in settings.
"""

import os

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')

from django.core.asgi import get_asgi_application

# Initialize Django before importing code that uses the app registry.
django_asgi_application = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter

from accounts.routing import websocket_urlpatterns
from accounts.ws_auth import TokenAuthMiddleware

application = ProtocolTypeRouter({
    'http': django_asgi_application,
    'websocket': TokenAuthMiddleware(
        URLRouter(websocket_urlpatterns)
    ),
})
