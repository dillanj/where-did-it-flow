import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { createDatabaseClient, type DatabaseClient } from '../../../../../db/connection'
import { runDatabaseMigrations } from '../../../../../db/migrate'
import { createServer } from '../../../../../server/create-server'

const dashboardUrl = '/api/dashboard-data'
const decemberQuery = 'range=month&year=2025&month=12'
const emptyDashboard = {
	summary: {
		inflowTotalCents: 0,
		outflowTotalCents: 0,
		netTotalCents: 0,
		positiveOutflowTotalCents: 0
	},
	categoryBreakdown: []
}

let app: FastifyInstance
let databaseClient: DatabaseClient
let workspaceRoot: string
let checkingId: string
let emptyAccountId: string
let groceriesCategoryId: string
let adjustmentsCategoryId: string

const createRecord = async (url: string, payload: Record<string, unknown>) => {
	const response = await app.inject({ method: 'POST', url, payload })
	expect(response.statusCode, response.body).toBe(201)
	return response.json<{ id: string }>().id
}

const importRows = async (accountId: string, rows: string[]) => {
	const boundary = 'dashboard-statement-boundary'
	const uploadResponse = await app.inject({
		method: 'POST',
		url: `/api/accounts/${accountId}/uploads`,
		headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
		payload: Buffer.from([
			`--${boundary}`,
			'Content-Disposition: form-data; name="file"; filename="dashboard-sample.csv"',
			'Content-Type: text/csv',
			'',
			['Posting day,Details,Signed total', ...rows, ''].join('\n'),
			`--${boundary}--`,
			''
		].join('\r\n'))
	})

	expect(uploadResponse.statusCode, uploadResponse.body).toBe(201)
	const { id: uploadId } = uploadResponse.json<{ id: string }>()
	const importResponse = await app.inject({
		method: 'POST',
		url: `/api/uploads/${uploadId}/import`,
		payload: {
			skipDuplicates: true,
			columnMapping: {
				dateColumn: 'Posting day',
				descriptionColumn: 'Details',
				amountColumn: 'Signed total'
			}
		}
	})

	expect(importResponse.statusCode, importResponse.body).toBe(200)
	expect(importResponse.json()).toEqual({
		uploadId,
		insertedCount: rows.length,
		skippedDuplicateCount: 0,
		invalidRowCount: 0
	})
}

const getDashboard = async (query: string) => {
	const response = await app.inject({ method: 'GET', url: `${dashboardUrl}?${query}` })
	expect(response.statusCode, response.body).toBe(200)
	return response.json()
}

beforeAll(async () => {
	workspaceRoot = await mkdtemp(join(tmpdir(), 'money-flow-dashboard-'))
	databaseClient = createDatabaseClient(join(workspaceRoot, 'money-flow.sqlite'))

	try {
		runDatabaseMigrations(databaseClient)
		app = await createServer({ databaseClient, workspaceRoot })
	} catch (error) {
		databaseClient.sqlite.close()
		throw error
	}

	checkingId = await createRecord('/api/accounts', { name: 'Synthetic checking', type: 'checking' })
	const savingsId = await createRecord('/api/accounts', { name: 'Synthetic savings', type: 'savings' })
	emptyAccountId = await createRecord('/api/accounts', { name: 'Synthetic empty account', type: 'cash' })
	groceriesCategoryId = await createRecord('/api/categories', { name: 'Groceries' })
	await createRecord('/api/category-rules', {
		name: 'Synthetic groceries rule',
		categoryId: groceriesCategoryId,
		matchType: 'equals',
		matchValue: 'Synthetic groceries',
		priority: 1,
		isEnabled: true
	})
	adjustmentsCategoryId = await createRecord('/api/categories', { name: 'Adjustments' })
	await createRecord('/api/category-rules', {
		name: 'Synthetic positive outflow rule',
		categoryId: adjustmentsCategoryId,
		matchType: 'equals',
		matchValue: 'Synthetic adjustment',
		outflowClassification: 'positive_outflow',
		priority: 2,
		isEnabled: true
	})
	await importRows(checkingId, [
		'2025-11-30,Synthetic prior month,1.11',
		'2025-12-01,Synthetic payroll,100.25',
		'2025-12-31,Synthetic groceries,-20.10',
		'2025-12-31,Synthetic adjustment,-5.05',
		'2026-01-01,Synthetic transit,-3.00',
		'9999-11-30,Synthetic maximum-year prior month,8.00',
		'9999-12-31,Synthetic final date,7.00'
	])
	await importRows(savingsId, ['2025-12-15,Synthetic fee,-2.00'])

	const renameResponse = await app.inject({
		method: 'PATCH',
		url: `/api/categories/${groceriesCategoryId}`,
		payload: { name: 'Food and groceries' }
	})
	expect(renameResponse.statusCode, renameResponse.body).toBe(200)
})

afterAll(async () => {
	try {
		await app?.close()
	} finally {
		if (workspaceRoot) {
			await rm(workspaceRoot, { recursive: true, force: true })
		}
	}
})

