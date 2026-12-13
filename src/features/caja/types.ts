export type CashMovementDirection = 'income' | 'expense'

export interface CashMovement {
  id: string
  recordedAt: string
  time?: string
  direction: CashMovementDirection
  concept: string
  paymentMethodName: string
  amount: number
}

export interface CashDashboard {
  cashSales: number
  transfers: number
  expenses: number
  expectedCash: number
  movements: CashMovement[]
}

export interface WithdrawalRequest {
  localId: string
  amount: number
  paymentMethodId: string
  description: string
}

export interface WithdrawalMetadata {
  paymentMethodName: string
  concept: string
}

export type WithdrawalField = 'localId' | 'amount' | 'paymentMethodId' | 'description'

export interface CashClosure {
  id: string
  localId: string
  localName: string
  closureDate: string
  closedAt: string
  expectedAmount: number
  countedAmount: number
  difference: number
  closedBy: string
}

export interface CashCloseRequest {
  localId: string
  countedAmount: number
}

export interface CashCloseMetadata {
  localName: string
  closedBy: string
}

export type CashCloseField = 'localId' | 'countedAmount'
