import { useCallback, useEffect, useMemo, useState } from 'react'
import { getProfitLossReport } from '../api/reportesService'
import type { ProfitLossReportResult } from '../types'
import { ReportesServiceError } from '../types'

export function useProfitLossReport(
  localIds: string[],
  localNames: Record<string, string>,
  from: string,
  to: string,
  productId?: string,
) {
  const localKey = useMemo(() => localIds.join('|'), [localIds])
  const [reloadVersion, setReloadVersion] = useState(0)
  const requestKey = `${localKey}:${from}:${to}:${productId ?? ''}:${reloadVersion}`
  const [result, setResult] = useState<{
    key: string
    report: ProfitLossReportResult | null
    error: string
  }>({ key: '', report: null, error: '' })

  useEffect(() => {
    let active = true
    if (!localIds.length) return () => { active = false }
    getProfitLossReport(localIds, localNames, from, to, productId)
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
            : 'No fue posible cargar las ganancias y pérdidas.',
        })
      })
    return () => { active = false }
  }, [from, localIds, localNames, productId, requestKey, to])

  const reload = useCallback(() => setReloadVersion((version) => version + 1), [])
  const isCurrent = result.key === requestKey
  return {
    report: isCurrent ? result.report : null,
    isLoading: !isCurrent,
    error: isCurrent ? result.error : '',
    reload,
  }
}
