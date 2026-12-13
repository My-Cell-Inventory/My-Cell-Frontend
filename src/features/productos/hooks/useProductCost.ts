import { useCallback, useEffect, useState } from 'react'
import { useToast } from '../../../shared/ui/toast/useToast'
import { getProductCost, ProductosServiceError } from '../api/productosService'
import type { ProductCost } from '../types'

interface ProductCostState {
  data?: ProductCost
  isLoading: boolean
  isMissing: boolean
  error?: string
}

const initialState: ProductCostState = {
  isLoading: false,
  isMissing: false,
}

export function useProductCost(productId: string | undefined, localId: string) {
  const { showToast } = useToast()
  const [requestState, setRequestState] = useState<ProductCostState & { requestKey: string }>({
    ...initialState,
    requestKey: '',
  })
  const [attempt, setAttempt] = useState(0)
  const requestKey = productId && localId && localId !== 'all'
    ? JSON.stringify([productId, localId, attempt])
    : ''

  useEffect(() => {
    if (!requestKey || !productId) return

    let active = true
    getProductCost(productId, localId)
      .then((data) => {
        if (active) setRequestState({
          requestKey,
          data,
          isLoading: false,
          isMissing: false,
        })
      })
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof ProductosServiceError && error.status === 404) {
          setRequestState({ requestKey, isLoading: false, isMissing: true })
          return
        }
        setRequestState({
          requestKey,
          isLoading: false,
          isMissing: false,
          error: 'No fue posible consultar el costo promedio.',
        })
        showToast('No fue posible consultar el costo promedio. Intenta de nuevo.', 'error')
      })

    return () => {
      active = false
    }
  }, [localId, productId, requestKey, showToast])

  const retry = useCallback(() => setAttempt((current) => current + 1), [])

  const state = requestKey && requestState.requestKey === requestKey
    ? requestState
    : requestKey
      ? { isLoading: true, isMissing: false }
      : initialState

  return { ...state, retry }
}
