"""Configurações do EduVision (Django sem ORM: os dados ficam no MongoDB via pymongo)."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def env_bool(name, default=False):
    return os.environ.get(name, str(default)).lower() in ("1", "true", "yes", "on")


SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "")
DEBUG = env_bool("DJANGO_DEBUG", False)
if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = "dev-only-insecure-key-change-me"
    else:
        raise RuntimeError("Defina DJANGO_SECRET_KEY no ambiente.")

JWT_SECRET = os.environ.get("JWT_SECRET", SECRET_KEY)
JWT_ACCESS_MINUTES = int(os.environ.get("JWT_ACCESS_MINUTES", "30"))
JWT_REFRESH_DAYS = int(os.environ.get("JWT_REFRESH_DAYS", "7"))
JWT_MFA_MINUTES = 5

ALLOWED_HOSTS = [h.strip() for h in os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,backend").split(",")]

INSTALLED_APPS = [
    "corsheaders",
    "core",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.common.CommonMiddleware",
    "core.security.SecurityHeadersMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
DATABASES = {}  # Não usamos o ORM. Persistência: MongoDB.

CORS_ALLOWED_ORIGINS = [o.strip() for o in os.environ.get(
    "CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:8080").split(",") if o.strip()]
CORS_ALLOW_HEADERS = ["authorization", "content-type"]
CORS_ALLOW_CREDENTIALS = False

DATA_UPLOAD_MAX_MEMORY_SIZE = 15 * 1024 * 1024  # fotos e documentos de importação
FILE_UPLOAD_MAX_MEMORY_SIZE = 15 * 1024 * 1024

LANGUAGE_CODE = "pt-br"
TIME_ZONE = os.environ.get("TZ", "America/Sao_Paulo")
USE_TZ = True
USE_I18N = False

SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"

PASSWORD_HASHERS = ["django.contrib.auth.hashers.PBKDF2PasswordHasher"]

MONGO_URI = os.environ.get("MONGO_URI", "mongodb://localhost:27017")
MONGO_DB = os.environ.get("MONGO_DB", "eduvision")

OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "gemma4:12b")
OLLAMA_TIMEOUT = int(os.environ.get("OLLAMA_TIMEOUT", "240"))

RUNNER_URL = os.environ.get("RUNNER_URL", "http://localhost:8090")

FACE_LOGIN_TOLERANCE = float(os.environ.get("FACE_LOGIN_TOLERANCE", "0.48"))
FACE_ATTENDANCE_TOLERANCE = float(os.environ.get("FACE_ATTENDANCE_TOLERANCE", "0.52"))
# Permite que usuários do seed (sem foto) cadastrem o rosto no primeiro login.
# DESLIGUE em produção (false).
FACE_BOOTSTRAP_ENROLL = env_bool("FACE_BOOTSTRAP_ENROLL", True)

MODEL_DIR = Path(os.environ.get("MODEL_DIR", BASE_DIR / "models_store"))
MODEL_DIR.mkdir(parents=True, exist_ok=True)

LOGIN_MAX_FAILS = 5
LOGIN_LOCK_MINUTES = 15

LOGGING = {
    "version": 1,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
}
