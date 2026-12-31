# Product roadmap

Current foundation: tenant-scoped authentication, product catalog, weighted-average purchase entry, sales, stock ledger, Decimal profit engine, dashboard and RTL client.

Next delivery slices:

1. Extend the shipped double-entry ledger with multi-line invoices, due dates, invoice allocations, bank reconciliation, fiscal periods and close/reversal approvals. Implement jurisdiction-specific tax rules only after accounting review.
2. Memberships, roles/permissions, secure session lifecycle, password recovery and audit events.
3. Invoice upload validation, isolated storage and review/confirmation flow; then OCR provider adapter.
4. Backend-scoped finance tools and a real LLM adapter with structured outputs, usage caps and provider tests.
5. Scenario comparison, subscription entitlements, seed/cleanup commands and E2E coverage.
6. PostgreSQL production compose/Nginx, operational security review, backups and deployment automation.
