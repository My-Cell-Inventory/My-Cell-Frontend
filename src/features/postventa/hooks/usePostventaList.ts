import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AfterSalesServiceError,
  listAfterSalesRecords,
} from '../api/postventaService'
import type { AfterSalesRecord } from '../types'

export function usePostventaList(
  localIds: string[],
  from: string,
  to: string,
) {
  const localKey = useMemo(() => localIds.join('|'), [localIds])
  const [reloadVersion, setReloadVersion] = useState(0)
  const requestKey = `${localKey}:${from}:${to}:${reloadVersion}`
  const [result, setResult] = useState<{
    key: string
    records: AfterSalesRecord[]
    error: string
  }>({ key: '', records: [], error: '' })

  useEffect(() => {
    let active = true
    if (!localIds.length) return () => { active = false }
    listAfterSalesRecords(localIds, from, to)
      .then((records) => {
        if (active) setResult({ key: requestKey, records, error: '' })
      })
      .catch((error: unknown) => {
        if (!active) return
        setResult({
          key: requestKey,
          records: [],
          error: error instanceof AfterSalesServiceError
            ? error.message
            : 'No fue posible cargar el listado de cambios y garantías.',
        })
      })
    return () => { active = false }
  }, [from, localIds, requestKey, to])

  const reload = useCallback(() => {
    setReloadVersion((version) => version + 1)
  }, [])
  const isCurrent = result.key === requestKey
  return {
    records: isCurrent ? result.records : [],
    isLoading: !isCurrent,
    error: isCurrent ? result.error : '',
    reload,
  }
}
