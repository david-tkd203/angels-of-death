import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

SECRET_KEY = os.getenv(
    "DJANGO_SECRET_KEY",
    "django-insecure-aod-local-dev-key-change-in-production",
)
DEBUG = os.getenv("DJANGO_DEBUG", "True").lower() in ("1", "true", "yes")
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
    "accounts",
    "operations",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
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
SESSION_COOKIE_SECURE = os.getenv(
    "SESSION_COOKIE_SECURE",
    "False" if DEBUG else "True",
).lower() in ("1", "true", "yes")
CSRF_COOKIE_SECURE = os.getenv(
    "CSRF_COOKIE_SECURE",
    "False" if DEBUG else "True",
).lower() in ("1", "true", "yes")

if os.getenv("USE_X_FORWARDED_PROTO", "False" if DEBUG else "True").lower() in (
    "1",
    "true",
    "yes",
):
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
}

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
