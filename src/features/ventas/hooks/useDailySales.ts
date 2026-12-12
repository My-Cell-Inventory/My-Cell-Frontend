import { useCallback, useEffect, useState } from 'react'
import { listDailySales, VentasServiceError } from '../api/ventasService'
import type { CashSummary, SaleRecord } from '../types'

export interface SalesLocalOption {
  id: string
  name: string
}

const emptySummary: CashSummary = { income: 0, expenses: 0, balance: 0 }

export function useDailySales(locals: SalesLocalOption[]) {
  const [reloadVersion, setReloadVersion] = useState(0)
  const requestKey = `${locals.map(({ id, name }) => `${id}:${name}`).join('|')}:${reloadVersion}`
  const [result, setResult] = useState<{
    key: string
    sales: SaleRecord[]
    cashSummary: CashSummary
    error: string
  }>({
    key: '',
    sales: [],
    cashSummary: emptySummary,
    error: '',
  })

  useEffect(() => {
    let active = true
    if (!locals.length) return () => { active = false }
    Promise.all(locals.map((local) => listDailySales(local.id, local.name)))
      .then((results) => {
        if (!active) return
        setResult({
          key: requestKey,
          sales: results.flatMap((entry) => entry.sales)
            .sort((left, right) => right.soldAt.localeCompare(left.soldAt)),
          cashSummary: results.reduce((summary, entry) => ({
            income: summary.income + entry.cashSummary.income,
            expenses: summary.expenses + entry.cashSummary.expenses,
            balance: summary.balance + entry.cashSummary.balance,
          }), emptySummary),
          error: '',
        })
      })
      .catch((requestError: unknown) => {
        if (!active) return
        setResult({
          key: requestKey,
          sales: [],
          cashSummary: emptySummary,
          error: requestError instanceof VentasServiceError
            ? requestError.message
            : 'No fue posible cargar las ventas del día.',
        })
      })

    return () => {
      active = false
    }
  }, [locals, requestKey])

  const reload = useCallback(() => {
    setReloadVersion((version) => version + 1)
  }, [])

  const isCurrentResult = result.key === requestKey
  return {
    sales: isCurrentResult ? result.sales : [],
    cashSummary: isCurrentResult ? result.cashSummary : emptySummary,
    isLoading: Boolean(locals.length) && !isCurrentResult,
    error: isCurrentResult ? result.error : '',
    reload,
  }
}
