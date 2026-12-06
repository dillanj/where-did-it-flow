import { derive } from '@tcn/state'
import type { DashboardDomain } from '../domain/dashboard-domain'

const usdFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export const formatUsdCents = (amountCents: number) => {
	const cents = BigInt(amountCents)
	const dollars = cents / 100n
	const remainder = cents % 100n
	const fraction = String(remainder < 0n ? -remainder : remainder).padStart(2, '0')
	const signedDollars = dollars === 0n && cents < 0n ? -0 : dollars

	return usdFormatter.formatToParts(signedDollars)
		.map((part) => part.type === 'fraction' ? fraction : part.value)
		.join('')
}

export const createDashboardPresenter = (domain: DashboardDomain) => {
	const dashboard = derive(domain.broadcasts.state, (state) => {
		if (!('data' in state)) {
			return state
		}

		const { summary, categoryBreakdown } = state.data
		return {
			status: state.status,
			totals: [
				{ label: 'Inflow', amount: formatUsdCents(summary.inflowTotalCents) },
				{ label: 'Outflow', amount: formatUsdCents(summary.outflowTotalCents) },
				{ label: 'Net', amount: formatUsdCents(summary.netTotalCents) },
				{ label: 'Positive outflows', amount: formatUsdCents(summary.positiveOutflowTotalCents) }
			],
			categories: categoryBreakdown.map((category) => ({
				id: category.categoryId,
				name: category.categoryName,
				total: formatUsdCents(category.totalCents),
				transactionCount: category.transactionCount
			}))
		}
	})

	return {
		broadcasts: { filters: domain.broadcasts.filters, dashboard: dashboard.broadcast },
		setMonth: (month: string) => domain.setFilters({ month }),
		setAccount: (accountId: string) => domain.setFilters({ accountId: accountId || null }),
		setIncludePositiveOutflowsAsIncome: (value: boolean) => {
			return domain.setFilters({ includePositiveOutflowsAsIncome: value })
		},
		retry: domain.refresh,
		dispose: () => dashboard.dispose()
	}
}

export type DashboardPresenter = ReturnType<typeof createDashboardPresenter>
