import { useCallback, useEffect, useState } from 'react'
import { listManagedUsers } from '../../users/api/usersService'
import type { ManagedUser } from '../../users/types'
import {
  listLocals,
  listSellers,
  LocalesServiceError,
} from '../api/localesService'
import type { LocalRecord, SellerRecord } from '../types'

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof LocalesServiceError
    ? error.message
    : fallback
}

export function useLocales() {
  const [locals, setLocals] = useState<LocalRecord[]>([])
  const [sellers, setSellers] = useState<SellerRecord[]>([])
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchResources = useCallback(() => Promise.all([
    listLocals(),
    listSellers(),
    listManagedUsers(),
  ]), [])

  useEffect(() => {
    let active = true
    fetchResources()
      .then(([loadedLocals, loadedSellers, loadedUsers]) => {
        if (!active) return
        setLocals(loadedLocals)
        setSellers(loadedSellers)
        setUsers(loadedUsers)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getErrorMessage(
            requestError,
            'No fue posible cargar locales y vendedores. Intenta de nuevo.',
          ))
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [fetchResources])

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const [loadedLocals, loadedSellers, loadedUsers] = await fetchResources()
      setLocals(loadedLocals)
      setSellers(loadedSellers)
      setUsers(loadedUsers)
    } catch (requestError) {
      setError(getErrorMessage(
        requestError,
        'No fue posible cargar locales y vendedores. Intenta de nuevo.',
      ))
    } finally {
      setIsLoading(false)
    }
  }, [fetchResources])

  return { locals, sellers, users, isLoading, error, reload }
}
