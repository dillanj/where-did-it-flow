import type { DashboardTransaction } from './domain-model'

export type DashboardMonthInterval = {
	startDateInclusive: string
	endDateExclusive: string | null
	accountId?: string
}

export type DashboardRepositoryPort = {
	accountExists: (accountId: string) => boolean
	listTransactions: (interval: DashboardMonthInterval) => readonly DashboardTransaction[]
}
