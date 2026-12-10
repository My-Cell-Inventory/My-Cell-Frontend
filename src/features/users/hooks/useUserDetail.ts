import { useCallback, useEffect, useState } from 'react'
import { getManagedUserDetail, UsersServiceError } from '../api/usersService'
import type { ManagedUser } from '../types'

export function useUserDetail(userId: string) {
  const [user, setUser] = useState<ManagedUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const retry = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      setUser(await getManagedUserDetail(userId))
    } catch (loadError) {
      setError(
        loadError instanceof UsersServiceError && loadError.status === 404
          ? 'No se encontró el usuario.'
          : 'No fue posible cargar los datos del usuario.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [userId])

  useEffect(() => {
    let active = true
    getManagedUserDetail(userId)
      .then((loadedUser) => {
        if (active) setUser(loadedUser)
      })
      .catch((loadError: unknown) => {
        if (!active) return
        setError(
          loadError instanceof UsersServiceError && loadError.status === 404
            ? 'No se encontró el usuario.'
            : 'No fue posible cargar los datos del usuario.',
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [userId])

  return { user, isLoading, error, retry }
}
