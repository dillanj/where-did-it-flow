import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { eq } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { expect, it } from 'vitest'
import { createDatabaseClient, type DatabaseClient } from '../../../../../db/connection'
import { runDatabaseMigrations } from '../../../../../db/migrate'
import { accountsTable, csvUploadsTable, transactionsTable } from '../../../../../db/schema'
import { createServer } from '../../../../../server/create-server'

const fileName = 'synthetic-statement.csv'
const headers = ['Booked On', 'Entry Memo', 'Signed Value']
const csv = [
	headers.join(','),
	'2026-01-05,Synthetic payroll,100.25',
	'2026-01-06,Synthetic groceries,-20.10',
	'2026-01-07,Synthetic transit,-5.05',
	'2026-01-08,Synthetic invalid,invalid',
	''
].join('\n')

const columnMapping = {
	dateColumn: 'Booked On',
	descriptionColumn: 'Entry Memo',
	amountColumn: 'Signed Value'
}

const uploadCsv = async (app: FastifyInstance, accountId: string) => {
	const boundary = 'synthetic-statement-boundary'
	const response = await app.inject({
		method: 'POST',
		url: `/api/accounts/${accountId}/uploads`,
		headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
		payload: Buffer.from([
			`--${boundary}`,
			`Content-Disposition: form-data; name="file"; filename="${fileName}"`,
			'Content-Type: text/csv',
			'',
			csv,
			`--${boundary}--`,
			''
		].join('\r\n'))
	})

	expect(response.statusCode, response.body).toBe(201)
	const upload = response.json<{ id: string }>()
	expect(upload).toMatchObject({
		id: expect.any(String),
		accountId,
		fileName,
		headers,
		status: 'uploaded'
	})
	return upload.id
}

const getAccountTransactions = ({ db }: DatabaseClient, accountId: string) => {
	return db.select({
		uploadId: transactionsTable.uploadId,
		transactionDate: transactionsTable.transactionDate,
		description: transactionsTable.description,
		amount: transactionsTable.amount,
		currency: transactionsTable.currency
	})
		.from(transactionsTable)
		.where(eq(transactionsTable.accountId, accountId))
		.orderBy(transactionsTable.transactionDate)
		.all()
}

const withServer = async <Result>(
	workspaceRoot: string,
	run: (app: FastifyInstance, databaseClient: DatabaseClient) => Promise<Result>,
	migrate = false
) => {
	const databaseClient = createDatabaseClient(join(workspaceRoot, 'money-flow.sqlite'))
	let app: FastifyInstance | undefined

	try {
		if (migrate) {
			runDatabaseMigrations(databaseClient)
		}

		app = await createServer({ databaseClient, workspaceRoot })
		return await run(app, databaseClient)
	} finally {
		if (app) {
			await app.close()
		} else {
			databaseClient.sqlite.close()
		}
	}
}

it('previews and imports a multipart CSV, persists it, and skips duplicates after reopening', async () => {
	const workspaceRoot = await mkdtemp(join(tmpdir(), 'money-flow-csv-'))
	const account = { name: 'Synthetic checking', type: 'checking' }
	const expectedTransactions = [
		{ transactionDate: '2026-01-05', description: 'Synthetic payroll', amount: 10025 },
		{ transactionDate: '2026-01-06', description: 'Synthetic groceries', amount: -2010 },
		{ transactionDate: '2026-01-07', description: 'Synthetic transit', amount: -505 }
	]

	try {
		const { accountId, uploadId } = await withServer(workspaceRoot, async (app, databaseClient) => {
			const response = await app.inject({
				method: 'POST',
				url: '/api/accounts',
				payload: account
			})
			expect(response.statusCode, response.body).toBe(201)
			expect(response.json()).toMatchObject({ ...account, id: expect.any(String) })
			const accountId = response.json<{ id: string }>().id
			const uploadId = await uploadCsv(app, accountId)

			const preview = await app.inject({
				method: 'POST',
				url: `/api/uploads/${uploadId}/preview`,
				payload: { columnMapping }
			})
			expect(preview.statusCode, preview.body).toBe(200)
			expect(preview.json()).toMatchObject({
				uploadId,
				parsedRowCount: 3,
				invalidRowCount: 1,
				duplicateRowCount: 0,
				inflowTotalCents: 10025,
				outflowTotalCents: 2515,
				rows: [
					{ isValid: true, amountCents: 10025 },
					{ isValid: true, amountCents: -2010 },
					{ isValid: true, amountCents: -505 },
					{ isValid: false, amountCents: null, invalidReason: 'invalid_amount' }
				]
			})
			expect(getAccountTransactions(databaseClient, accountId)).toEqual([])

			const confirmation = await app.inject({
				method: 'POST',
				url: `/api/uploads/${uploadId}/import`,
				payload: { columnMapping, skipDuplicates: true }
			})
			expect(confirmation.statusCode, confirmation.body).toBe(200)
			expect(confirmation.json()).toEqual({
				uploadId,
				insertedCount: 3,
				skippedDuplicateCount: 0,
				invalidRowCount: 1
			})
			return { accountId, uploadId }
		}, true)

		await withServer(workspaceRoot, async (app, databaseClient) => {
			const { db } = databaseClient
			expect(db.select().from(accountsTable).where(eq(accountsTable.id, accountId)).get())
				.toMatchObject({ id: accountId, ...account })
			const upload = db.select().from(csvUploadsTable).where(eq(csvUploadsTable.id, uploadId)).get()
			expect(upload).toMatchObject({
				id: uploadId,
				accountId,
				fileName,
				status: 'imported',
				originalFileHash: createHash('sha256').update(csv).digest('hex')
			})
			if (!upload) {
				throw new Error('Expected the imported upload to persist after reopening')
			}
			expect(await readFile(join(workspaceRoot, upload.storedFilePath))).toEqual(Buffer.from(csv))

			const originalTransactions = getAccountTransactions(databaseClient, accountId)
			expect(originalTransactions).toEqual(expectedTransactions.map((transaction) => ({
				...transaction,
				uploadId,
				currency: 'USD'
			})))

			const repeatedUploadId = await uploadCsv(app, accountId)
			expect(repeatedUploadId).not.toBe(uploadId)
			const confirmation = await app.inject({
				method: 'POST',
				url: `/api/uploads/${repeatedUploadId}/import`,
				payload: { columnMapping, skipDuplicates: true }
			})
			expect(confirmation.statusCode, confirmation.body).toBe(200)
			expect(confirmation.json()).toEqual({
				uploadId: repeatedUploadId,
				insertedCount: 0,
				skippedDuplicateCount: 3,
				invalidRowCount: 1
			})

			const transactions = getAccountTransactions(databaseClient, accountId)
			expect(transactions).toEqual(originalTransactions)
			expect(transactions.reduce((total, transaction) => total + transaction.amount, 0)).toBe(7510)
		})
	} finally {
		await rm(workspaceRoot, { recursive: true, force: true })
	}
})
