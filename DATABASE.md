# Database

The initial Alembic migration creates `tenants`, `users`, `products`, `inventory_movements`, `purchases`, `sales`, and `contacts`. Financial columns are `NUMERIC`, foreign keys connect business records, tenant lookup indexes are included, and product deletion is soft. Inventory movement rows capture opening stock, purchase receipts, and sales issues.

Apply schema: `cd backend; python -m alembic -c alembic.ini upgrade head`. API responses retain decimal values as JSON strings; financial API clients should not coerce them to binary floating point.

Not yet modeled: customer/supplier payable and receivable ledgers, multiple invoice lines, tax/shipping allocation, user memberships and RBAC grants, price history, subscriptions, scenarios, AI artifacts, audit logs, and notifications.
