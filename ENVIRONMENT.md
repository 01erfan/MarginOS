# Environment

See `.env.example`. Local development uses Python 3.11+, Node 20+, SQLite, and Vite. PostgreSQL is selected with `DATABASE_URL`; install pinned dependencies in `backend/requirements.txt`. Set `APP_ENV=production` with an explicit random `SECRET_KEY` of 32 or more characters before deployment; the API rejects the default development secret in production. `CORS_ORIGINS` accepts a comma-separated list. `VITE_API_URL` configures the frontend API origin.

The optional assistant requires `OPENAI_API_KEY` on the backend only. Set `OPENAI_MODEL` to choose a compatible tool-calling model (default `gpt-4o-mini`). Start/restart the backend after setting environment variables. Never expose the key through a `VITE_` variable. If the key is absent, chat returns HTTP 503 and the frontend displays the unavailable state; it does not generate simulated answers. OpenAI account billing and network access are also required.
