# Deployment status

No Production deployment is configured. Docker and Nginx files are intentionally not claimed as operational. Before deployment: provision PostgreSQL, provide a generated secret, restrict CORS to the actual origin, run the Alembic upgrade as a release step, build the frontend, serve it behind TLS, configure durable backups, rate limits and observability, and complete the security/test gaps in `SECURITY.md`.
