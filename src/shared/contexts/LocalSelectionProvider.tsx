import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { listLocals, LocalesServiceError } from '../../features/locales/api/localesService'
import type { LocalRecord } from '../../features/locales/types'
import { LocalSelectionContext } from './local-selection-context'

export function LocalSelectionProvider({
  children,
  enabled,
}: {
  children: ReactNode
  enabled: boolean
}) {
  const [locals, setLocals] = useState<LocalRecord[]>([])
  const [selectedLocalId, setSelectedLocalId] = useState('all')
  const [isLoadingLocals, setIsLoadingLocals] = useState(enabled)
  const [localsError, setLocalsError] = useState('')

  const reloadLocals = useCallback(async () => {
    if (!enabled) return
    setIsLoadingLocals(true)
    setLocalsError('')
    try {
      const loadedLocals = await listLocals()
      setLocals(loadedLocals.filter((local) => local.status === 'active'))
    } catch (error) {
      setLocalsError(error instanceof LocalesServiceError
        ? error.message
        : 'No fue posible cargar los locales.')
    } finally {
      setIsLoadingLocals(false)
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    let active = true
    listLocals()
      .then((loadedLocals) => {
        if (active) setLocals(loadedLocals.filter((local) => local.status === 'active'))
      })
      .catch((error: unknown) => {
        if (active) {
          setLocalsError(error instanceof LocalesServiceError
            ? error.message
            : 'No fue posible cargar los locales.')
        }
      })
      .finally(() => {
        if (active) setIsLoadingLocals(false)
      })
    return () => {
      active = false
    }
  }, [enabled])

  const activeSelectedLocalId = locals.some((local) => local.id === selectedLocalId)
    ? selectedLocalId
    : 'all'

  return (
    <LocalSelectionContext.Provider value={{
      locals,
      selectedLocalId: activeSelectedLocalId,
      setSelectedLocalId,
      isLoadingLocals,
      localsError,
      reloadLocals,
    }}>
      {children}
    </LocalSelectionContext.Provider>
  )
}
