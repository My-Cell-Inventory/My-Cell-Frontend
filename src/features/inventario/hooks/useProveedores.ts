import { useCallback, useEffect, useState } from 'react'
import { listSuppliers } from '../api/inventarioService'
import type { SupplierRecord } from '../types'

export function useProveedores() {
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      setSuppliers(await listSuppliers())
    } catch (requestError) {
      setError(requestError instanceof Error
        ? requestError.message
        : 'No fue posible cargar los proveedores.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    listSuppliers().then((loadedSuppliers) => {
      if (active) setSuppliers(loadedSuppliers)
    }).catch((requestError: unknown) => {
      if (active) {
        setError(requestError instanceof Error
          ? requestError.message
          : 'No fue posible cargar los proveedores.')
      }
    }).finally(() => {
      if (active) setIsLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  return { suppliers, isLoading, error, reload }
}
