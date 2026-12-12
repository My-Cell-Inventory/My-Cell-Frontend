import type { ProductRecord } from '../productos/types'

export interface SaleLineRequest {
  productId: string
  quantity: number
}

export interface SaleRequest {
  localId: string
  paymentMethodId: string
  sellerId?: string
  lines: SaleLineRequest[]
}

export interface PaymentMethodRecord {
  id: string
  name: 'Efectivo' | 'Transferencia'
}

export type SaleField = 'localId' | 'paymentMethodId' | 'sellerId' | 'lines'

export interface SaleResult {
  saleNumber: string
  total: number
}

export interface SaleCatalogProduct {
  id: string
  name: string
  salePrice: number
  warrantyDays?: number
  categoryName?: string
  stock?: number
}

export function toOwnerSaleCatalogProduct(
  product: ProductRecord,
  localId: string,
): SaleCatalogProduct | null {
  const stock = product.stockByLocal?.[localId] ?? 0
  if (product.status !== 'active' || product.salePrice === null || stock <= 0) return null

  return {
    id: product.id,
    name: product.name,
    salePrice: product.salePrice,
    warrantyDays: product.warrantyDays,
    categoryName: product.categoryName,
    stock,
  }
}
