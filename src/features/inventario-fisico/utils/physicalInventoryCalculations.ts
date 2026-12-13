import type { PhysicalInventoryLine, PhysicalInventoryTotals } from '../types'

export function getPhysicalCountDifference(line: PhysicalInventoryLine) {
  return line.countedQuantity === null
    ? null
    : line.countedQuantity - line.systemStock
}

export function summarizePhysicalCount(
  lines: PhysicalInventoryLine[],
): PhysicalInventoryTotals {
  return lines.reduce<PhysicalInventoryTotals>((totals, line) => {
    const difference = getPhysicalCountDifference(line)
    if (difference === null) return totals

    totals.countedProducts += 1
    if (difference < 0) {
      totals.shortageProducts += 1
      totals.missingValue += Math.abs(difference) * line.averageCost
    } else if (difference > 0) {
      totals.surplusProducts += 1
    }
    return totals
  }, {
    countedProducts: 0,
    totalProducts: lines.length,
    shortageProducts: 0,
    surplusProducts: 0,
    missingValue: 0,
  })
}
