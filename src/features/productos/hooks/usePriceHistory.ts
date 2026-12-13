import { useCallback, useEffect, useState } from 'react'
import { listPriceHistory } from '../api/productosService'
import type { PriceHistoryRecord } from '../types'

export function usePriceHistory(productId: string) {
  const [history, setHistory] = useState<PriceHistoryRecord[]>([])
  const [error, setError] = useState<string>()
  const [requestVersion, setRequestVersion] = useState(0)
  const [completedRequest, setCompletedRequest] = useState<{
    productId: string
    version: number
  }>()

  useEffect(() => {
    if (!productId) return
    let active = true
    void listPriceHistory(productId)
      .then((records) => {
        if (!active) return
        setHistory(records)
        setError(undefined)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error
            ? requestError.message
            : 'No fue posible cargar el historial de precios.')
        }
      })
      .finally(() => {
        if (active) setCompletedRequest({ productId, version: requestVersion })
      })
    return () => {
      active = false
    }
  }, [productId, requestVersion])

  const retry = useCallback(() => {
    setRequestVersion((version) => version + 1)
  }, [])

  const isLoading = Boolean(productId) && (
    completedRequest?.productId !== productId
    || completedRequest?.version !== requestVersion
  )

  return { history, isLoading, error, retry }
}
