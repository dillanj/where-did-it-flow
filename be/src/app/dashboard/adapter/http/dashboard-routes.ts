import type { FastifyPluginAsync } from 'fastify'
import { AppError } from '../../../../shared/errors/app-error'
import type { DashboardService, MonthlyDashboardQuery } from '../../service/dashboard-service'

const supportedQueryKeys = new Set([
	'range',
	'year',
	'month',
	'accountId',
	'includePositiveOutflowsAsIncome'
])

const isAccountId = (value: unknown): value is string => {
	return typeof value === 'string' && value.length > 0 && !/\s/.test(value)
}

const packMonthlyDashboardQuery = (query: Record<string, unknown>): MonthlyDashboardQuery => {
	const { range, year, month, accountId, includePositiveOutflowsAsIncome } = query

	if (
		Object.keys(query).some((key) => !supportedQueryKeys.has(key)) ||
		range !== 'month' ||
		typeof year !== 'string' ||
		year.length !== 4 ||
		!/^[0-9]{4}$/.test(year) ||
		typeof month !== 'string' ||
		month !== month.trim() ||
		!/^(0?[1-9]|1[0-2])$/.test(month) ||
		(accountId !== undefined && !isAccountId(accountId)) ||
		(includePositiveOutflowsAsIncome !== undefined &&
			includePositiveOutflowsAsIncome !== 'true' &&
			includePositiveOutflowsAsIncome !== 'false')
	) {
		throw new AppError({
			code: 'invalid_dashboard_query',
			message: 'Invalid monthly dashboard query',
			statusCode: 400
		})
	}

	return {
		year: Number(year),
		month: Number(month),
		accountId,
		includePositiveOutflowsAsIncome: includePositiveOutflowsAsIncome === 'true'
	}
}

export const createDashboardRoutes = (service: DashboardService): FastifyPluginAsync => {
	return async (fastify) => {
		fastify.get<{ Querystring: Record<string, unknown> }>('/api/dashboard-data', async (request) => {
			return service.getMonthlyDashboard(packMonthlyDashboardQuery(request.query))
		})
	}
}
