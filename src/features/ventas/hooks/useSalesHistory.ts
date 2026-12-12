import { useCallback, useEffect, useState } from 'react'
import { listSalesByDateRange, VentasServiceError } from '../api/ventasService'
import type { SaleRecord } from '../types'
import type { SalesLocalOption } from './useDailySales'

export function useSalesHistory(
  locals: SalesLocalOption[],
  from: string,
  to: string,
) {
  const [reloadVersion, setReloadVersion] = useState(0)
  const requestKey = `${locals.map(({ id, name }) => `${id}:${name}`).join('|')}:${from}:${to}:${reloadVersion}`
  const [result, setResult] = useState<{
    key: string
    sales: SaleRecord[]
    error: string
    errorStatus: number | null
  }>({ key: '', sales: [], error: '', errorStatus: null })

  useEffect(() => {
    let active = true
    if (!locals.length || !from || !to || from > to) {
      return () => { active = false }
    }

    Promise.all(locals.map((local) => (
      listSalesByDateRange(local.id, from, to, local.name)
    )))
      .then((results) => {
        if (active) {
          setResult({
            key: requestKey,
            sales: results.flat().sort((left, right) => (
              right.soldAt.localeCompare(left.soldAt)
            )),
            error: '',
            errorStatus: null,
          })
        }
      })
      .catch((requestError: unknown) => {
        if (!active) return
        setResult({
          key: requestKey,
          sales: [],
          error: requestError instanceof VentasServiceError
            ? requestError.message
            : 'No fue posible consultar el historial de ventas.',
          errorStatus: requestError instanceof VentasServiceError
            ? requestError.status
            : 500,
        })
      })

    return () => {
      active = false
    }
  }, [locals, from, to, requestKey])

  const reload = useCallback(() => {
    setReloadVersion((version) => version + 1)
  }, [])

  const isCurrentResult = result.key === requestKey
  const hasQuery = Boolean(locals.length && from && to && from <= to)
  return {
    sales: isCurrentResult ? result.sales : [],
    isLoading: hasQuery && !isCurrentResult,
    error: isCurrentResult ? result.error : '',
    errorStatus: isCurrentResult ? result.errorStatus : null,
    reload,
  }
}
