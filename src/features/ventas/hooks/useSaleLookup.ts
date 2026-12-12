import { useCallback, useState } from 'react'
import { findSaleByNumber, VentasServiceError } from '../api/ventasService'
import type { SaleRecord } from '../types'

interface SaleLookupRequest {
  saleNumber: string
  localId: string
  localName: string
}

export function useSaleLookup() {
  const [sale, setSale] = useState<SaleRecord | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [isNotFound, setIsNotFound] = useState(false)
  const [lastRequest, setLastRequest] = useState<SaleLookupRequest | null>(null)

  const search = useCallback(async (request: SaleLookupRequest) => {
    setLastRequest(request)
    setSale(null)
    setError('')
    setIsNotFound(false)
    setIsLoading(true)
    try {
      const result = await findSaleByNumber(
        request.saleNumber,
        request.localId,
        request.localName,
      )
      setSale(result)
    } catch (requestError) {
      const serviceError = requestError instanceof VentasServiceError
        ? requestError
        : new VentasServiceError('No fue posible buscar la venta. Intenta de nuevo.', 500)
      setError(serviceError.message)
      setIsNotFound(serviceError.status === 404)
    } finally {
      setIsLoading(false)
    }
  }, [])

  const reload = useCallback(() => {
    if (lastRequest) void search(lastRequest)
  }, [lastRequest, search])

  return { sale, isLoading, error, isNotFound, search, reload }
}
