import os
import secrets

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./marginos.db")
APP_ENV = os.getenv("APP_ENV", "development").lower()
SECRET_KEY = os.getenv("SECRET_KEY", "").strip()
if len(SECRET_KEY) < 32 or SECRET_KEY in {"dev-only-change-this-secret-before-deployment", "replace-with-a-long-random-secret"}:
    if APP_ENV in {"production", "prod"}:
        raise RuntimeError("Production requires a private SECRET_KEY of at least 32 characters")
    SECRET_KEY = secrets.token_urlsafe(48)
TOKEN_TTL_SECONDS = int(os.getenv("TOKEN_TTL_SECONDS", "43200"))
