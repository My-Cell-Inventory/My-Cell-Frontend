import { useCallback, useEffect, useMemo, useState } from 'react'
import { listDamagedRecords } from '../api/danadosService'
import { DanadosServiceError } from '../types'
import type { DamagedRecord } from '../types'

export function useDamagedList(localId: string, from: string, to: string) {
  const [reloadVersion, setReloadVersion] = useState(0)
  const requestKey = `${localId}:${from}:${to}:${reloadVersion}`
  const [result, setResult] = useState<{
    key: string
    records: DamagedRecord[]
    error: string
  }>({ key: '', records: [], error: '' })

  useEffect(() => {
    let active = true
    if (!localId) return () => { active = false }
    listDamagedRecords(localId, from, to)
      .then((records) => {
        if (active) setResult({ key: requestKey, records, error: '' })
      })
      .catch((error: unknown) => {
        if (!active) return
        setResult({
          key: requestKey,
          records: [],
          error: error instanceof DanadosServiceError
            ? error.message
            : 'No fue posible cargar el listado de productos dañados.',
        })
      })
    return () => { active = false }
  }, [from, localId, requestKey, to])

  const reload = useCallback(() => setReloadVersion((version) => version + 1), [])
  const isCurrent = useMemo(() => result.key === requestKey, [requestKey, result.key])
  return {
    records: isCurrent ? result.records : [],
    isLoading: !isCurrent,
    error: isCurrent ? result.error : '',
    reload,
  }
}
