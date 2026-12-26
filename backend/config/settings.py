import logging
import os
import sys
from datetime import timedelta
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

logger = logging.getLogger(__name__)
IS_TESTING = "test" in sys.argv


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        return int(raw.strip())
    except ValueError:
        return default


DEFAULT_DEV_SECRET_KEY = "django-insecure-aod-local-dev-key-change-in-production"
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", DEFAULT_DEV_SECRET_KEY).strip() or DEFAULT_DEV_SECRET_KEY
DEBUG = _env_bool("DJANGO_DEBUG", True)

if not DEBUG and not IS_TESTING and SECRET_KEY in (
    DEFAULT_DEV_SECRET_KEY,
    "change-me-in-production",
    "change-me-to-a-long-random-secret-key",
):
    logger.warning(
        "SECURITY WARNING: DJANGO_SECRET_KEY is using a placeholder value in production. "
        "Set a strong 64-character random DJANGO_SECRET_KEY in your .env!"
    )
ALLOWED_HOSTS = [
    h.strip()
    for h in os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
    if h.strip()
]

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:8000").rstrip("/")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "accounts",
    "operations",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "config.security.SecurityHeadersMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": Path(os.getenv("SQLITE_DB_PATH", str(BASE_DIR / "db.sqlite3"))),
        "OPTIONS": {"timeout": 20},
    }
}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "es-cl"
TIME_ZONE = os.getenv("DJANGO_TIME_ZONE", "America/Santiago")
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# CORS & CSRF for React SPA with session cookies
CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        f"{FRONTEND_URL},http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]
CORS_ALLOW_CREDENTIALS = True

_csrf_env = os.getenv("CSRF_TRUSTED_ORIGINS", "").strip()
CSRF_TRUSTED_ORIGINS = (
    [origin.strip() for origin in _csrf_env.split(",") if origin.strip()]
    if _csrf_env
    else list(dict.fromkeys([*CORS_ALLOWED_ORIGINS, BACKEND_URL]))
)

SESSION_COOKIE_SAMESITE = os.getenv("SESSION_COOKIE_SAMESITE", "Lax").strip() or "Lax"
CSRF_COOKIE_SAMESITE = os.getenv("CSRF_COOKIE_SAMESITE", "Lax").strip() or "Lax"
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_AGE = _env_int("SESSION_COOKIE_AGE", 43200)  # 12 hours
SESSION_EXPIRE_AT_BROWSER_CLOSE = _env_bool("SESSION_EXPIRE_AT_BROWSER_CLOSE", False)
SESSION_COOKIE_SECURE = _env_bool("SESSION_COOKIE_SECURE", not DEBUG)
CSRF_COOKIE_SECURE = _env_bool("CSRF_COOKIE_SECURE", not DEBUG)

# HTTP & Transport Security (env-driven so HTTP sslip.io and HTTPS custom domains both work cleanly)
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SECURE_REFERRER_POLICY = os.getenv("SECURE_REFERRER_POLICY", "same-origin").strip() or "same-origin"
SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"
SECURE_SSL_REDIRECT = _env_bool("SECURE_SSL_REDIRECT", False)
SECURE_HSTS_SECONDS = _env_int("SECURE_HSTS_SECONDS", 0)
SECURE_HSTS_INCLUDE_SUBDOMAINS = _env_bool("SECURE_HSTS_INCLUDE_SUBDOMAINS", False)
SECURE_HSTS_PRELOAD = _env_bool("SECURE_HSTS_PRELOAD", False)

MAX_IMAGE_UPLOAD_MB = _env_int("MAX_IMAGE_UPLOAD_MB", 10)
DATA_UPLOAD_MAX_MEMORY_SIZE = _env_int(
    "MAX_UPLOAD_SIZE_BYTES", (MAX_IMAGE_UPLOAD_MB + 2) * 1024 * 1024
)
FILE_UPLOAD_MAX_MEMORY_SIZE = DATA_UPLOAD_MAX_MEMORY_SIZE

if _env_bool("USE_X_FORWARDED_PROTO", not DEBUG):
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# Field-Level Encryption at Rest (Fernet AES-128-CBC + HMAC-SHA256)
FIELD_ENCRYPTION_KEY = os.getenv("FIELD_ENCRYPTION_KEY", "").strip()
FIELD_ENCRYPTION_PREVIOUS_KEYS = [
    k.strip()
    for k in os.getenv("FIELD_ENCRYPTION_PREVIOUS_KEYS", "").split(",")
    if k.strip()
]

