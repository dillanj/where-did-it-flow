import { AppError } from '../../../shared/errors/app-error'
import { calculateMonthlyDashboard } from '../domain/dashboard-domain'
import type { DashboardOptions } from '../domain/domain-model'
import type { DashboardRepositoryPort } from '../domain/domain-ports'

export type MonthlyDashboardQuery = DashboardOptions & {
	year: number
	month: number
	accountId?: string
}

const firstOfMonth = (year: number, month: number) => {
	return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`
}

const firstOfNextMonth = (year: number, month: number) => {
	if (month < 12) {
		return firstOfMonth(year, month + 1)
	}

	return year === 9999 ? null : firstOfMonth(year + 1, 1)
}

export const createDashboardService = (repository: DashboardRepositoryPort) => {
	const getMonthlyDashboard = (query: MonthlyDashboardQuery) => {
		const { year, month, accountId, includePositiveOutflowsAsIncome } = query

		if (accountId !== undefined && !repository.accountExists(accountId)) {
			throw new AppError({
				code: 'account_not_found',
				message: 'Account was not found',
				statusCode: 404
			})
		}

		const transactions = repository.listTransactions({
			startDateInclusive: firstOfMonth(year, month),
			endDateExclusive: firstOfNextMonth(year, month),
			accountId
		})

		return calculateMonthlyDashboard(transactions, { includePositiveOutflowsAsIncome })
	}

	return { getMonthlyDashboard }
}

export type DashboardService = ReturnType<typeof createDashboardService>
