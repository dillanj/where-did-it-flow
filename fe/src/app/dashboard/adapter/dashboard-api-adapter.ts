import { AppError } from '../../shared/errors/app-error'
import type { DashboardApiPort } from '../domain/domain-ports'
import { unpackMonthlyDashboard } from './unpackers'

export const createDashboardApiAdapter = (input: { apiBaseUrl: string }): DashboardApiPort => ({
	getMonthlyDashboard: async ({ year, month, accountId, includePositiveOutflowsAsIncome }) => {
		const query = new URLSearchParams({
			range: 'month',
			year,
			month,
			includePositiveOutflowsAsIncome: String(includePositiveOutflowsAsIncome)
		})

		if (accountId !== null) {
			query.set('accountId', accountId)
		}

		const response = await fetch(`${input.apiBaseUrl}/api/dashboard-data?${query}`)
		if (!response.ok) {
			throw new AppError(`Dashboard request failed with status ${response.status}.`)
		}

		return unpackMonthlyDashboard(await response.json(), includePositiveOutflowsAsIncome)
	}
})
