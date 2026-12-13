import { useCallback, useEffect, useMemo, useState } from 'react'
import { getDamagedBySellerReport } from '../api/reportesService'
import type { DamagedBySellerResult } from '../types'
import { ReportesServiceError } from '../types'

export function useDamagedBySeller(localIds: string[], from: string, to: string) {
  const localKey = useMemo(() => localIds.join('|'), [localIds])
  const [reloadVersion, setReloadVersion] = useState(0)
  const requestKey = `${localKey}:${from}:${to}:${reloadVersion}`
  const [result, setResult] = useState<{
    key: string
    report: DamagedBySellerResult | null
    error: string
  }>({ key: '', report: null, error: '' })

  useEffect(() => {
    let active = true
    getDamagedBySellerReport(localIds, from, to)
      .then((report) => {
        if (active) setResult({ key: requestKey, report, error: '' })
      })
      .catch((error: unknown) => {
        if (!active) return
        setResult({
          key: requestKey,
          report: null,
          error: error instanceof ReportesServiceError
            ? error.message
            : 'No fue posible cargar el reporte de dañados por vendedor.',
        })
      })
    return () => { active = false }
  }, [from, localIds, requestKey, to])

  const reload = useCallback(() => setReloadVersion((version) => version + 1), [])
  const isCurrent = result.key === requestKey
  return {
    report: isCurrent ? result.report : null,
    isLoading: !isCurrent,
    error: isCurrent ? result.error : '',
    reload,
  }
}
