# API

Interactive OpenAPI docs are available at `/docs` while the backend runs. Business APIs require `Authorization: Bearer <access_token>`.

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET|POST /api/products`, `PATCH|DELETE /api/products/{id}`
- `POST /api/purchases`, `POST /api/sales`, `GET /api/sales`
- `GET /api/inventory/movements`, `GET /api/dashboard`
- `POST /api/pricing/check`, `POST /api/scenarios`
- `GET /api/sales/summary`, `GET /api/analytics/sales-daily`
- `GET|POST /api/contacts/{customer|supplier}`
- `GET /api/assistant/status`, `GET /api/health`
- `POST /api/assistant/chat` (OpenAI function tools are server-side and tenant-scoped)

Amounts are expressed as decimal strings in JSON and in Toman. Product IDs supplied to purchase/sale endpoints are reloaded under the current tenant scope. List APIs are limited to 200 records; reports and richer filters are future work.
