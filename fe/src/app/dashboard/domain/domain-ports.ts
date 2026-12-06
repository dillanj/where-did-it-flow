import type { DashboardData, DashboardQuery } from './domain-model'

export type DashboardApiPort = {
	getMonthlyDashboard: (query: DashboardQuery) => Promise<DashboardData>
}
