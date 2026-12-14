export type PhysicalInventoryResultType = 'charge' | 'favor'

export type PhysicalInventoryField =
  | 'localId'
  | 'lines'
  | 'finalAmount'
  | 'resultType'
  | 'observation'

export interface PhysicalInventoryLine {
  productId: string
  productName: string
  systemStock: number
  averageCost: number
  countedQuantity: number | null
}

export interface PhysicalInventoryCountRequest {
  localId: string
  localName: string
  lines: PhysicalInventoryLine[]
  damagedUnits: number
  damagedCost: number
}

export interface PhysicalInventoryCloseRequest {
  finalAmount: number
  resultType: PhysicalInventoryResultType
  observation: string
}

export interface PhysicalInventoryRequest
  extends PhysicalInventoryCountRequest, PhysicalInventoryCloseRequest {}

export interface PhysicalInventoryComparisonLine {
  productId: string
  productName: string
  systemStock: number
  countedQuantity: number
  difference: number
}

export interface PhysicalInventoryLossLine {
  productId: string
  productName: string
  quantity: number
  unitCost: number
  lossValue: number
}

export interface PhysicalInventoryRecord {
  id: string
  localId: string
  localName: string
  date: string
  shortageProducts: number
  surplusProducts: number
  missingValue: number
  finalAmount: number
  resultType: PhysicalInventoryResultType
  damagedUnits: number
  damagedCost: number
  observation: string
  lossesByProduct?: PhysicalInventoryLossLine[]
}

export interface PhysicalInventoryManagerResult {
  date?: string
  finalAmount: number
  resultType: PhysicalInventoryResultType
  observation: string
  shortageProducts?: number
  surplusProducts?: number
}

export interface PhysicalInventoryReminder {
  localId: string
  localName: string
  nextInventoryDate: string
  daysRemaining: number
}

export interface PhysicalInventoryTotals {
  countedProducts: number
  totalProducts: number
  shortageProducts: number
  surplusProducts: number
  missingValue: number
}

export class PhysicalInventoryServiceError extends Error {
  readonly status: number
  readonly fieldErrors: Partial<Record<PhysicalInventoryField, string>>
  readonly countErrors: Record<string, string>

  constructor(
    message: string,
    status = 500,
    fieldErrors: Partial<Record<PhysicalInventoryField, string>> = {},
    countErrors: Record<string, string> = {},
  ) {
    super(message)
    this.name = 'PhysicalInventoryServiceError'
    this.status = status
    this.fieldErrors = fieldErrors
    this.countErrors = countErrors
  }
}
