import type { ProductCategory, ProductRecord } from '../../productos/types'
import type { ManualEntryLine, ManualEntryLineField } from '../types'

export interface ManualEntryLineDraft {
  key: number
  productName: string
  categoryId: string
  quantity: string
  unitCost: string
}

export function normalizeManualProductName(name: string) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase()
}

export function validateManualEntryLine(
  line: ManualEntryLineDraft,
  products: ProductRecord[],
  categories: ProductCategory[],
): {
  value?: ManualEntryLine
  errors: Partial<Record<ManualEntryLineField, string>>
} {
  const errors: Partial<Record<ManualEntryLineField, string>> = {}
  const productName = line.productName.trim().replace(/\s+/g, ' ')
  const normalizedName = normalizeManualProductName(productName)
  const product = products.find((candidate) => normalizeManualProductName(candidate.name) === normalizedName)
  const category = categories.find((candidate) => (
    candidate.id === line.categoryId && candidate.status === 'active'
  ))
  const quantity = Number(line.quantity)
  const unitCost = Number(line.unitCost)
  if (!productName) errors.productName = 'Escribe el nombre del producto.'
  if (!product && !category) errors.categoryId = 'Selecciona una categoría activa para el producto nuevo.'
  if (!line.quantity || !Number.isInteger(quantity) || quantity <= 0) {
    errors.quantity = 'La cantidad debe ser un número entero mayor a cero.'
  }
  if (!line.unitCost || !Number.isFinite(unitCost) || unitCost <= 0) {
    errors.unitCost = 'El costo unitario debe ser mayor a cero.'
  }
  if (Object.keys(errors).length) return { errors }

  return {
    value: {
      productId: product?.id ?? '',
      categoryId: product?.categoryId ?? category?.id ?? '',
      productName: product?.name ?? productName,
      categoryName: product?.categoryName ?? category?.name ?? '',
      quantity,
      unitCost,
    },
    errors: {},
  }
}
