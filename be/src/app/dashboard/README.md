# Dashboard

The dashboard calculation is a headless domain feature for one selected calendar month of persisted USD transactions. It returns a summary and a category breakdown; it does not read from or write to persistence.

## Boundary and layering

The SQLite adapter selects transactions within the requested month and, when supplied, account. It passes domain scoped projections containing signed integer cents, the primary category ID and name (or null), and the outflow classification. The domain calculation receives those projections and owns the financial semantics. It is independent of React, HTTP, and SQLite.

The flow is HTTP handler → dashboard service → transaction port and SQLite adapter → pure dashboard calculation. The implemented `GET /api/dashboard-data` endpoint supports `range=month`, a four-digit `year`, `month` from 1 through 12, optional `accountId`, and optional `includePositiveOutflowsAsIncome=true|false` (default `false`). It validates the query and returns the domain summary and category breakdown without raw transactions. See [API contracts](../../../../docs/app_plan/09-api-contracts.md#dashboard-data) for response fields and error behavior. Year/all-time ranges and other widgets remain follow-up work.

## Financial invariants

- Amounts are integer USD cents. Positive values are inflows, negative values are outflow magnitudes, and zero contributes to neither. Net is inflow minus outflow. Empty input produces zero totals and no category buckets.
- By default, negative amounts flagged `positive_outflow` count as spending. When that mode is enabled, only those negative amounts move to inflow and are removed from spending. The absolute subtotal remains available in both modes.
- Category breakdown groups eligible expenses by primary category ID, so categories with duplicate names stay distinct. A null ID forms a separate Uncategorized bucket. Each bucket reports its name, total cents, and transaction count.
- Buckets sort by descending spending, then deterministic category name and ID. Their totals reconcile to outflow. Inputs remain unchanged. Unsafe amounts or totals throw `RangeError` rather than losing precision.

## Handoff

- [Issue #2: CSV import verification](https://github.com/dillanj/where-did-it-flow/issues/2) — independent of dashboard work.
- [Issue #3: dashboard domain calculation](https://github.com/dillanj/where-did-it-flow/issues/3) — implemented; owns the pure monthly summary and category breakdown.
- [Issue #4: monthly SQLite and HTTP API](https://github.com/dillanj/where-did-it-flow/issues/4) — implemented; reads the scoped month and exposes the domain result.
- [Issue #5: monthly dashboard frontend](https://github.com/dillanj/where-did-it-flow/issues/5) — next; build on the monthly API and render its result.
