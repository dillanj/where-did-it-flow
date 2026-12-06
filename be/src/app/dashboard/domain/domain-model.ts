import type { OutflowClassification } from '../../category-rules/domain/domain-model'

export type DashboardTransaction = Readonly<{
	amountCents: number
	primaryCategory: Readonly<{ id: string; name: string }> | null
	outflowClassification: OutflowClassification | null
}>

export type DashboardOptions = Readonly<{
	includePositiveOutflowsAsIncome?: boolean
}>

export type MonthlyDashboard = {
	summary: {
		inflowTotalCents: number
		outflowTotalCents: number
		netTotalCents: number
		positiveOutflowTotalCents: number
	}
	categoryBreakdown: CategoryBreakdownEntry[]
}

export type CategoryBreakdownEntry = {
	categoryId: string | null
	categoryName: string
	totalCents: number
	transactionCount: number
}
