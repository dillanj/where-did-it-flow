import type { Account } from '../../../accounts/domain/domain-model'
import type { DashboardFilters } from '../../domain/domain-model'
import type { DashboardPresenter } from '../../presenter/dashboard-presenter'

type DashboardScreenProps = {
	accounts: readonly Account[]
	filters: DashboardFilters
	dashboard: ReturnType<DashboardPresenter['broadcasts']['dashboard']['get']>
	onMonthChange: DashboardPresenter['setMonth']
	onAccountChange: DashboardPresenter['setAccount']
	onPositiveOutflowsChange: DashboardPresenter['setIncludePositiveOutflowsAsIncome']
	onRetry: DashboardPresenter['retry']
}

const DashboardResult = ({ dashboard, onRetry }: Pick<DashboardScreenProps, 'dashboard' | 'onRetry'>) => {
	if (dashboard.status === 'loading') {
		return <p className='status' role='status'>Loading monthly dashboard…</p>
	}

	if (dashboard.status === 'invalid') {
		return <p className='status error' id='dashboard-invalid-month' role='alert'>{dashboard.message}</p>
	}

	if (dashboard.status === 'error') {
		return (
			<>
				<p className='status error' role='alert'>{dashboard.message}</p>
				<div className='actions'>
					<button type='button' className='accent' onClick={onRetry}>Retry</button>
				</div>
			</>
		)
	}

	return (
		<>
			{dashboard.status === 'empty' ? (
				<p className='status' role='status'>No cash flow for this selection.</p>
			) : null}
			<dl className='stat-grid dashboard-totals'>
				{dashboard.totals.map(({ label, amount }) => (
					<div key={label}>
						<dt>{label}</dt>
						<dd>{amount}</dd>
					</div>
				))}
			</dl>
			<h2 id='dashboard-breakdown'>Category breakdown</h2>
			{dashboard.categories.length === 0 ? (
				<p className='empty-state'>No category spending for this selection.</p>
			) : (
				<table className='dashboard-breakdown' aria-labelledby='dashboard-breakdown'>
					<thead>
						<tr>
							<th scope='col'>Category</th>
							<th scope='col'>Total</th>
							<th scope='col'>Transactions</th>
						</tr>
					</thead>
					<tbody>
						{dashboard.categories.map((category) => (
							<tr key={category.id ?? ''}>
								<th scope='row'>{category.name}</th>
								<td>{category.total}</td>
								<td>{category.transactionCount}</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</>
	)
}

export const DashboardScreen = ({
	accounts,
	filters,
	dashboard,
	onMonthChange,
	onAccountChange,
	onPositiveOutflowsChange,
	onRetry
}: DashboardScreenProps) => {
	const isMonthInvalid = dashboard.status === 'invalid'

	return (
		<section className='panel dashboard' aria-labelledby='dashboard-title'>
			<h1 id='dashboard-title'>Monthly dashboard</h1>
			<div className='mapping-grid dashboard-filters' role='group' aria-label='Dashboard filters'>
				<label>
					<span>Month</span>
					<input
						type='month'
						min='0001-01'
						max='9999-12'
						required
						value={filters.month}
						aria-invalid={isMonthInvalid}
						aria-describedby={isMonthInvalid ? 'dashboard-invalid-month' : undefined}
						onChange={(event) => void onMonthChange(event.currentTarget.value)}
					/>
				</label>
				<label>
					<span>Account</span>
					<select value={filters.accountId ?? ''} onChange={(event) => void onAccountChange(event.currentTarget.value)}>
						<option value=''>All accounts</option>
						{accounts.map((account) => (
							<option key={account.id} value={account.id}>{account.name}</option>
						))}
					</select>
				</label>
				<label className='toggle-row'>
					<input
						type='checkbox'
						checked={filters.includePositiveOutflowsAsIncome}
						onChange={(event) => void onPositiveOutflowsChange(event.currentTarget.checked)}
					/>
					<span>Include positive outflows as income</span>
				</label>
			</div>
			<DashboardResult dashboard={dashboard} onRetry={onRetry} />
		</section>
	)
}
