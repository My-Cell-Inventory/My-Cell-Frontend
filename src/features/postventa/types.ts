export type AfterSalesOperationType = 'Cambio' | 'Garantía'

export interface AfterSalesRecord {
  id: string
  type: AfterSalesOperationType
  saleNumber: string
  lineIndex: number
  localId: string
  localName: string
  recordedAt: string
  returnedProductName: string
  deliveredProductName: string
  returnedCondition?: 'good' | 'defective'
  defectDescription?: string
  detail: string
  priceDifference: number
  registeredBy: string
}

export interface AfterSalesOperationRequest {
  type: AfterSalesOperationType
  sale: {
    saleNumber: string
    localId: string
    localName: string
    soldAt: string
    lines: Array<{
      productId?: string
      productName: string
      quantity: number
      unitPrice?: number
      claimedQuantity?: number
      warrantyDays?: number
      warrantyExpiresAt?: string
      warrantyCurrent?: boolean
    }>
  }
  lineIndex: number
  actorName: string
  newProductId?: string
  newProductName?: string
  returnedCondition?: 'good' | 'defective'
  defectDescription?: string
  deliverReplacement?: boolean
}

export class AfterSalesServiceError extends Error {
  readonly status: number
  readonly fieldErrors: Partial<Record<
    'newProductId' | 'returnedCondition' | 'defectDescription',
    string
  >>

  constructor(
    message: string,
    status = 400,
    fieldErrors: Partial<Record<
      'newProductId' | 'returnedCondition' | 'defectDescription',
      string
    >> = {},
  ) {
    super(message)
    this.name = 'AfterSalesServiceError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}
