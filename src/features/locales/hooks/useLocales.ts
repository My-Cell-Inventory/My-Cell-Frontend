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
    : error instanceof Error
      ? error.message
      : fallback
}

export function useLocales() {
  const [locals, setLocals] = useState<LocalRecord[]>([])
  const [sellers, setSellers] = useState<SellerRecord[]>([])
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [isLoadingLocals, setIsLoadingLocals] = useState(true)
  const [isLoadingSellers, setIsLoadingSellers] = useState(true)
  const [isLoadingUsers, setIsLoadingUsers] = useState(true)
  const [localsError, setLocalsError] = useState('')
  const [sellersError, setSellersError] = useState('')
  const [usersError, setUsersError] = useState('')

  const reloadLocals = useCallback(async () => {
    setIsLoadingLocals(true)
    setLocalsError('')
    try {
      setLocals(await listLocals())
    } catch (error) {
      setLocalsError(getErrorMessage(error, 'No fue posible cargar los locales. Intenta de nuevo.'))
    } finally {
      setIsLoadingLocals(false)
    }
  }, [])

  const reloadSellers = useCallback(async () => {
    setIsLoadingSellers(true)
    setSellersError('')
    try {
      setSellers(await listSellers())
    } catch (error) {
      setSellersError(getErrorMessage(error, 'No fue posible cargar los vendedores. Intenta de nuevo.'))
    } finally {
      setIsLoadingSellers(false)
    }
  }, [])

  const reloadUsers = useCallback(async () => {
    setIsLoadingUsers(true)
    setUsersError('')
    try {
      setUsers(await listManagedUsers())
    } catch (error) {
      setUsersError(getErrorMessage(error, 'No fue posible cargar los encargados. Intenta de nuevo.'))
    } finally {
      setIsLoadingUsers(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    const load = <T,>(
      request: () => Promise<T>,
      setValue: (value: T) => void,
      setError: (message: string) => void,
      setLoading: (loading: boolean) => void,
      fallback: string,
    ) => {
      void request()
        .then((value) => {
          if (active) setValue(value)
        })
        .catch((error: unknown) => {
          if (active) setError(getErrorMessage(error, fallback))
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }

    load(listLocals, setLocals, setLocalsError, setIsLoadingLocals, 'No fue posible cargar los locales. Intenta de nuevo.')
    load(listSellers, setSellers, setSellersError, setIsLoadingSellers, 'No fue posible cargar los vendedores. Intenta de nuevo.')
    load(listManagedUsers, setUsers, setUsersError, setIsLoadingUsers, 'No fue posible cargar los encargados. Intenta de nuevo.')

    return () => {
      active = false
    }
  }, [])

  const reload = useCallback(async () => {
    await Promise.all([reloadLocals(), reloadSellers(), reloadUsers()])
  }, [reloadLocals, reloadSellers, reloadUsers])

  return {
    locals,
    sellers,
    users,
    isLoadingLocals,
    isLoadingSellers,
    isLoadingUsers,
    localsError,
    sellersError,
    usersError,
    reloadLocals,
    reloadSellers,
    reloadUsers,
    reload,
  }
}
