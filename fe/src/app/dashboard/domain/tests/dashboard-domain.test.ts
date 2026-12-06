import { describe, expect, it, vi } from 'vitest'
import { DashboardDomain } from '../dashboard-domain'
import type { DashboardData } from '../domain-model'
import type { DashboardApiPort } from '../domain-ports'

const emptyData: DashboardData = {
	summary: {
		inflowTotalCents: 0,
		outflowTotalCents: 0,
		netTotalCents: 0,
		positiveOutflowTotalCents: 0
	},
	categoryBreakdown: []
}

const sampleData: DashboardData = {
	summary: {
		inflowTotalCents: 10025,
		outflowTotalCents: 2515,
		netTotalCents: 7510,
		positiveOutflowTotalCents: 505
	},
	categoryBreakdown: [
		{ categoryId: null, categoryName: 'Uncategorized', totalCents: 2515, transactionCount: 2 }
	]
}

const setup = (getMonthlyDashboard: DashboardApiPort['getMonthlyDashboard']) => {
	return new DashboardDomain({
		api: { getMonthlyDashboard },
		now: new Date(2025, 11, 31, 23, 59)
	})
}

describe('monthly dashboard domain', () => {
	it('uses the current local month by default and loads data for the selected filters', async () => {
		const getMonthlyDashboard = vi.fn().mockResolvedValue(sampleData)
		const domain = setup(getMonthlyDashboard)

		await domain.refresh()

		expect(domain.broadcasts.filters.get()).toEqual({
			month: '2025-12',
			accountId: null,
			includePositiveOutflowsAsIncome: false
		})
		expect(getMonthlyDashboard).toHaveBeenLastCalledWith({
			year: '2025',
			month: '12',
			accountId: null,
			includePositiveOutflowsAsIncome: false
		})
		expect(domain.broadcasts.state.get()).toEqual({ status: 'populated', data: sampleData })

		await domain.setFilters({
			month: '2026-01',
			accountId: 'account-1',
			includePositiveOutflowsAsIncome: true
		})
		expect(getMonthlyDashboard).toHaveBeenLastCalledWith({
			year: '2026',
			month: '01',
			accountId: 'account-1',
			includePositiveOutflowsAsIncome: true
		})
		domain.dispose()
	})

	it('exposes loading, recoverable error, and empty states', async () => {
		const getMonthlyDashboard = vi.fn()
			.mockRejectedValueOnce(new Error('network error'))
			.mockResolvedValueOnce(emptyData)
		const domain = setup(getMonthlyDashboard)

		const failedRequest = domain.refresh()
		expect(domain.broadcasts.state.get()).toEqual({ status: 'loading' })
		await failedRequest
		expect(domain.broadcasts.state.get()).toMatchObject({ status: 'error' })

		await domain.refresh()
		expect(domain.broadcasts.state.get()).toEqual({ status: 'empty', data: emptyData })
		expect(getMonthlyDashboard).toHaveBeenCalledTimes(2)
		domain.dispose()
	})

	it.each(['', '2026-1', '2026-13', '10000-01', '2026-01\n', '0000-01'])(
		'rejects an invalid month before requesting the API (%j)',
		async (month) => {
			const getMonthlyDashboard = vi.fn()
			const domain = setup(getMonthlyDashboard)

			await domain.setFilters({ month })

			expect(domain.broadcasts.state.get()).toMatchObject({ status: 'invalid' })
			expect(getMonthlyDashboard).not.toHaveBeenCalled()
			domain.dispose()
		}
	)

	it('keeps a newer successful response when an earlier request completes afterward', async () => {
		let completeRequest: () => void = () => { throw new Error('Request was not started') }
		const staleResponse = new Promise<DashboardData>((resolve) => {
			completeRequest = () => resolve(emptyData)
		})
		const getMonthlyDashboard = vi.fn()
			.mockReturnValueOnce(staleResponse)
			.mockResolvedValueOnce(sampleData)
		const domain = setup(getMonthlyDashboard)

		const firstRequest = domain.refresh()
		await domain.setFilters({ month: '2026-01' })
		completeRequest()
		await firstRequest

		expect(domain.broadcasts.state.get()).toEqual({ status: 'populated', data: sampleData })
		domain.dispose()
	})

	it('keeps the invalid selection if the previous request fails afterward', async () => {
		let failRequest: () => void = () => { throw new Error('Request was not started') }
		const staleResponse = new Promise<DashboardData>((_, reject) => {
			failRequest = () => reject(new Error('previous request failed'))
		})
		const domain = setup(() => staleResponse)

		const firstRequest = domain.refresh()
		await domain.setFilters({ month: '' })
		failRequest()
		await firstRequest

		expect(domain.broadcasts.state.get()).toMatchObject({ status: 'invalid' })
		domain.dispose()
	})
})
