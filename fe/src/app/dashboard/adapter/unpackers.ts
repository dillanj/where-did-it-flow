import { AppError } from '../../shared/errors/app-error'
import type { DashboardCategory, DashboardData, DashboardSummary } from '../domain/domain-model'

const invalidResponse = () => new AppError('Invalid monthly dashboard response.')

const isRecord = (value: unknown): value is Record<string, unknown> => {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
}

const unpackRecord = (value: unknown): Record<string, unknown> => {
	if (!isRecord(value)) {
		throw invalidResponse()
	}

	return value
}

const unpackInteger = (value: unknown, minimum: number) => {
	if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum) {
		throw invalidResponse()
	}

	return value
}

const unpackSummary = (value: unknown): DashboardSummary => {
	const summary = unpackRecord(value)

	return {
		inflowTotalCents: unpackInteger(summary.inflowTotalCents, 0),
		outflowTotalCents: unpackInteger(summary.outflowTotalCents, 0),
		netTotalCents: unpackInteger(summary.netTotalCents, Number.MIN_SAFE_INTEGER),
		positiveOutflowTotalCents: unpackInteger(summary.positiveOutflowTotalCents, 0)
	}
}

const unpackCategory = (value: unknown): DashboardCategory => {
	const { categoryId, categoryName, totalCents, transactionCount } = unpackRecord(value)

	if ((categoryId !== null && typeof categoryId !== 'string') || typeof categoryName !== 'string') {
		throw invalidResponse()
	}

	return {
		categoryId,
		categoryName,
		totalCents: unpackInteger(totalCents, 0),
		transactionCount: unpackInteger(transactionCount, 0)
	}
}

export const unpackMonthlyDashboard = (value: unknown, includePositiveOutflowsAsIncome: boolean): DashboardData => {
	const payload = unpackRecord(value)

	if (!Array.isArray(payload.categoryBreakdown)) {
		throw invalidResponse()
	}

	const summary = unpackSummary(payload.summary)
	const categoryBreakdown = payload.categoryBreakdown.map(unpackCategory)
	const { inflowTotalCents, outflowTotalCents, netTotalCents, positiveOutflowTotalCents } = summary
	const reportedPositiveOutflowGroup = includePositiveOutflowsAsIncome ? inflowTotalCents : outflowTotalCents
	const categoryTotal = categoryBreakdown.reduce((total, category) => total + BigInt(category.totalCents), 0n)

	if (
		BigInt(inflowTotalCents) - BigInt(outflowTotalCents) !== BigInt(netTotalCents) ||
		categoryTotal !== BigInt(outflowTotalCents) ||
		positiveOutflowTotalCents > reportedPositiveOutflowGroup
	) {
		throw invalidResponse()
	}

	return { summary, categoryBreakdown }
}
