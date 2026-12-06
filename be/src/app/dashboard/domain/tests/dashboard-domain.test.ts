import { describe, expect, it } from 'vitest'
import { calculateMonthlyDashboard } from '../dashboard-domain'
import type { DashboardTransaction } from '../domain-model'

const transaction = (
	amountCents: number,
	primaryCategory: DashboardTransaction['primaryCategory'] = null,
	outflowClassification: DashboardTransaction['outflowClassification'] = null
): DashboardTransaction => Object.freeze({
	amountCents,
	primaryCategory: Object.freeze(primaryCategory),
	outflowClassification
})

describe('calculateMonthlyDashboard', () => {
	const transactions = Object.freeze([
		transaction(10000),
		transaction(-1250, { id: 'groceries', name: 'Groceries' }, 'negative_outflow'),
		transaction(-250),
		transaction(-500, { id: 'refunds', name: 'Refunds' }, 'positive_outflow')
	])
	const groceries = {
		categoryId: 'groceries',
		categoryName: 'Groceries',
		totalCents: 1250,
		transactionCount: 1
	}
	const uncategorized = {
		categoryId: null,
		categoryName: 'Uncategorized',
		totalCents: 250,
		transactionCount: 1
	}
	const refunds = {
		categoryId: 'refunds',
		categoryName: 'Refunds',
		totalCents: 500,
		transactionCount: 1
	}

	it.each([
		{
			mode: 'default',
			options: undefined,
			inflow: 10000,
			outflow: 2000,
			net: 8000,
			categories: [groceries, refunds, uncategorized]
		},
		{
			mode: 'disabled',
			options: { includePositiveOutflowsAsIncome: false },
			inflow: 10000,
			outflow: 2000,
			net: 8000,
			categories: [groceries, refunds, uncategorized]
		},
		{
			mode: 'enabled',
			options: { includePositiveOutflowsAsIncome: true },
			inflow: 10500,
			outflow: 1500,
			net: 9000,
			categories: [groceries, uncategorized]
		}
	])('aggregates transactions with the $mode option', ({ options, inflow, outflow, net, categories }) => {
		const result = calculateMonthlyDashboard(transactions, options)

		expect(result).toEqual({
			summary: {
				inflowTotalCents: inflow,
				outflowTotalCents: outflow,
				netTotalCents: net,
				positiveOutflowTotalCents: 500
			},
			categoryBreakdown: categories
		})
		expect(result.categoryBreakdown.reduce((total, category) => total + category.totalCents, 0))
			.toBe(result.summary.outflowTotalCents)
	})

	it.each([
		{ label: 'empty', transactions: [] },
		{ label: 'zero amounts', transactions: [transaction(-0), transaction(0, null, 'positive_outflow')] }
	])('returns an empty breakdown and zero totals for $label', ({ transactions }) => {
		expect(calculateMonthlyDashboard(transactions)).toEqual({
			summary: {
				inflowTotalCents: 0,
				outflowTotalCents: 0,
				netTotalCents: 0,
				positiveOutflowTotalCents: 0
			},
			categoryBreakdown: []
		})
	})

	it('groups by ID and breaks spending ties by name and then by ID', () => {
		const categoryZ = { id: 'z', name: 'Books' }
		const sameTotalTransactions = [
			transaction(-100, { id: 'uncategorized', name: 'Uncategorized' }),
			transaction(-100),
			transaction(-100, { id: 'a', name: 'Clothes' }),
			transaction(-30, categoryZ),
			transaction(-100, { id: 'b', name: 'Books' }),
			transaction(-70, categoryZ),
			transaction(50, categoryZ, 'positive_outflow')
		]
		const result = calculateMonthlyDashboard(sameTotalTransactions)

		expect(result.summary).toEqual({
			inflowTotalCents: 50,
			outflowTotalCents: 500,
			netTotalCents: -450,
			positiveOutflowTotalCents: 0
		})
		expect(result.categoryBreakdown).toEqual([
			{ categoryId: 'b', categoryName: 'Books', totalCents: 100, transactionCount: 1 },
			{ categoryId: 'z', categoryName: 'Books', totalCents: 100, transactionCount: 2 },
			{ categoryId: 'a', categoryName: 'Clothes', totalCents: 100, transactionCount: 1 },
			{ categoryId: null, categoryName: 'Uncategorized', totalCents: 100, transactionCount: 1 },
			{ categoryId: 'uncategorized', categoryName: 'Uncategorized', totalCents: 100, transactionCount: 1 }
		])
		expect(calculateMonthlyDashboard([...sameTotalTransactions].reverse())).toEqual(result)
	})

	it('accepts the largest safe cent totals without losing precision', () => {
		const max = Number.MAX_SAFE_INTEGER
		const result = calculateMonthlyDashboard([
			transaction(max),
			transaction(-(max - 2)),
			transaction(-1, null, 'positive_outflow')
		])

		expect(result.summary).toEqual({
			inflowTotalCents: max,
			outflowTotalCents: max - 1,
			netTotalCents: 1,
			positiveOutflowTotalCents: 1
		})
		expect(result.categoryBreakdown[0]?.totalCents).toBe(max - 1)
	})

	it.each([1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1, Number.MIN_SAFE_INTEGER - 1])(
		'rejects an invalid cent amount (%s)',
		(amountCents) => {
			expect(() => calculateMonthlyDashboard([transaction(amountCents)])).toThrow(RangeError)
		}
	)

	it.each([
		[transaction(Number.MAX_SAFE_INTEGER), transaction(1)],
		[transaction(Number.MIN_SAFE_INTEGER), transaction(-1)],
		[transaction(Number.MAX_SAFE_INTEGER), transaction(-1, null, 'positive_outflow')]
	])('rejects an unsafe running total', (first, second) => {
		expect(() => calculateMonthlyDashboard([first, second], {
			includePositiveOutflowsAsIncome: true
		})).toThrow(RangeError)
	})
})
