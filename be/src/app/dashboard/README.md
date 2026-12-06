# Dashboard

The dashboard calculation is a headless domain feature for one selected calendar month of persisted USD transactions. It returns a summary and a category breakdown; it does not read from or write to persistence.

## Boundary and layering

The future SQLite adapter is responsible for selecting transactions within the requested month and, when supplied, account. It passes the domain scoped projections containing signed integer cents, the primary category ID and name (or null), and the outflow classification. The domain calculation receives those projections and owns the financial semantics. It is independent of React, HTTP, and SQLite.

The planned flow is HTTP API → dashboard domain → scoped transaction port → SQLite adapter. The API will validate the request and return the domain result; it will not implement calculation rules.

## Financial invariants

- Amounts are integer USD cents. Positive values are inflows, negative values are outflow magnitudes, and zero contributes to neither. Net is inflow minus outflow. Empty input produces zero totals and no category buckets.
- By default, negative amounts flagged `positive_outflow` count as spending. When that mode is enabled, only those negative amounts move to inflow and are removed from spending. The absolute subtotal remains available in both modes.
- Category breakdown groups eligible expenses by primary category ID, so categories with duplicate names stay distinct. A null ID forms a separate Uncategorized bucket. Each bucket reports its name, total cents, and transaction count.
- Buckets sort by descending spending, then deterministic category name and ID. Their totals reconcile to outflow. Inputs remain unchanged. Unsafe amounts or totals throw `RangeError` rather than losing precision.

## Planned handoff

- [Issue #2: CSV import verification](https://github.com/dillanj/where-did-it-flow/issues/2) — independent of dashboard work.
- [Issue #3: dashboard domain calculation](https://github.com/dillanj/where-did-it-flow/issues/3) — implement the pure monthly summary and category breakdown.
- [Issue #4: monthly SQLite and HTTP API](https://github.com/dillanj/where-did-it-flow/issues/4) — build after #3 and expose the monthly dashboard result.
- [Issue #5: monthly dashboard frontend](https://github.com/dillanj/where-did-it-flow/issues/5) — build after #4 and render the monthly result.

These items describe planned work; this document does not imply that they have shipped.
