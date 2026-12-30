import os
from pathlib import Path
from email.utils import formataddr, parseaddr

import dj_database_url

BASE_DIR = Path(__file__).resolve().parent.parent


def load_env_file(path):
    if not path.exists():
        return

    for raw_line in path.read_text(encoding='utf-8').splitlines():
        line = raw_line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue

        key, value = line.split('=', 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def get_bool_env(name, default=False):
    value = os.getenv(name)
    if value is None:
        return default
    return value.lower() in {'1', 'true', 'yes', 'on'}


def get_list_env(name, default):
    value = os.getenv(name)
    if not value:
        return default
    return [item.strip() for item in value.split(',') if item.strip()]


def merge_list_env(name, default):
    merged = list(default)
    for value in get_list_env(name, []):
        if value not in merged:
            merged.append(value)
    return merged


def get_str_env(name, default):
    value = os.getenv(name)
    return value if value is not None else default


load_env_file(BASE_DIR / '.env')


# Hosted environments (Vercel sets VERCEL=1, Render sets RENDER=true).
ON_VERCEL = bool(os.getenv('VERCEL'))
ON_RENDER = bool(os.getenv('RENDER'))
IS_HOSTED = ON_VERCEL or ON_RENDER

SECRET_KEY = os.getenv('DJANGO_SECRET_KEY', '')
if not SECRET_KEY:
    if IS_HOSTED:
        from django.core.exceptions import ImproperlyConfigured

        raise ImproperlyConfigured('DJANGO_SECRET_KEY must be set in hosted environments.')
    SECRET_KEY = 'django-insecure-aem-dev-key'

DEBUG = get_bool_env('DJANGO_DEBUG', not IS_HOSTED)
ALLOWED_HOSTS = get_list_env(
    'DJANGO_ALLOWED_HOSTS',
    ['127.0.0.1', 'localhost', 'testserver', 'api.eventajou.uz', 'eventajou.uz', 'www.eventajou.uz'],
)

# Platform-provided hostnames (deployment URL, branch URL, production URL).
for _host_env in (
    'RENDER_EXTERNAL_HOSTNAME',
    'VERCEL_URL',
    'VERCEL_BRANCH_URL',
    'VERCEL_PROJECT_PRODUCTION_URL',
):
    _host = os.getenv(_host_env)
    if _host and _host not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(_host)

# Proxy support for production
USE_X_FORWARDED_HOST = True
USE_X_FORWARDED_PORT = True
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')


INSTALLED_APPS = [
    'corsheaders',
    'rest_framework',
    'channels',
    'django.contrib.auth',
    'accounts',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.staticfiles',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
            ],
        },
    },
]

ASGI_APPLICATION = 'config.asgi.application'
WSGI_APPLICATION = 'config.wsgi.application'


DATABASE_URL = os.getenv('DATABASE_URL')

if DATABASE_URL:
    DATABASES = {
        'default': dj_database_url.parse(
            DATABASE_URL,
            # Serverless instances come and go, so on Vercel connections are not
            # kept open between requests by default (use a pooler such as
            # Supabase's transaction pooler on port 6543).
            conn_max_age=int(get_str_env('AEM_DB_CONN_MAX_AGE', '0' if ON_VERCEL else '600')),
            conn_health_checks=True,
            ssl_require=get_bool_env('AEM_DB_SSL_REQUIRE', ON_VERCEL),
        ),
    }
    # Transaction-mode poolers (PgBouncer / Supavisor) do not support
    # server-side cursors.
    DATABASES['default']['DISABLE_SERVER_SIDE_CURSORS'] = get_bool_env(
        'AEM_DB_DISABLE_SERVER_SIDE_CURSORS',
        ON_VERCEL,
    )
else:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'NAME': os.getenv('AEM_DB_NAME', 'aem_db'),
            'USER': os.getenv('AEM_DB_USER', 'postgres'),
            'PASSWORD': os.getenv('AEM_DB_PASSWORD', 'postgres'),
            'HOST': os.getenv('AEM_DB_HOST', 'localhost'),
            'PORT': os.getenv('AEM_DB_PORT', '5432'),
        }
    }


AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


LANGUAGE_CODE = 'en-us'
TIME_ZONE = os.getenv('AEM_TIME_ZONE', 'Asia/Tashkent')
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'


EMAIL_BACKEND = get_str_env(
    'AEM_EMAIL_BACKEND',
    'django.core.mail.backends.smtp.EmailBackend'
    if os.getenv('AEM_EMAIL_HOST')
    else 'django.core.mail.backends.console.EmailBackend',
)
EMAIL_HOST = get_str_env('AEM_EMAIL_HOST', '')
EMAIL_PORT = int(get_str_env('AEM_EMAIL_PORT', '587'))
EMAIL_HOST_USER = get_str_env('AEM_EMAIL_HOST_USER', '')
EMAIL_HOST_PASSWORD = get_str_env('AEM_EMAIL_HOST_PASSWORD', '')
EMAIL_USE_TLS = get_bool_env('AEM_EMAIL_USE_TLS', True)
EMAIL_USE_SSL = get_bool_env('AEM_EMAIL_USE_SSL', False)
EMAIL_TIMEOUT = int(get_str_env('AEM_EMAIL_TIMEOUT', '10'))
AEM_DEFAULT_FROM_NAME = get_str_env('AEM_DEFAULT_FROM_NAME', 'AEM Notifications').strip()
_configured_from_email = get_str_env('AEM_DEFAULT_FROM_EMAIL', '').strip()
_from_email_address = (
    parseaddr(_configured_from_email)[1]
    or EMAIL_HOST_USER
    or 'no-reply@aem.local'
)
DEFAULT_FROM_EMAIL = (
    formataddr((AEM_DEFAULT_FROM_NAME, _from_email_address))
    if AEM_DEFAULT_FROM_NAME
    else _from_email_address
)
SERVER_EMAIL = DEFAULT_FROM_EMAIL
AEM_EMAIL_ENABLED = get_bool_env('AEM_EMAIL_ENABLED', bool(EMAIL_HOST))


