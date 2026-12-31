# Security

Implemented: PBKDF2-HMAC-SHA256 password hashing with per-user random salt; HMAC-signed, expiring bearer tokens; server-side tenant resolution; tenant-filtered entity queries; request schema validation; parameterized SQLAlchemy queries; CORS allowlist configuration; and no client-side API secret.

Production startup fails unless `APP_ENV=production` has an explicit `SECRET_KEY` of 32 or more characters. The development signing key is insecure and must never be reused. Token logout is client-side only; password reset, rate limiting, lockout, session revocation, CSRF protections for a future cookie flow, audit trail, upload validation/storage, strict production CORS, RBAC enforcement, and PostgreSQL RLS are absent. Review deployment security before storing real customer financial data.

OpenAI credentials are read only by the backend. Copilot tool functions filter by the authenticated tenant and return calculated financial data from Decimal services; no arbitrary SQL tool is exposed. User messages are sent to OpenAI when the provider is configured, so avoid entering secrets or unnecessary personal information in chat. Configure provider data handling and billing with the OpenAI account owner.
