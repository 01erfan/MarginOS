# Testing

Backend tests cover the required historical/replacement profit example, discount arithmetic, margin-based target price, weighted-average cost, tenant isolation, cross-tenant sale denial, stock decrement, assistant tool tenant isolation, missing-key behavior, and a mocked function-call round trip. Run with `cd backend; python -m pytest -q`.

Accounting tests cover cutover on an isolated pre-existing SQLite database, double-entry balance, rollback, credit sale and purchase settlement, competing payments, inventory reconciliation, party isolation and invalid vouchers. No live financial records are needed for the tests. PostgreSQL integration is not covered by the SQLite suite.

Frontend production type-check/build: `cd frontend; npm run build`. Run `npm test` from `frontend` for finance forms, report presentation and existing UI tests.
