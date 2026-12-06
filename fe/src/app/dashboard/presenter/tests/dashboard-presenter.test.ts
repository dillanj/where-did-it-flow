import { expect, it } from 'vitest'
import { formatUsdCents } from '../dashboard-presenter'

it.each([
	[0, '$0.00'],
	[1, '$0.01'],
	[-1, '-$0.01'],
	[10025, '$100.25'],
	[Number.MAX_SAFE_INTEGER, '$90,071,992,547,409.91'],
	[Number.MIN_SAFE_INTEGER, '-$90,071,992,547,409.91']
])('formats %i USD cents exactly', (cents, expected) => {
	expect(formatUsdCents(cents)).toBe(expected)
})
