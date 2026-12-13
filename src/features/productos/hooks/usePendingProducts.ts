import { useCallback, useEffect, useState } from 'react'
import { listPendingProducts } from '../api/productosService'
import type { ProductRecord } from '../types'

export function usePendingProducts(localId: string) {
  const [products, setProducts] = useState<ProductRecord[]>([])
  const [error, setError] = useState<string>()
  const [requestVersion, setRequestVersion] = useState(0)
  const [completedRequest, setCompletedRequest] = useState<{
    localId: string
    version: number
  }>()

  useEffect(() => {
    let active = true
    void listPendingProducts(localId)
      .then((records) => {
        if (!active) return
        setProducts(records)
        setError(undefined)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error
            ? requestError.message
            : 'No fue posible cargar los productos pendientes.')
        }
      })
      .finally(() => {
        if (active) setCompletedRequest({ localId, version: requestVersion })
      })
    return () => {
      active = false
    }
  }, [localId, requestVersion])

  const reload = useCallback(() => {
    setRequestVersion((version) => version + 1)
  }, [])

  const isLoading = completedRequest?.localId !== localId
    || completedRequest?.version !== requestVersion

  return { products, isLoading, error, reload }
}
