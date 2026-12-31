# Environment

See `.env.example`. Local development uses Python 3.11+, Node 20+, SQLite, and Vite. PostgreSQL is selected with `DATABASE_URL`; install pinned dependencies in `backend/requirements.txt`. Set `APP_ENV=production` with an explicit random `SECRET_KEY` of 32 or more characters before deployment; the API rejects the default development secret in production. `CORS_ORIGINS` accepts a comma-separated list. `VITE_API_URL` configures the frontend API origin.

No external API key is currently required. `OPENAI_API_KEY` is reserved only and is not consumed by this code.
