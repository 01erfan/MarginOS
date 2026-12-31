# Testing

Backend tests cover the required historical/replacement profit example, discount arithmetic, margin-based target price, weighted-average cost, tenant isolation, cross-tenant sale denial, stock decrement, assistant tool tenant isolation, missing-key behavior, and a mocked function-call round trip. Run with `cd backend; python -m pytest -q`.

Frontend production type-check/build: `cd frontend; npm run build`. Vitest is pinned but dedicated frontend tests are not yet written. Playwright/E2E scenarios are not implemented.
