import { useCallback, useState } from 'react'
import { useToast } from '../../../shared/ui/toast/useToast'
import { registerSale, VentasServiceError } from '../api/ventasService'
import type {
  SaleDisplayMetadata,
  SaleField,
  SaleRequest,
  SaleResult,
} from '../types'

export function useNewSale() {
  const { showToast } = useToast()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<SaleField, string>>>({})

  const submit = useCallback(async (
    request: SaleRequest,
    metadata?: SaleDisplayMetadata,
  ): Promise<SaleResult | null> => {
    setIsSubmitting(true)
    setError('')
    setFieldErrors({})
    try {
      return await registerSale(request, metadata)
    } catch (requestError) {
      const serviceError = requestError instanceof VentasServiceError
        ? requestError
        : new VentasServiceError('No fue posible registrar la venta. Intenta de nuevo.', 500)
      if (serviceError.status >= 500 || serviceError.status === 0) {
        showToast(
          'No fue posible registrar la venta. Intenta de nuevo.',
          'error',
          {
            label: 'Reintentar',
            onClick: () => { void registerSale(request, metadata) },
          },
        )
      } else {
        setError(serviceError.message)
        setFieldErrors(serviceError.fieldErrors)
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
