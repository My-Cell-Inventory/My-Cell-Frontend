export interface StockReportProduct {
  productId: string
  productName: string
  stock: number
  averageCost: number
  totalValue: number
  localId: string
  localName: string
}

export interface StockReportResult {
  products: StockReportProduct[]
  totalValue: number
}

export interface LowStockReportProduct {
  productId: string
  productName: string
  stock: number
  minimumStock: number
  localId: string
  localName: string
}

export interface ProfitLossProduct {
  productId: string
  productName: string
  unitsSold: number
  sales: number
  profit: number
  loss: number
  realMargin: number
}

export interface ProfitLossReportResult {
  products: ProfitLossProduct[]
  totalSales: number
  totalProfit: number
  totalLoss: number
  realMargin: number
}

export interface ReportLocalSummary {
  localId: string
  localName: string
  salesCount: number
  salesTotal: number
  profit: number
  cost: number
  realMargin: number
  losses: number
  lossCount: number
}

export interface ReportProductSummary {
  productId: string
  productName: string
  units: number
  sales: number
  profit: number
  averageCost: number
}

export interface ReportSellerDamage {
  sellerId: string
  sellerName: string
  units: number
  lossAtCost: number
}

export interface DamagedBySellerResult {
  sellers: ReportSellerDamage[]
  totalUnits: number
  totalCost: number
}

export interface ReportPostSale {
  id: string
  date: string
  type: 'Cambio' | 'Garantía'
  saleNumber: string
  localName: string
  productName: string
  detail: string
  priceDifference: number
}

export interface ReportsResult {
  salesCount: number
  salesTotal: number
  profit: number
  cost: number
  realMargin: number
  losses: number
  locals: ReportLocalSummary[]
  products: ReportProductSummary[]
  productsWithoutMovement: string[]
  damagedBySeller: ReportSellerDamage[]
  postSales: ReportPostSale[]
  stock: StockReportProduct[]
  stockTotalValue: number
}

export class ReportesServiceError extends Error {
  readonly status: number

  constructor(message: string, status = 500) {
    super(message)
    this.name = 'ReportesServiceError'
    this.status = status
  }
}
