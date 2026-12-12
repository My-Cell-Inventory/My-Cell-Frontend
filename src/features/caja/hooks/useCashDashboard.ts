import { useCallback, useEffect, useState } from 'react'
import { listCashDashboard, summarizeCashDashboard } from '../api/cajaService'
import type { CashDashboard, CashMovement } from '../types'

const emptyDashboard: CashDashboard = {
  cashSales: 0,
  transfers: 0,
  expenses: 0,
  expectedCash: 0,
  movements: [],
}

export function useCashDashboard(localId: string, localName: string) {
  const [reloadVersion, setReloadVersion] = useState(0)
  const requestKey = `${localId}:${reloadVersion}`
  const [result, setResult] = useState<{
    key: string
    localId: string
    dashboard: CashDashboard
    error: string
  }>({
    key: '',
    localId: '',
    dashboard: emptyDashboard,
    error: '',
  })

  useEffect(() => {
    let active = true
    if (!localId) return () => { active = false }

    listCashDashboard(localId, localName)
      .then((dashboard) => {
        if (active) setResult({ key: requestKey, localId, dashboard, error: '' })
      })
      .catch((error: unknown) => {
        if (active) {
          setResult((current) => ({
            key: requestKey,
            localId,
            dashboard: current.localId === localId ? current.dashboard : emptyDashboard,
            error: error instanceof Error ? error.message : 'No fue posible cargar la caja.',
          }))
        }
      })

    return () => {
      active = false
    }
  }, [localId, localName, requestKey])

  const reload = useCallback(() => {
    setReloadVersion((version) => version + 1)
  }, [])

  const addMovement = useCallback((movement: CashMovement) => {
    setResult((current) => {
      if (current.localId !== localId) return current
      return {
        ...current,
        dashboard: summarizeCashDashboard([...current.dashboard.movements, movement]),
      }
    })
  }, [localId])

  const isCurrentLocal = result.localId === localId
  return {
    dashboard: isCurrentLocal ? result.dashboard : emptyDashboard,
    isLoading: Boolean(localId) && result.key !== requestKey,
    error: result.key === requestKey ? result.error : '',
    reload,
    addMovement,
  }
}
