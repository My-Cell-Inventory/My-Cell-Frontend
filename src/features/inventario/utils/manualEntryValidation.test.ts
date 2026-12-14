import { describe, expect, it } from 'vitest'
import type { ProductCategory, ProductRecord } from '../../productos/types'
import { validateManualEntryLine } from './manualEntryValidation'

const product: ProductRecord = {
  id: 'product-1',
  name: 'Funda iPhone',
  categoryId: 'category-1',
  categoryName: 'Fundas',
  averageCost: 4500,
  margin: 100,
  salePrice: 9000,
  minimumStock: 5,
  warrantyDays: 30,
  stockTotal: 10,
  status: 'active',
  hasMovements: true,
}
const category: ProductCategory = {
  id: 'category-1',
  name: 'Fundas',
  defaultMargin: 100,
  status: 'active',
}

describe('manual inventory line validation', () => {
  it('marks a missing product name, non-integer quantity and non-positive cost', () => {
    const result = validateManualEntryLine({
      key: 0,
      productName: '',
      categoryId: '',
      quantity: '1.5',
      unitCost: '0',
    }, [product], [category])

    expect(result.errors).toEqual({
      productName: 'Escribe el nombre del producto.',
      quantity: 'La cantidad debe ser un número entero mayor a cero.',
      unitCost: 'El costo unitario debe ser mayor a cero.',
    })
    expect(result.value).toBeUndefined()
  })

  it('matches existing products by normalized name and keeps their category', () => {
    expect(validateManualEntryLine({
      key: 0,
      productName: '  funda   IPHONE ',
      categoryId: '',
      quantity: '3',
      unitCost: '4500',
    }, [product], [category])).toEqual({
      value: {
        productId: 'product-1',
        categoryId: 'category-1',
        productName: 'Funda iPhone',
        categoryName: 'Fundas',
        quantity: 3,
        unitCost: 4500,
      },
      errors: {},
    })
  })

  it('accepts a new product when its active category is selected', () => {
    expect(validateManualEntryLine({
      key: 0,
      productName: 'Funda iPhone 15 azul',
      categoryId: category.id,
      quantity: '3',
      unitCost: '4500',
    }, [product], [category])).toEqual({
      value: {
        productId: '',
        categoryId: category.id,
        productName: 'Funda iPhone 15 azul',
        categoryName: category.name,
        quantity: 3,
        unitCost: 4500,
      },
      errors: {},
    })

  })

  it('accepts a new product without a category so it can be completed later', () => {
    expect(validateManualEntryLine({
      key: 0,
      productName: 'Cargador USB-C',
      categoryId: '',
      quantity: '3',
      unitCost: '4500',
    }, [product], [category])).toEqual({
      value: {
        productId: '',
        categoryId: '',
        productName: 'Cargador USB-C',
        categoryName: '',
        quantity: 3,
        unitCost: 4500,
      },
      errors: {},
    })
  })
})
