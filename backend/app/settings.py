import os

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./marginos.db")
APP_ENV = os.getenv("APP_ENV", "development").lower()
SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-change-this-secret-before-deployment")
if APP_ENV in {"production", "prod"} and (SECRET_KEY == "dev-only-change-this-secret-before-deployment" or len(SECRET_KEY) < 32):
    raise RuntimeError("Production requires an explicitly configured SECRET_KEY of at least 32 characters")
TOKEN_TTL_SECONDS = int(os.getenv("TOKEN_TTL_SECONDS", "43200"))
