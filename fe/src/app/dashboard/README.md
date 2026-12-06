# Monthly dashboard

Dashboard opens first and loads the current local month across all accounts.
Use **Month**, **Account**, and **Include positive outflows as income** to change
the selection. **Import** opens the CSV workflow and category rules. Switching
views preserves the current selection and any in-progress import.

The dashboard domain owns filter validation and accepts results only for the
latest request. The adapter calls `GET /api/dashboard-data`, validates the
aggregate response, and preserves its order. The presenter formats the
backend's signed integer cents for display. Selecting Dashboard again refreshes
persisted data, and a successful CSV confirmation also triggers a refresh.
Import setup has its own loading and retry states.

From the repository root, run the application with `npm run dev` and the
focused headless tests with:

```sh
npm run test -w fe -- src/app/dashboard src/app/domain/tests/app-domain.test.ts
```

For a browser smoke check, import the synthetic January 2026 statement in the
[CSV import fixture](../../../../be/src/app/csv-import/README.md), then open
Dashboard and select January 2026 and the account used for the import.
Expected totals are $100.25 inflow, $25.15 outflow, $75.10 net, and $0.00
positive outflows. A fresh installation with no categorization rules shows
one Uncategorized row with $25.15 across two transactions.
