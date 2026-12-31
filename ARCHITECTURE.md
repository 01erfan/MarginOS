# Architecture

Current implementation is a small modular monolith: FastAPI routes, SQLAlchemy models, a standalone Decimal finance module, and a React/Vite client. Browser requests carry a signed expiring bearer token; tenant ID is taken from the persisted user represented by that token, never from a request parameter. Each business query is tenant-filtered.

SQLite is the development default. SQLAlchemy can use PostgreSQL through `DATABASE_URL`; Alembic owns the schema (`backend/migrations`). Sale and purchase operations update product balance, business record and append-only inventory movement in one database transaction. Weighted average cost is recomputed on purchases. Sale COGS is snapshotted at sale time so historical profit does not change after a later purchase.

Amounts and unit costs use `NUMERIC` in storage and `Decimal` for financial calculations. Replacement profit remains null where replacement cost was not known when the sale was recorded.

Production gaps: hardened refresh/session management, CSRF strategy for cookie auth, RBAC membership model, throttling, audit log, row-level Postgres policy, background jobs, backups, monitoring, and external service adapters are not implemented. The default signed-token secret is for local development only.
