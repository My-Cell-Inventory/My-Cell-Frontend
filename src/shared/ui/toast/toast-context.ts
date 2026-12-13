import { createContext } from 'react'

export type ToastVariant = 'success' | 'error'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant, action?: ToastAction) => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)
