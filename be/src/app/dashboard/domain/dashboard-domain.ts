import type {
	CategoryBreakdownEntry,
	DashboardOptions,
	DashboardTransaction,
	MonthlyDashboard
} from './domain-model'

export const calculateMonthlyDashboard = (
	transactions: readonly DashboardTransaction[],
	options: DashboardOptions = {}
): MonthlyDashboard => {
	let inflowTotalCents = 0
	let outflowTotalCents = 0
	let positiveOutflowTotalCents = 0
	const categories = new Map<string | null, CategoryBreakdownEntry>()

	for (const { amountCents, primaryCategory, outflowClassification } of transactions) {
		assertSafeCents(amountCents)

		if (amountCents >= 0) {
			inflowTotalCents = addCents(inflowTotalCents, amountCents)
			continue
		}

		const magnitudeCents = -amountCents

		if (outflowClassification === 'positive_outflow') {
			positiveOutflowTotalCents = addCents(positiveOutflowTotalCents, magnitudeCents)

			if (options.includePositiveOutflowsAsIncome) {
				inflowTotalCents = addCents(inflowTotalCents, magnitudeCents)
				continue
			}
		}

		outflowTotalCents = addCents(outflowTotalCents, magnitudeCents)
		const categoryId = primaryCategory?.id ?? null
		const existingCategory = categories.get(categoryId)

		if (existingCategory) {
			existingCategory.totalCents += magnitudeCents
			existingCategory.transactionCount += 1
		} else {
			categories.set(categoryId, {
				categoryId,
				categoryName: primaryCategory?.name ?? 'Uncategorized',
				totalCents: magnitudeCents,
				transactionCount: 1
			})
		}
	}

	return {
		summary: {
			inflowTotalCents,
			outflowTotalCents,
			netTotalCents: inflowTotalCents - outflowTotalCents,
			positiveOutflowTotalCents
		},
		categoryBreakdown: [...categories.values()].sort(compareCategories)
	}
}

const assertSafeCents = (amountCents: number) => {
	if (!Number.isSafeInteger(amountCents)) {
		throw new RangeError('Dashboard amounts and totals must be safe integer cents')
	}
}

const addCents = (totalCents: number, amountCents: number) => {
	const sumCents = totalCents + amountCents
	assertSafeCents(sumCents)
	return sumCents
}

const compareText = (left: string, right: string) => {
	if (left < right) return -1
	if (left > right) return 1
	return 0
}

const compareCategories = (left: CategoryBreakdownEntry, right: CategoryBreakdownEntry) => {
	const byTotal = right.totalCents - left.totalCents
	if (byTotal !== 0) return byTotal

	const byName = compareText(left.categoryName, right.categoryName)
	if (byName !== 0) return byName

	if (left.categoryId === null) return right.categoryId === null ? 0 : -1
	if (right.categoryId === null) return 1
	return compareText(left.categoryId, right.categoryId)
}
