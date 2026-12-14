export type DamagedField =
  | 'localId'
  | 'productId'
  | 'sellerId'
  | 'quantity'
  | 'date'
  | 'observation'

export interface DamagedRecord {
  id: string
  localId: string
  productId: string
  productName: string
  sellerId: string
  sellerName: string
  quantity: number
  date: string
  observation: string
  unitCost?: number
  lossValue?: number
}

export interface DamagedRequest {
  localId: string
  productId: string
  sellerId: string
  quantity: number
  date: string
  observation: string
  unitCost?: number
  localName: string
  productName: string
  sellerName: string
}

export class DanadosServiceError extends Error {
  readonly status: number
  readonly fieldErrors: Partial<Record<DamagedField, string>>

  constructor(
    message: string,
    status = 500,
    fieldErrors: Partial<Record<DamagedField, string>> = {},
  ) {
    super(message)
    this.name = 'DanadosServiceError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}
