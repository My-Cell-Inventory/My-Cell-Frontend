export function calculateSuggestedPrice(
  averageCost: number | null | undefined,
  margin: number | null,
): number | null {
  if (!averageCost || averageCost <= 0 || margin === null || margin < 0) return null
  return Math.round(averageCost * (1 + margin / 100) / 100) * 100
}
