import { useSignalValue } from '@tcn/state'
import type { AccountsPresenter } from '../../accounts/presenter/accounts-presenter'
import type { DashboardPresenter } from '../presenter/dashboard-presenter'
import { DashboardScreen } from './components/dashboard-screen'

export const DashboardWrapper = ({ presenter, accountsPresenter }: {
	presenter: DashboardPresenter
	accountsPresenter: AccountsPresenter
}) => {
	const accounts = useSignalValue(accountsPresenter.broadcasts.accounts)
	const filters = useSignalValue(presenter.broadcasts.filters)
	const dashboard = useSignalValue(presenter.broadcasts.dashboard)

	return (
		<DashboardScreen
			accounts={accounts}
			filters={filters}
			dashboard={dashboard}
			onMonthChange={presenter.setMonth}
			onAccountChange={presenter.setAccount}
			onPositiveOutflowsChange={presenter.setIncludePositiveOutflowsAsIncome}
			onRetry={presenter.retry}
		/>
	)
}
