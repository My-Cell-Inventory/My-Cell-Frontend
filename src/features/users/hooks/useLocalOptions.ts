import { useCallback, useEffect, useState } from 'react'
import {
  listLocals,
  LocalesServiceError,
} from '../../locales/api/localesService'
import type { LocalRecord } from '../../locales/types'

export function useLocalOptions() {
  const [locals, setLocals] = useState<LocalRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      setLocals(await listLocals())
    } catch (requestError) {
      setError(requestError instanceof LocalesServiceError
        ? requestError.message
        : 'No fue posible cargar los locales.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    listLocals()
      .then((loadedLocals) => {
        if (active) setLocals(loadedLocals)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof LocalesServiceError
            ? requestError.message
            : 'No fue posible cargar los locales.')
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  return { locals, isLoading, error, reload }
}
