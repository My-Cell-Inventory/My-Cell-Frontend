import { useCallback, useEffect, useMemo, useState } from 'react'
import { getLowStockReport } from '../api/reportesService'
import type { LowStockReportProduct } from '../types'
import { ReportesServiceError } from '../types'

export function useLowStockReport(
  localIds: string[],
  localNames: Record<string, string>,
  productId?: string,
) {
  const localKey = useMemo(() => JSON.stringify([localIds, localNames]), [localIds, localNames])
  const [reloadVersion, setReloadVersion] = useState(0)
  const requestKey = `${localKey}:${productId ?? ''}:${reloadVersion}`
  const [result, setResult] = useState<{
    key: string
    products: LowStockReportProduct[]
    error: string
  }>({ key: '', products: [], error: '' })

  useEffect(() => {
    let active = true
    if (!localIds.length) return () => { active = false }

    getLowStockReport(localIds, localNames, productId)
      .then((products) => {
        if (active) setResult({ key: requestKey, products, error: '' })
      })
      .catch((error: unknown) => {
        if (!active) return
        setResult({
          key: requestKey,
          products: [],
          error: error instanceof ReportesServiceError
            ? error.message
            : 'No fue posible cargar el reporte de stock bajo.',
        })
      })
    return () => { active = false }
  }, [localIds, localNames, productId, requestKey])

  const reload = useCallback(() => setReloadVersion((version) => version + 1), [])
  const isCurrent = result.key === requestKey
  return {
    products: isCurrent ? result.products : [],
    isLoading: localIds.length > 0 && !isCurrent,
    error: localIds.length > 0 && isCurrent ? result.error : '',
    reload,
  }
}
