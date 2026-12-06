import { afterEach, expect, it, vi } from 'vitest'
import { createDashboardApiAdapter } from '../dashboard-api-adapter'
import { unpackMonthlyDashboard } from '../unpackers'

const summary = {
	inflowTotalCents: 10025,
	outflowTotalCents: 2515,
	netTotalCents: 7510,
	positiveOutflowTotalCents: 505
}
const categoryBreakdown = [
	{ categoryId: null, categoryName: 'Uncategorized', totalCents: 2010, transactionCount: 1 },
	{ categoryId: 'adjustments', categoryName: 'Adjustments', totalCents: 505, transactionCount: 1 }
]

afterEach(() => {
	vi.unstubAllGlobals()
})

it('requests the monthly API with encoded filters and maps the aggregate response in its original order', async () => {
	const fetch = vi.fn().mockResolvedValue(Response.json({ summary, categoryBreakdown, transactions: [] }))
	vi.stubGlobal('fetch', fetch)
	const api = createDashboardApiAdapter({ apiBaseUrl: 'http://test.local' })

	const dashboard = await api.getMonthlyDashboard({
		year: '2025',
		month: '12',
		accountId: 'account&one',
		includePositiveOutflowsAsIncome: true
	})
	expect(fetch).toHaveBeenCalledWith(
		'http://test.local/api/dashboard-data?range=month&year=2025&month=12&includePositiveOutflowsAsIncome=true&accountId=account%26one'
	)
	expect(dashboard).toEqual({ summary, categoryBreakdown })
})

it('omits the account parameter for all accounts and rejects an unsuccessful response', async () => {
	const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 500 }))
	vi.stubGlobal('fetch', fetch)
	const api = createDashboardApiAdapter({ apiBaseUrl: 'http://test.local' })

	await expect(api.getMonthlyDashboard({
		year: '2025',
		month: '12',
		accountId: null,
		includePositiveOutflowsAsIncome: false
	})).rejects.toThrow('Dashboard request failed with status 500.')
	expect(fetch).toHaveBeenCalledWith(
		'http://test.local/api/dashboard-data?range=month&year=2025&month=12&includePositiveOutflowsAsIncome=false'
	)
})

it.each([
	null,
	{ summary, categoryBreakdown: null },
	{ summary: { ...summary, netTotalCents: Number.MAX_SAFE_INTEGER + 1 }, categoryBreakdown },
	{ summary: { ...summary, outflowTotalCents: '2515' }, categoryBreakdown },
	{ summary, categoryBreakdown: [{ ...categoryBreakdown[0], transactionCount: 0.5 }] },
	{ summary, categoryBreakdown: [{ ...categoryBreakdown[0], categoryId: 123 }] }
])('rejects a malformed API response (%j)', (response) => {
	expect(() => unpackMonthlyDashboard(response, false)).toThrow('Invalid monthly dashboard response.')
})

it.each([
	{ ...summary, netTotalCents: 7509 },
	{ ...summary, outflowTotalCents: 2514, netTotalCents: 7511 },
	{ ...summary, positiveOutflowTotalCents: 2516 }
])('rejects a contradictory summary (%j)', (contradictorySummary) => {
	expect(() => unpackMonthlyDashboard({ summary: contradictorySummary, categoryBreakdown }, false))
		.toThrow('Invalid monthly dashboard response.')
})

it('validates the positive outflow subtotal against the inflow group when the option is enabled', () => {
	const reclassified = { ...summary, positiveOutflowTotalCents: 2516 }

	expect(unpackMonthlyDashboard({ summary: reclassified, categoryBreakdown }, true).summary)
		.toEqual(reclassified)
	expect(() => unpackMonthlyDashboard({
		summary: { ...summary, positiveOutflowTotalCents: 10026 },
		categoryBreakdown
	}, true)).toThrow('Invalid monthly dashboard response.')
})

it('checks category cents exactly at the safe integer boundary', () => {
	const boundarySummary = {
		inflowTotalCents: 0,
		outflowTotalCents: Number.MAX_SAFE_INTEGER,
		netTotalCents: Number.MIN_SAFE_INTEGER,
		positiveOutflowTotalCents: 0
	}
	const boundaryCategories = [
		{ categoryId: 'first', categoryName: 'First', totalCents: Number.MAX_SAFE_INTEGER - 1, transactionCount: 1 },
		{ categoryId: 'second', categoryName: 'Second', totalCents: 1, transactionCount: 1 }
	]

	expect(unpackMonthlyDashboard({ summary: boundarySummary, categoryBreakdown: boundaryCategories }, false).summary)
		.toEqual(boundarySummary)
	expect(() => unpackMonthlyDashboard({
		summary: boundarySummary,
		categoryBreakdown: [...boundaryCategories, { categoryId: 'third', categoryName: 'Third', totalCents: 1, transactionCount: 1 }]
	}, false)).toThrow('Invalid monthly dashboard response.')
})
