import { useCallback, useEffect, useState } from 'react'
import { listInventory } from '../api/inventarioService'
import type { InventoryRecord } from '../types'

export function useInventory(localId: string) {
  const [inventory, setInventory] = useState<InventoryRecord[]>([])
  const [isLoading, setIsLoading] = useState(localId !== 'all')
  const [loadedLocalId, setLoadedLocalId] = useState<string>()
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    if (localId === 'all') {
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setError('')
    try {
      setInventory(await listInventory(localId))
    } catch (requestError) {
      setError(requestError instanceof Error
        ? requestError.message
        : 'No fue posible cargar el inventario.')
    } finally {
      setIsLoading(false)
      setLoadedLocalId(localId)
    }
  }, [localId])

  useEffect(() => {
    let active = true
    if (localId === 'all') return
    listInventory(localId)
      .then((loadedInventory) => {
        if (active) {
          setInventory(loadedInventory)
          setError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error
            ? requestError.message
            : 'No fue posible cargar el inventario.')
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
          setLoadedLocalId(localId)
        }
      })
    return () => {
      active = false
    }
  }, [localId])

  return {
    inventory,
    isLoading: localId !== 'all' && (isLoading || loadedLocalId !== localId),
    error: localId === 'all' ? '' : error,
    reload,
  }
}
