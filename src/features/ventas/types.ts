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

export interface SaleDisplayMetadata {
  localName: string
  paymentMethodName: string
  sellerName: string | null
  lines: SaleRecordLine[]
}

export interface PaymentMethodRecord {
  id: string
  name: 'Efectivo' | 'Transferencia'
}

export type SaleField = 'localId' | 'paymentMethodId' | 'sellerId' | 'lines' | 'cancellationReason'

export interface SaleResult {
  saleNumber: string
  total: number
}

export interface SaleRecordLine {
  productId?: string
  productName: string
  quantity: number
  unitPrice?: number
  unitCostAtSale?: number
  claimedQuantity?: number
  warrantyDays?: number
  warrantyExpiresAt?: string
  warrantyCurrent?: boolean
}

export interface SaleRecord {
  id: string
  saleNumber: string
  soldAt: string
  localId: string
  localName: string
  lines: SaleRecordLine[]
  sellerName: string | null
  paymentMethodName: string
  total: number
  profit?: number
  status: string
  cancellationReason?: string
}

export interface CashSummary {
  income: number
  expenses: number
  balance: number
}

export interface DailySalesResult {
  sales: SaleRecord[]
  cashSummary: CashSummary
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