it('reads the requested month, including the first day and excluding the first of the next month', async () => {
	expect(await getDashboard(decemberQuery)).toEqual({
		summary: {
			inflowTotalCents: 10025,
			outflowTotalCents: 2715,
			netTotalCents: 7310,
			positiveOutflowTotalCents: 505
		},
		categoryBreakdown: [
			{ categoryId: groceriesCategoryId, categoryName: 'Food and groceries', totalCents: 2010, transactionCount: 1 },
			{ categoryId: adjustmentsCategoryId, categoryName: 'Adjustments', totalCents: 505, transactionCount: 1 },
			{ categoryId: null, categoryName: 'Uncategorized', totalCents: 200, transactionCount: 1 }
		]
	})
	expect(await getDashboard('range=month&year=2026&month=01')).toEqual({
		summary: {
			inflowTotalCents: 0,
			outflowTotalCents: 300,
			netTotalCents: -300,
			positiveOutflowTotalCents: 0
		},
		categoryBreakdown: [
			{ categoryId: null, categoryName: 'Uncategorized', totalCents: 300, transactionCount: 1 }
		]
	})
})

it('scopes rows by account and applies the positive-outflow toggle', async () => {
	const query = `${decemberQuery}&accountId=${checkingId}`
	expect(await getDashboard(`${query}&includePositiveOutflowsAsIncome=false`)).toEqual({
		summary: {
			inflowTotalCents: 10025,
			outflowTotalCents: 2515,
			netTotalCents: 7510,
			positiveOutflowTotalCents: 505
		},
		categoryBreakdown: [
			{ categoryId: groceriesCategoryId, categoryName: 'Food and groceries', totalCents: 2010, transactionCount: 1 },
			{ categoryId: adjustmentsCategoryId, categoryName: 'Adjustments', totalCents: 505, transactionCount: 1 }
		]
	})
	expect(await getDashboard(`${query}&includePositiveOutflowsAsIncome=true`)).toEqual({
		summary: {
			inflowTotalCents: 10530,
			outflowTotalCents: 2010,
			netTotalCents: 8520,
			positiveOutflowTotalCents: 505
		},
		categoryBreakdown: [
			{ categoryId: groceriesCategoryId, categoryName: 'Food and groceries', totalCents: 2010, transactionCount: 1 }
		]
	})
})

it('supports the last month of the largest four-digit year', async () => {
	expect(await getDashboard('range=month&year=9999&month=12')).toEqual({
		summary: {
			inflowTotalCents: 700,
			outflowTotalCents: 0,
			netTotalCents: 700,
			positiveOutflowTotalCents: 0
		},
		categoryBreakdown: []
	})
})

it.each([
	{ scope: 'all accounts', scoped: false },
	{ scope: 'one account', scoped: true }
])('uses date bounds in the account/date index for $scope', async ({ scoped }) => {
	const { sqlite } = databaseClient
	const prepare = vi.spyOn(sqlite, 'prepare')

	try {
		const query = scoped ? `${decemberQuery}&accountId=${checkingId}` : decemberQuery
		await getDashboard(query)

		const transactionStatement = prepare.mock.calls
			.map(([statement]) => statement)
			.find((statement) => statement.includes('from "transactions"'))
		if (transactionStatement === undefined) {
			throw new Error('Expected the dashboard route to query transactions')
		}

		const bindings = scoped ? ['2025-12-01', '2026-01-01', checkingId] : ['2025-12-01', '2026-01-01']
		const plan = sqlite.prepare<string[], { detail: string }>(`EXPLAIN QUERY PLAN ${transactionStatement}`)
			.all(...bindings)
			.map(({ detail }) => detail)

		expect(plan).toContainEqual(expect.stringMatching(
			/SEARCH transactions USING INDEX idx_transactions_account_date \(account_id=\? AND transaction_date>\? AND transaction_date<\?\)/
		))
	} finally {
		prepare.mockRestore()
	}
})

it('returns zero totals for a month without transactions and for an empty account', async () => {
	expect(await getDashboard('range=month&year=2026&month=2')).toEqual(emptyDashboard)
	expect(await getDashboard(`${decemberQuery}&accountId=${emptyAccountId}`)).toEqual(emptyDashboard)
})

it('returns a stable 404 for an explicit unknown account', async () => {
	const response = await app.inject({
		method: 'GET',
		url: `${dashboardUrl}?${decemberQuery}&accountId=missing-account`
	})
	expect(response.statusCode).toBe(404)
	expect(response.json()).toEqual({ code: 'account_not_found', message: 'Account was not found' })
})

it.each([
	'',
	'year=2025&month=12',
	'range=month&month=12',
	'range=month&year=2025',
	'range=month&year=25&month=12',
	'range=month&year=2025%0A&month=12',
	'range=month&year=2025&month=0',
	'range=month&year=2025&month=13',
	'range=month&year=2025&month=1.0',
	'range=month&year=2025&month=12%0A',
	'range=year&year=2025&month=12',
	`${decemberQuery}&month=12`,
	`${decemberQuery}&accountId=`,
	`${decemberQuery}&accountId=%20missing-account`,
	`${decemberQuery}&includePositiveOutflowsAsIncome=TRUE`,
	`${decemberQuery}&includePositiveOutflowsAsIncome=1`,
	`${decemberQuery}&includePositiveOutflowsAsIncome=true&includePositiveOutflowsAsIncome=false`,
	`${decemberQuery}&preset=month`
])('rejects an invalid dashboard query (%s)', async (query) => {
	const response = await app.inject({ method: 'GET', url: `${dashboardUrl}?${query}` })
	expect(response.statusCode).toBe(400)
	expect(response.json()).toEqual({
		code: 'invalid_dashboard_query',
		message: 'Invalid monthly dashboard query'
	})
})
