import { useCallback, useState } from 'react'
import { useToast } from '../../../shared/ui/toast/useToast'
import { cancelSale, VentasServiceError } from '../api/ventasService'
import type { SaleField } from '../types'

export function useAnularVenta() {
  const { showToast } = useToast()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<SaleField, string>>>({})

  const submit = useCallback(async (saleId: string, reason: string) => {
    setIsSubmitting(true)
    setError('')
    setFieldErrors({})
    try {
      await cancelSale(saleId, reason)
      showToast('Venta anulada', 'success')
      return true
    } catch (requestError) {
      const serviceError = requestError instanceof VentasServiceError
        ? requestError
        : new VentasServiceError('No fue posible anular la venta. Intenta de nuevo.', 500)
      setError(serviceError.message)
      setFieldErrors(serviceError.fieldErrors)
      if (serviceError.status >= 500 || serviceError.status === 0) {
        showToast('No fue posible anular la venta. Intenta de nuevo.', 'error')
      }
      return false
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
