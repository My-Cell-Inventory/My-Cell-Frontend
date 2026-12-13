import { describe, expect, it } from 'vitest'
import type { PhysicalInventoryLine } from '../types'
import { getPhysicalCountDifference, summarizePhysicalCount } from './physicalInventoryCalculations'

describe('physical inventory calculations', () => {
  const lines: PhysicalInventoryLine[] = [
    {
      productId: 'balanced',
      productName: 'Funda iPhone',
      systemStock: 24,
      averageCost: 4500,
      countedQuantity: 24,
    },
    {
      productId: 'shortage',
      productName: 'Vidrio iPhone',
      systemStock: 40,
      averageCost: 2500,
      countedQuantity: 35,
    },
    {
      productId: 'surplus',
      productName: 'Vidrio Samsung',
      systemStock: 9,
      averageCost: 2200,
      countedQuantity: 11,
    },
    {
      productId: 'pending',
      productName: 'Cargador',
      systemStock: 12,
      averageCost: 18000,
      countedQuantity: null,
    },
  ]

  it('distinguishes balanced, shortage, surplus and pending counts', () => {
    expect(lines.map(getPhysicalCountDifference)).toEqual([0, -5, 2, null])
  })

  it('summarizes only counted products and values shortages at average cost', () => {
    expect(summarizePhysicalCount(lines)).toEqual({
      countedProducts: 3,
      totalProducts: 4,
      shortageProducts: 1,
      surplusProducts: 1,
      missingValue: 12500,
    })
  })
})
