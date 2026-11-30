"""Django settings for the DigitalOcean deployment."""

import os
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured

from .settings import *  # noqa: F403


def required_env(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise ImproperlyConfigured(f"Set {name} for the production deployment.")
    return value


DEBUG = False
SECRET_KEY = required_env("DJANGO_SECRET_KEY")
if SECRET_KEY.startswith("django-insecure-") or len(SECRET_KEY) < 50 or len(set(SECRET_KEY)) < 5:
    raise ImproperlyConfigured("Generate a strong, dedicated DJANGO_SECRET_KEY.")

ALLOWED_HOSTS = [required_env("ADMIN_DOMAIN"), required_env("INSPECTOR_DOMAIN")]
if len(set(ALLOWED_HOSTS)) != 2:
    raise ImproperlyConfigured("Use separate domains for the admin and inspector apps.")
FRONTEND_URL, INSPECTOR_FRONTEND_URL = CSRF_TRUSTED_ORIGINS = [
    f"https://{host}" for host in ALLOWED_HOSTS
]

# Caddy sets this header and Gunicorn is reachable only on the Compose network.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 3600
# AppCsrfMiddleware subclasses Django's CSRF middleware. HSTS applies to the
# two deployed hosts without opting their subdomains into HTTPS or preload.
SILENCED_SYSTEM_CHECKS = ["security.W003", "security.W005", "security.W021"]

data_dir = Path(os.environ.get("DJANGO_DATA_DIR", "/var/lib/inspector"))
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": data_dir / "db.sqlite3",
        "OPTIONS": {"timeout": 20},
    }
}
MEDIA_ROOT = data_dir / "media"
