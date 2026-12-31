# Database

The initial Alembic migration creates `tenants`, `users`, `products`, `inventory_movements`, `purchases`, `sales`, and `contacts`. Financial columns are `NUMERIC`, foreign keys connect business records, tenant lookup indexes are included, and product deletion is soft. Inventory movement rows capture opening stock, purchase receipts, and sales issues.

Apply schema: `cd backend; python -m alembic -c alembic.ini upgrade head`. API responses retain decimal values as JSON strings; financial API clients should not coerce them to binary floating point.

`0002_ledger` adds `journals` and signed `postings` (debit positive). Each trade journal is uniquely linked to its source in the same tenant. AR/AP postings identify a customer/supplier. Opening stock is the rounded aggregate carrying value of non-deleted inventory on the upgrade date; unknown past settlement terms are not reconstructed. Source transactions, inventory and journal commit or roll back together. Inventory postings follow the change in rounded carrying value; weighted-average and fractional-unit rounding residuals go to the expense account. Journals do not have a public edit/delete API. Downgrading removes journal data; restore a verified backup instead of downgrading a live ledger.

Not yet modeled: invoice-level allocation and due dates, multi-line invoices, tax/shipping allocation, payroll, bank reconciliation, fiscal locks, memberships and RBAC grants.
