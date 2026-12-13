import { useCallback, useEffect, useState } from 'react'
import { listProductKardex } from '../api/inventarioService'
import type { KardexMovement } from '../types'

export function useKardex(productId: string) {
  const [movements, setMovements] = useState<KardexMovement[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadedProductId, setLoadedProductId] = useState<string>()
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      setMovements(await listProductKardex(productId))
    } catch (requestError) {
      setError(requestError instanceof Error
        ? requestError.message
        : 'No fue posible cargar el historial de movimientos.')
    } finally {
      setIsLoading(false)
      setLoadedProductId(productId)
    }
  }, [productId])

  useEffect(() => {
    let active = true
    listProductKardex(productId)
      .then((loadedMovements) => {
        if (active) {
          setMovements(loadedMovements)
          setError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error
            ? requestError.message
            : 'No fue posible cargar el historial de movimientos.')
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
          setLoadedProductId(productId)
        }
      })
    return () => {
      active = false
    }
  }, [productId])

  return {
    movements,
    isLoading: isLoading || loadedProductId !== productId,
    error,
    reload,
  }
}