# JWT Authentication (HttpOnly Cookies + Rotating Refresh Tokens + Blacklist)
JWT_SIGNING_KEY = os.getenv("JWT_SIGNING_KEY", "").strip() or SECRET_KEY
JWT_ACCESS_TOKEN_MINUTES = _env_int("JWT_ACCESS_TOKEN_MINUTES", 15)
JWT_REFRESH_TOKEN_DAYS = _env_int("JWT_REFRESH_TOKEN_DAYS", 7)
JWT_ACCESS_COOKIE_NAME = os.getenv("JWT_ACCESS_COOKIE_NAME", "aod_access_token").strip() or "aod_access_token"
JWT_REFRESH_COOKIE_NAME = os.getenv("JWT_REFRESH_COOKIE_NAME", "aod_refresh_token").strip() or "aod_refresh_token"

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=JWT_ACCESS_TOKEN_MINUTES),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=JWT_REFRESH_TOKEN_DAYS),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
    "ALGORITHM": "HS256",
    "SIGNING_KEY": JWT_SIGNING_KEY,
    "ISSUER": "aod-platform",
    "AUTH_HEADER_TYPES": ("Bearer",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
}

API_THROTTLE_ENABLED = _env_bool("API_THROTTLE_ENABLED", not IS_TESTING)
_throttle_classes = (
    [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
        "rest_framework.throttling.ScopedRateThrottle",
    ]
    if API_THROTTLE_ENABLED
    else []
)

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "accounts.authentication.CookieJWTAuthentication",
        "accounts.authentication.SafeSessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_THROTTLE_CLASSES": _throttle_classes,
    "DEFAULT_THROTTLE_RATES": {
        "anon": os.getenv("API_THROTTLE_ANON", "60/min").strip() or "60/min",
        "user": os.getenv("API_THROTTLE_USER", "180/min").strip() or "180/min",
        "auth_login": os.getenv("API_THROTTLE_AUTH", "20/min").strip() or "20/min",
        "discord_publish": os.getenv("API_THROTTLE_DISCORD_PUBLISH", "20/min").strip() or "20/min",
    },
}

if not DEBUG and not IS_TESTING:
    REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"] = [
        "rest_framework.renderers.JSONRenderer",
    ]

# Discord OAuth2 & Organization settings (La Nacion Roleplay / Angels of Death)
DISCORD_CLIENT_ID = os.getenv("DISCORD_CLIENT_ID", "").strip()
DISCORD_CLIENT_SECRET = os.getenv("DISCORD_CLIENT_SECRET", "").strip()
DISCORD_REDIRECT_URI = os.getenv(
    "DISCORD_REDIRECT_URI",
    f"{BACKEND_URL}/api/auth/discord/callback/",
).strip()

DISCORD_NACION_RP_GUILD_ID = os.getenv(
    "DISCORD_NACION_RP_GUILD_ID", "1491970695306149898"
).strip()
DISCORD_AOD_GUILD_ID = os.getenv(
    "DISCORD_AOD_GUILD_ID", "1572216667205804065"
).strip()
DISCORD_ADMIN_USER_IDS = [
    uid.strip()
    for uid in os.getenv(
        "DISCORD_ADMIN_USER_IDS", "563180352911310853"
    ).split(",")
    if uid.strip()
]

# Role-based access control for Angels of Death Discord server
DISCORD_AOD_REQUIRE_ROLE = os.getenv(
    "DISCORD_AOD_REQUIRE_ROLE", "True"
).lower() in ("1", "true", "yes")
DISCORD_AOD_MIN_ROLE_NAME = (
    os.getenv("DISCORD_AOD_MIN_ROLE_NAME", "prospecto").strip() or "prospecto"
)
DISCORD_AOD_MIN_ROLE_ID = os.getenv("DISCORD_AOD_MIN_ROLE_ID", "").strip()
DISCORD_AOD_ALLOWED_ROLE_IDS = [
    rid.strip()
    for rid in os.getenv("DISCORD_AOD_ALLOWED_ROLE_IDS", "").split(",")
    if rid.strip()
]

DISCORD_BOT_TOKEN = os.getenv("DISCORD_BOT_TOKEN", "").strip()
DISCORD_AOD_BITACORA_CHANNEL_ID = os.getenv(
    "DISCORD_AOD_BITACORA_CHANNEL_ID", "1509715831066722544"
).strip()
DISCORD_AOD_HISTORIA_CHANNEL_ID = os.getenv(
    "DISCORD_AOD_HISTORIA_CHANNEL_ID", "1491970696446742562"
).strip()
DISCORD_AOD_WEBHOOK_URL = os.getenv("DISCORD_AOD_WEBHOOK_URL", "").strip()
DISCORD_AOD_HISTORIA_WEBHOOK_URL = os.getenv(
    "DISCORD_AOD_HISTORIA_WEBHOOK_URL", ""
).strip()
DISCORD_NACION_RP_WEBHOOK_URL = os.getenv("DISCORD_NACION_RP_WEBHOOK_URL", "").strip()

# Explicit local development auth fallback (fails closed whenever DEBUG=False)
ALLOW_DEV_AUTH = DEBUG and os.getenv("ALLOW_DEV_AUTH", "False").lower() in (
    "1",
    "true",
    "yes",
)
