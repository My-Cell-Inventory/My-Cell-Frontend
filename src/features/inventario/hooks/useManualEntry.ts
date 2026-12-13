import { useCallback, useEffect, useRef, useState } from 'react'
import { listManualLoads, registerManualEntry } from '../api/inventarioService'
import type { ManualEntryRequest, ManualLoadRecord } from '../types'

export function useManualEntry() {
  const [loads, setLoads] = useState<ManualLoadRecord[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isLoadingLoads, setIsLoadingLoads] = useState(true)
  const [loadsError, setLoadsError] = useState('')
  const requestInProgress = useRef(false)

  const reloadLoads = useCallback(async () => {
    setIsLoadingLoads(true)
    setLoadsError('')
    try {
      setLoads(await listManualLoads())
    } catch (requestError) {
      setLoadsError(requestError instanceof Error
        ? requestError.message
        : 'No fue posible cargar el historial de cargas.')
    } finally {
      setIsLoadingLoads(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    listManualLoads().then((loadedLoads) => {
      if (active) setLoads(loadedLoads)
    }).catch((requestError: unknown) => {
      if (active) {
        setLoadsError(requestError instanceof Error
          ? requestError.message
          : 'No fue posible cargar el historial de cargas.')
      }
    }).finally(() => {
      if (active) setIsLoadingLoads(false)
    })
    return () => {
      active = false
    }
  }, [])

  const register = useCallback(async (request: ManualEntryRequest) => {
    if (requestInProgress.current) {
      throw new Error('La carga ya se está registrando.')
    }
    requestInProgress.current = true
    setIsSubmitting(true)
    try {
      const created = await registerManualEntry(request)
      setLoads((current) => [created, ...current])
      return created
    } finally {
      requestInProgress.current = false
      setIsSubmitting(false)
    }
  }, [])

  const updateLoad = useCallback((load: ManualLoadRecord) => {
    setLoads((current) => current.map((item) => item.id === load.id ? load : item))
  }, [])

  return { loads, register, updateLoad, isSubmitting, isLoadingLoads, loadsError, reloadLoads }
}
