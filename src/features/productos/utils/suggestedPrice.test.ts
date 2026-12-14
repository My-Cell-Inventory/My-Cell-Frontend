import { describe, expect, it } from 'vitest'
import { calculateSuggestedPrice } from './suggestedPrice'

describe('calculateSuggestedPrice', () => {
  it('applies the product margin to cost without rounding to hundreds', () => {
    expect(calculateSuggestedPrice(4500, 167)).toBe(12015)
  })

  it('does not suggest a price without a valid positive cost and margin', () => {
    expect(calculateSuggestedPrice(0, 100)).toBeNull()
    expect(calculateSuggestedPrice(4500, null)).toBeNull()
    expect(calculateSuggestedPrice(4500, -1)).toBeNull()
    expect(calculateSuggestedPrice(Number.NaN, 100)).toBeNull()
  })
})
