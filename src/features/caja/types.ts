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
