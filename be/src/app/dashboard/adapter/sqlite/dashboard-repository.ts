import { and, eq, gte, inArray, lt, lte } from 'drizzle-orm'
import type { DatabaseClient } from '../../../../db/connection'
import { accountsTable, categoriesTable, transactionsTable } from '../../../../db/schema'
import type { DashboardRepositoryPort } from '../../domain/domain-ports'

export const createDashboardRepository = ({ db }: DatabaseClient): DashboardRepositoryPort => ({
	accountExists: (accountId) => {
		const account = db.select({ id: accountsTable.id })
			.from(accountsTable)
			.where(eq(accountsTable.id, accountId))
			.get()

		return account !== undefined
	},
	listTransactions: ({ startDateInclusive, endDateExclusive, accountId }) => {
		const transactionDate = transactionsTable.transactionDate
		// SQLite compares these ISO dates as text. The year after 9999 has five digits.
		const endOfMonth = endDateExclusive === null
			? lte(transactionDate, '9999-12-31')
			: lt(transactionDate, endDateExclusive)

		// Constrain the leading column of the account/date index even for all accounts.
		const account = accountId === undefined
			? inArray(transactionsTable.accountId, db.select({ id: accountsTable.id }).from(accountsTable))
			: eq(transactionsTable.accountId, accountId)

		return db.select({
			amountCents: transactionsTable.amount,
			primaryCategory: { id: categoriesTable.id, name: categoriesTable.name },
			outflowClassification: transactionsTable.outflowClassification
		})
			.from(transactionsTable)
			.leftJoin(categoriesTable, eq(transactionsTable.categoryId, categoriesTable.id))
			.where(and(
				gte(transactionDate, startDateInclusive),
				endOfMonth,
				account
			))
			.all()
	}
})
