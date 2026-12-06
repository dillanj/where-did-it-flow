export type DashboardFilters = Readonly<{
	month: string
	accountId: string | null
	includePositiveOutflowsAsIncome: boolean
}>

export type DashboardQuery = Omit<DashboardFilters, 'month'> & {
	year: string
	month: string
}

export type DashboardSummary = {
	inflowTotalCents: number
	outflowTotalCents: number
	netTotalCents: number
	positiveOutflowTotalCents: number
}

export type DashboardCategory = {
	categoryId: string | null
	categoryName: string
	totalCents: number
	transactionCount: number
}

export type DashboardData = {
	summary: DashboardSummary
	categoryBreakdown: DashboardCategory[]
}

export type DashboardState =
	| { status: 'loading' }
	| { status: 'invalid'; message: string }
	| { status: 'error'; message: string }
	| { status: 'empty' | 'populated'; data: DashboardData }
