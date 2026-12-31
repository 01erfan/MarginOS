# Architecture

Current implementation is a small modular monolith: FastAPI routes, SQLAlchemy models, a standalone Decimal finance module, and a React/Vite client. Browser requests carry a signed expiring bearer token; tenant ID is taken from the persisted user represented by that token, never from a request parameter. Each business query is tenant-filtered.

SQLite is the development default. SQLAlchemy can use PostgreSQL through `DATABASE_URL`; Alembic owns the schema (`backend/migrations`). Sale and purchase operations update product balance, business record and append-only inventory movement in one database transaction. Weighted average cost is recomputed on purchases. Sale COGS is snapshotted at sale time so historical profit does not change after a later purchase.

Amounts and unit costs use `NUMERIC` in storage and `Decimal` for financial calculations. Replacement profit remains null where replacement cost was not known when the sale was recorded.

`app/ledger.py` posts balanced journals inside the caller's transaction. Trade endpoints lock the tenant before valuing stock; changes to the rounded inventory carrying value reconcile with the dashboard even for fractional quantities. Party settlement checks the locked party balance. `app/vouchers.py` handles restricted manual entries; `app/account_reports.py` serves authenticated account activity and CSV for a UTC date range. Aggregate statements start at ledger cutover, not at the first historical sale.

Production gaps: hardened refresh/session management, CSRF strategy for cookie auth, RBAC membership model, throttling, audit log, row-level Postgres policy, background jobs, backups, monitoring, and external service adapters are not implemented. The default signed-token secret is for local development only.
