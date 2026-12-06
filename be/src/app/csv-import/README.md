# CSV import

An account accepts a multipart CSV upload. The upload response includes the
headers and sample rows so the caller can map its columns. Preview reads the
stored file and returns validity, duplicates, and totals without inserting
transactions. Confirmation inserts valid, nonduplicate transactions and marks
the upload as imported. Duplicate matching is scoped to the account and uses
the transaction date, amount, and description fingerprint.

## API integration regression

From the repository root, run:

```sh
npm run test -w be -- src/app/csv-import/adapter/http/tests/csv-import.integration.test.ts
```

The test creates a fresh account and uses the normal Fastify server, multipart
plugin, routes, CSV parser, import service, file adapter, and SQLite repository.
It migrates a temporary SQLite database and stores CSV files in the same
temporary workspace. After confirmation it closes the server, reopens the
database, and verifies the account, upload status, original file bytes, and
signed transaction amounts. It then confirms a new upload of the same CSV
with duplicate skipping enabled.

Map `Booked On` to date, `Entry Memo` to description, and `Signed Value` to amount.

```csv
Booked On,Entry Memo,Signed Value
2026-01-05,Synthetic payroll,100.25
2026-01-06,Synthetic groceries,-20.10
2026-01-07,Synthetic transit,-5.05
2026-01-08,Synthetic invalid,invalid
```

The first preview returns three valid rows, one invalid row, zero duplicates,
10,025 cents of inflow, and 2,515 cents of outflow. The three persisted
transactions total 7,510 cents net. The repeat import inserts zero rows,
reports three duplicate skips and one invalid row, and leaves the original
transactions and totals intact.

## Chrome browser smoke

The frontend and backend were run together in Chrome. Using the visible controls,
a new synthetic checking account was created and the fixture above was mapped.
The first preview showed $100.25 inflow and $25.15 outflow, with three rows to
insert and one invalid row. On the second upload, the preview showed $0 inflow,
$0 outflow, and three duplicates. Confirmation skipped the three duplicates;
the account retained three transactions with $75.10 net.

A one-off Playwright run drove Chrome through the visible controls. The committed Vitest regression exercises the same workflow at the HTTP boundary.
