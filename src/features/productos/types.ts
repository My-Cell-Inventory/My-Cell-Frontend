export type ProductStatus = 'active' | 'inactive'

export interface DemoStockMovement {
  id: string
  localId: string
  type: string
  quantity: number
  recordedAt: string
  origin: string
}

export interface DemoStockMovementMetadata {
  type: string
  origin: string
  recordedAt?: string
}

export interface ProductCategory {
  id: string
  name: string
  defaultMargin: number
  status: ProductStatus
}

export interface ProductRecord {
  id: string
  name: string
  categoryId: string
  categoryName: string
  averageCost: number
  averageCostByLocal?: Record<string, number>
  margin: number | null
  salePrice: number | null
  minimumStock: number
  warrantyDays: number
  stockTotal: number
  stockByLocal?: Record<string, number>
  demoStockMovements?: DemoStockMovement[]
  status: ProductStatus
  hasMovements: boolean
}

export interface CatalogProduct {
  id: string
  name: string
  salePrice: number
  warrantyDays?: number
}

export interface ProductFormValues {
  name: string
  categoryId: string
  margin: number | null
  salePrice: number | null
  minimumStock: number
  warrantyDays: number
}

export interface ProductCost {
  averageCost: number
  margin: number | null
  suggestedPrice: number | null
}

export interface PriceHistoryRecord {
  id: string
  productId?: string
  date: string
  userName: string
  productName: string
  field: 'Precio' | 'Margen'
  before: string | number | null
  after: string | number | null
}
