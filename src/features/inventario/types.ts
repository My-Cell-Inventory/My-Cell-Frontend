export interface SupplierRecord {
  id: string
  name: string
}

export interface ManualEntryLine {
  productId: string
  categoryId: string
  quantity: number
  unitCost: number
  productName: string
  categoryName: string
}

export interface ManualEntryRequest {
  supplierId: string
  supplierName: string
  documentNumber: string
  documentDate: string
  localId: string
  localName: string
  lines: ManualEntryLine[]
}

export interface ManualLoadRecord extends ManualEntryRequest {
  id: string
  totalCost: number
  createdAt: string
  status?: 'active' | 'cancelled'
  cancellationReason?: string
  cancelledAt?: string
}

export interface InitialInventoryLine {
  productId: string
  productName: string
  categoryName: string
  quantity: number
  unitCost: number
}

export interface InitialInventoryRequest {
  localId: string
  localName: string
  lines: InitialInventoryLine[]
}

export interface InitialInventoryRecord extends InitialInventoryRequest {
  id: string
  totalCost: number
  createdAt: string
}

export interface InventoryRecord {
  productId: string
  name: string
  stock: number
  averageCost: number
  totalValue: number
}

export interface KardexMovement {
  type: string
  quantity: number
  recordedAt: string
  origin: string
}

export type ManualEntryField = 'supplierId' | 'documentNumber' | 'documentDate' | 'localId'
export type ManualEntryLineField = 'productName' | 'categoryId' | 'quantity' | 'unitCost'

export interface ManualEntryErrors {
  fields: Partial<Record<ManualEntryField, string>>
  lines: Record<number, Partial<Record<ManualEntryLineField, string>>>
}

