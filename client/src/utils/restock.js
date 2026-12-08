// Budget allocation for the Restocking tab.
//
// Candidates arrive from GET /api/restocking/candidates already sorted by priority
// (increasing demand first, then stable, then decreasing; highest growth first within a
// trend). allocateBudget walks that list in order and funds each included item's
// needed_quantity until the budget runs out. The first item that cannot be fully funded
// gets as many whole units as the remaining budget buys, and every item after it is left
// unfunded, even a cheaper one that would still fit. This keeps the recommendation in
// strict priority order instead of skipping ahead to lower-priority items.
//
// All money math is done in integer cents so a budget that exactly matches a total is
// never lost to floating-point rounding (the backend validates in cents too).

export const RESTOCK_STATUS = {
  FULL: 'full', // needed quantity fully funded
  PARTIAL: 'partial', // some units funded; budget ran out on this item
  UNFUNDED: 'unfunded', // budget ran out at or before this item
  EXCLUDED: 'excluded', // user unchecked this item
  COVERED: 'covered' // nothing needed: stock on hand + units on order already cover the forecast
}

const toCents = (amount) => Math.round(amount * 100)

/**
 * @param {Array} candidates priority-sorted candidates from the API
 * @param {number} budget available budget in USD
 * @param {Set<string>} excludedSkus SKUs the user unchecked
 * @returns {{ lines: Array, totalCost: number, remaining: number, leadTimeDays: number, itemCount: number }}
 *   lines: one entry per candidate, in the same order, with added fields
 *   `quantity` (units recommended), `lineTotal` (USD) and `status` (a RESTOCK_STATUS value).
 */
export function allocateBudget(candidates, budget, excludedSkus = new Set()) {
  let remainingCents = Math.max(0, toCents(budget))
  let budgetExhausted = false

  const lines = candidates.map((candidate) => {
    const unfundedLine = (status) => ({ ...candidate, quantity: 0, lineTotal: 0, status })

    if (candidate.needed_quantity <= 0) return unfundedLine(RESTOCK_STATUS.COVERED)
    // Excluded items are skipped without consuming budget, so the next item moves up.
    if (excludedSkus.has(candidate.item_sku)) return unfundedLine(RESTOCK_STATUS.EXCLUDED)
    if (budgetExhausted) return unfundedLine(RESTOCK_STATUS.UNFUNDED)

    const unitCents = toCents(candidate.unit_cost)
    const affordable = unitCents > 0 ? Math.floor(remainingCents / unitCents) : candidate.needed_quantity
    const quantity = Math.min(candidate.needed_quantity, affordable)

    if (quantity < candidate.needed_quantity) budgetExhausted = true
    if (quantity === 0) return unfundedLine(RESTOCK_STATUS.UNFUNDED)

    const lineCents = quantity * unitCents
    remainingCents -= lineCents
    return {
      ...candidate,
      quantity,
      lineTotal: lineCents / 100,
      status: quantity === candidate.needed_quantity ? RESTOCK_STATUS.FULL : RESTOCK_STATUS.PARTIAL
    }
  })

  const funded = lines.filter((line) => line.quantity > 0)
  const totalCents = funded.reduce((sum, line) => sum + toCents(line.lineTotal), 0)

  return {
    lines,
    totalCost: totalCents / 100,
    remaining: Math.max(0, toCents(budget) - totalCents) / 100,
    // The order ships complete, so it arrives when the slowest funded item arrives.
    leadTimeDays: funded.reduce((max, line) => Math.max(max, line.lead_time_days), 0),
    itemCount: funded.length
  }
}

/** Sum of every candidate's needed cost: the budget that would fund all recommendations. */
export function totalNeededCost(candidates) {
  return candidates.reduce((sum, c) => sum + toCents(c.needed_cost), 0) / 100
}