REST_FRAMEWORK = {
    'DEFAULT_RENDERER_CLASSES': [
        'rest_framework.renderers.JSONRenderer',
    ],
    'DEFAULT_PARSER_CLASSES': [
        'rest_framework.parsers.JSONParser',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.AllowAny',
    ],
    'UNAUTHENTICATED_USER': None,
    'UNAUTHENTICATED_TOKEN': None,
}

AEM_AUTH_TOKEN_MAX_AGE_SECONDS = int(get_str_env('AEM_AUTH_TOKEN_MAX_AGE_SECONDS', '1209600'))
# Sign-up and password-reset emails one network may ask for in an hour. The whole
# campus Wi-Fi can share one address, so this is far above the per-mailbox limit.
AEM_AUTH_EMAILS_PER_IP_PER_HOUR = int(get_str_env('AEM_AUTH_EMAILS_PER_IP_PER_HOUR', '100'))
# Wrong passwords one network may enter in 15 minutes, for all addresses together.
AEM_WRONG_PASSWORDS_PER_IP = int(get_str_env('AEM_WRONG_PASSWORDS_PER_IP', '200'))
AEM_GOOGLE_CLIENT_IDS = tuple(
    client_id.strip()
    for client_id in get_list_env('AEM_GOOGLE_CLIENT_IDS', [])
    if client_id.strip()
)
AEM_OWNER_EMAILS = tuple(
    email.strip().lower()
    for email in get_list_env('AEM_OWNER_EMAILS', ['habibnematov3@gmail.com'])
    if email.strip()
)
# Image uploads (event posters, profile photos) go to Supabase Storage through
# short-lived signed URLs; the secret key never leaves the server.
AEM_SUPABASE_URL = get_str_env('AEM_SUPABASE_URL', 'https://fhsxccuuvgwttzuaqcpt.supabase.co')
AEM_SUPABASE_SERVICE_KEY = get_str_env('AEM_SUPABASE_SERVICE_KEY', '')
AEM_STORAGE_BUCKET = get_str_env('AEM_STORAGE_BUCKET', 'event-images')
# Homework and lesson files. This bucket is private.
AEM_FILES_BUCKET = get_str_env('AEM_FILES_BUCKET', 'group-files')

# New accounts must use one of these email domains (subdomains included).
# Any Gmail address works, and so does a university address.
# Set AEM_ALLOWED_EMAIL_DOMAINS="*" to allow any email address.
AEM_ALLOWED_EMAIL_DOMAINS = tuple(
    domain.strip().lower().lstrip('@')
    for domain in get_list_env('AEM_ALLOWED_EMAIL_DOMAINS', ['gmail.com', 'ajou.uz'])
    if domain.strip() and domain.strip() != '*'
)

CORS_ALLOWED_ORIGINS = merge_list_env(
    'AEM_CORS_ALLOWED_ORIGINS',
    [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'https://eventajou.uz',
        'https://www.eventajou.uz',
        # Same front end, showing only the admin panel.
        'https://admin.eventajou.uz',
    ],
)
CORS_ALLOWED_ORIGIN_REGEXES = get_list_env(
    'AEM_CORS_ALLOWED_ORIGIN_REGEXES',
    [
        r'^https://.*\.vercel\.app$',
        r'^http://localhost:\d+$',
        r'^http://127\.0\.0\.1:\d+$',
    ],
)
CORS_ALLOW_ALL_ORIGINS = get_bool_env('AEM_CORS_ALLOW_ALL_ORIGINS', False)
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = merge_list_env('AEM_CSRF_TRUSTED_ORIGINS', CORS_ALLOWED_ORIGINS)

SESSION_ENGINE = 'django.contrib.sessions.backends.signed_cookies'
SESSION_COOKIE_NAME = 'aem_sessionid'
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = get_str_env(
    'AEM_SESSION_COOKIE_SAMESITE',
    'None' if IS_HOSTED else 'Lax',
)
SESSION_COOKIE_SECURE = get_bool_env('AEM_SESSION_COOKIE_SECURE', IS_HOSTED)
CSRF_COOKIE_SAMESITE = get_str_env(
    'AEM_CSRF_COOKIE_SAMESITE',
    'None' if IS_HOSTED else 'Lax',
)
CSRF_COOKIE_SECURE = get_bool_env('AEM_CSRF_COOKIE_SECURE', IS_HOSTED)

# Channel layers for WebSocket support.
# Redis is required to deliver real-time events across server instances
# (set REDIS_URL, e.g. from Upstash). Without it, an in-memory layer is used:
# fine for local development; in production the frontend still receives
# notifications through its regular polling.
REDIS_URL = os.getenv('REDIS_URL')
if REDIS_URL:
    CHANNEL_LAYERS = {
        'default': {
            'BACKEND': 'channels_redis.core.RedisChannelLayer',
            'CONFIG': {'hosts': [REDIS_URL]},
        },
    }
else:
    CHANNEL_LAYERS = {
        'default': {'BACKEND': 'channels.layers.InMemoryChannelLayer'},
    }

# Shared secret Vercel Schedules sends as "Authorization: Bearer <CRON_SECRET>".
CRON_SECRET = os.getenv('CRON_SECRET', '')

SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
USE_X_FORWARDED_HOST = True
