import { useCallback, useState } from 'react'
import { useToast } from '../../../shared/ui/toast/useToast'
import {
  CajaServiceError,
  registerWithdrawal,
} from '../api/cajaService'
import type {
  CashMovement,
  WithdrawalField,
  WithdrawalMetadata,
  WithdrawalRequest,
} from '../types'

export function useWithdrawal() {
  const { showToast } = useToast()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<WithdrawalField, string>>>({})

  const submit = useCallback(async (
    request: WithdrawalRequest,
    metadata: WithdrawalMetadata,
    availableCash: number,
  ): Promise<CashMovement | null> => {
    setIsSubmitting(true)
    setError('')
    setFieldErrors({})
    try {
      void availableCash
      return await registerWithdrawal(request, metadata)
    } catch (requestError) {
      const serviceError = requestError instanceof CajaServiceError
        ? requestError
        : new CajaServiceError('No fue posible registrar el retiro. Intenta de nuevo.', 500)
      setError(serviceError.message)
      setFieldErrors(serviceError.fieldErrors)
      if (serviceError.status >= 500 || serviceError.status === 0) {
        showToast(
          'No fue posible registrar el retiro. Intenta de nuevo.',
          'error',
          {
            label: 'Reintentar',
            onClick: () => { void registerWithdrawal(request, metadata) },
          },
        )
      }
      return null
    } finally {
      setIsSubmitting(false)
    }
  }, [showToast])

  const clearErrors = useCallback(() => {
    setError('')
    setFieldErrors({})
  }, [])

  return { submit, isSubmitting, error, fieldErrors, clearErrors }
}
