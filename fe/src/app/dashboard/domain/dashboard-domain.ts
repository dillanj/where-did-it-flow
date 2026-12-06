import { Signal } from '@tcn/state'
import type { DashboardData, DashboardFilters, DashboardState } from './domain-model'
import type { DashboardApiPort } from './domain-ports'

const getLocalMonth = (date: Date) => {
	const year = String(date.getFullYear()).padStart(4, '0')
	const month = String(date.getMonth() + 1).padStart(2, '0')
	return `${year}-${month}`
}

const isEmpty = ({ summary, categoryBreakdown }: DashboardData) => {
	return summary.inflowTotalCents === 0 &&
		summary.outflowTotalCents === 0 &&
		summary.positiveOutflowTotalCents === 0 &&
		categoryBreakdown.length === 0
}

export class DashboardDomain {
	private readonly _api: DashboardApiPort
	private readonly _filters: Signal<DashboardFilters>
	private readonly _state = new Signal<DashboardState>({ status: 'loading' })
	private _requestVersion = 0
	private _disposed = false

	constructor(input: { api: DashboardApiPort; now?: Date }) {
		this._api = input.api
		this._filters = new Signal<DashboardFilters>({
			month: getLocalMonth(input.now ?? new Date()),
			accountId: null,
			includePositiveOutflowsAsIncome: false
		})
	}

	get broadcasts() {
		return { filters: this._filters.broadcast, state: this._state.broadcast }
	}

	setFilters = async (filters: Partial<DashboardFilters>) => {
		this._filters.set({ ...this._filters.get(), ...filters })
		await this.refresh()
	}

	refresh = async () => {
		if (this._disposed) {
			return
		}

		const requestVersion = ++this._requestVersion
		const { month, accountId, includePositiveOutflowsAsIncome } = this._filters.get()

		if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(month) || month.length !== 7 || month.startsWith('0000-')) {
			this._state.set({ status: 'invalid', message: 'Choose a month in a four-digit year.' })
			return
		}

		this._state.set({ status: 'loading' })

		try {
			const data = await this._api.getMonthlyDashboard({
				year: month.slice(0, 4),
				month: month.slice(5),
				accountId,
				includePositiveOutflowsAsIncome
			})

			if (requestVersion === this._requestVersion) {
				this._state.set({ status: isEmpty(data) ? 'empty' : 'populated', data })
			}
		} catch {
			if (requestVersion === this._requestVersion) {
				this._state.set({ status: 'error', message: 'Could not load monthly dashboard data.' })
			}
		}
	}

	dispose = () => {
		this._disposed = true
		this._requestVersion += 1
		this._filters.dispose()
		this._state.dispose()
	}
}
