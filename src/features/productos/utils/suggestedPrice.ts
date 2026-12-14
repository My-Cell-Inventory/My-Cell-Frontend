export function calculateSuggestedPrice(
  averageCost: number | null | undefined,
  margin: number | null,
): number | null {
  if (
    averageCost === null
    || averageCost === undefined
    || !Number.isFinite(averageCost)
    || averageCost <= 0
    || margin === null
    || !Number.isFinite(margin)
    || margin < 0
  ) return null
  return Math.round(averageCost * (1 + margin / 100))
}
