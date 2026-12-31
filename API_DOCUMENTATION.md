# API

Interactive OpenAPI docs are available at `/docs` while the backend runs. Business APIs require `Authorization: Bearer <access_token>`.

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/auth/me` includes `is_platform_admin`. `GET /api/admin/users?q=...&limit=25&offset=0` is exclusively for the server-provisioned `PlatformAdmin` role. Search matches literal text in an email or business name. The result contains `total` and `users` (ID, tenant ID, email, role, business name), not financial records or authentication data. Anonymous requests receive 401, tenant owners receive 403.
- `GET|POST /api/products`, `PATCH|DELETE /api/products/{id}`
- `POST /api/purchases`, `POST /api/sales`, `GET /api/sales`
- Trades accept `payment_method` (`cash` by default, or `credit`). Credit requires `contact_id` for the appropriate customer/supplier in this tenant. Cash trades omit `contact_id`.
- `GET /api/accounting/summary`, `GET /api/accounting/journals?limit=20&offset=0`: financial statements, party balances and immutable journal history since cutover.
- `POST /api/accounting/cash`: `kind` (`receipt`, `payment`, `expense`, `capital`), positive `amount`, `description`, and `contact_id` for settlements. A receipt settles AR; a payment settles AP. Requests exceeding the balance are rejected.
- `POST /api/accounting/vouchers`: `description` and 2–20 balanced `lines` with `account`, `debit` and `credit`. Manual accounts: `cash`, `equity`, `expense`.
- `GET /api/accounting/ledger` and `/api/accounting/ledger.csv`: specify `account` and optional inclusive UTC `from_date`, `to_date` (`YYYY-MM-DD`).
- `GET /api/inventory/movements`, `GET /api/dashboard`
- `POST /api/pricing/check`, `POST /api/scenarios`
- `GET /api/sales/summary`, `GET /api/analytics/sales-daily`
- `GET|POST /api/contacts/{customer|supplier}`
- `GET /api/assistant/status`, `GET /api/health`
- `POST /api/assistant/chat` (OpenAI function tools are server-side and tenant-scoped)

Amounts are expressed as decimal strings in JSON and in Toman. Product IDs supplied to purchase/sale endpoints are reloaded under the current tenant scope. List APIs are limited to 200 records; reports and richer filters are future work.
