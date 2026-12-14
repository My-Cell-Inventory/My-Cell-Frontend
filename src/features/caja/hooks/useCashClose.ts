import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useNotifications } from '../../../shared/notifications/useNotifications'
import { useToast } from '../../../shared/ui/toast/useToast'
import { createDemoSystemNotification } from '../../../shared/notifications/notificationsService'
import { recordDemoAuditEntry } from '../../users/api/usersService'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import {
  CajaServiceError,
  getCashExpectedForClose,
  listCashClosures,
  registerCashClosure,
  todayInBogota,
} from '../api/cajaService'
import type {
  CashCloseField,
  CashClosure,
} from '../types'

export function useCashClose(
  localId: string,
  localName: string,
  closedBy: string,
  demoExpectedAmount: number,
) {
  const { user } = useAuth()
  const { reload: reloadNotifications } = useNotifications()
  const { showToast } = useToast()
  const [reloadVersion, setReloadVersion] = useState(0)
  const requestKey = `${localId}:${localName}:${reloadVersion}`
  const [expectedResult, setExpectedResult] = useState<{
    key: string
    amount: number
    error: string
  }>({ key: '', amount: 0, error: '' })
  const [historyResult, setHistoryResult] = useState<{
    key: string
    localId: string
    closures: CashClosure[]
    error: string
  }>({ key: '', localId: '', closures: [], error: '' })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<CashCloseField, string>>>({})

  useEffect(() => {
    let active = true
    if (!localId || isDemoAuthEnabled) return () => { active = false }

    getCashExpectedForClose(localId)
      .then((amount) => {
        if (active) setExpectedResult({ key: requestKey, amount, error: '' })
      })
      .catch((requestError: unknown) => {
        if (active) {
          setExpectedResult({
            key: requestKey,
            amount: 0,
            error: requestError instanceof Error
              ? requestError.message
              : 'No fue posible calcular el total esperado de caja.',
          })
        }
      })
    return () => {
      active = false
    }
  }, [localId, requestKey])

  useEffect(() => {
    let active = true
    if (!localId) return () => { active = false }

    listCashClosures(localId)
      .then((closures) => {
        if (active) setHistoryResult({ key: requestKey, localId, closures, error: '' })
      })
      .catch((requestError: unknown) => {
        if (active) {
          setHistoryResult((current) => ({
            key: requestKey,
            localId,
            closures: current.localId === localId ? current.closures : [],
            error: requestError instanceof Error
              ? requestError.message
              : 'No fue posible cargar el historial de cierres.',
          }))
        }
      })
    return () => {
      active = false
    }
  }, [localId, requestKey])

  const reload = useCallback(() => {
    setReloadVersion((version) => version + 1)
  }, [])

  const submit = useCallback(async (countedAmount: number) => {
    setError('')
    setFieldErrors({})
    setIsSubmitting(true)
    try {
      const closure = await registerCashClosure(
        { localId, countedAmount },
        isDemoAuthEnabled ? demoExpectedAmount : expectedResult.amount,
        { localName, closedBy },
      )
      setHistoryResult((current) => ({
        key: requestKey,
        localId,
        closures: current.localId === localId
          ? [closure, ...current.closures.filter((item) => item.id !== closure.id)]
          : [closure],
        error: '',
      }))
      showToast('Cierre registrado', 'success')
      try {
        await recordDemoAuditEntry({
          userName: user?.name ?? closedBy,
          userRole: user?.role ?? 'DUEÑO_PRINCIPAL',
          store: localName,
          action: 'Caja',
          detail: `Cerró caja: esperado $${closure.expectedAmount}, contado $${closure.countedAmount}, diferencia $${closure.difference}`,
        })
      } catch {
        showToast('Cierre registrado, pero no se pudo actualizar la bitácora.', 'error')
      }
      try {
        if (isDemoAuthEnabled && closure.difference !== 0) {
          createDemoSystemNotification({
            type: 'caja',
            message: `Cierre de caja con diferencia de $${Math.abs(closure.difference).toLocaleString('es-CO')} en ${localName}`,
            store: localName,
            storeId: localId,
          })
        }
        await reloadNotifications()
      } catch {
        showToast('Cierre registrado, pero no se pudo actualizar las notificaciones.', 'error')
      }
      return true
    } catch (requestError) {
      const serviceError = requestError instanceof CajaServiceError
        ? requestError
        : new CajaServiceError('No fue posible registrar el cierre. Intenta de nuevo.', 500)
      if (serviceError.status === 409) {
        setError('Ya existe un cierre para hoy.')
        reload()
      } else {
        setError(serviceError.message)
      }
      setFieldErrors({
        localId: serviceError.fieldErrors.localId,
        countedAmount: serviceError.fieldErrors.countedAmount,
      })
      if (serviceError.status >= 500 || serviceError.status === 0) {
        showToast('No fue posible registrar el cierre. Intenta de nuevo.', 'error')
      }
      return false
    } finally {
      setIsSubmitting(false)
    }
  }, [
    closedBy,
    demoExpectedAmount,
    expectedResult.amount,
    localId,
    localName,
    reloadNotifications,
    reload,
    requestKey,
    showToast,
    user,
  ])

  const expectedAmount = isDemoAuthEnabled
    ? demoExpectedAmount
    : expectedResult.key === requestKey
      ? expectedResult.amount
      : 0
  const todayClosure = historyResult.key === requestKey
    ? historyResult.closures.find((closure) => closure.closureDate === todayInBogota())
    : undefined

  return {
    expectedAmount,
    isLoadingExpected: !isDemoAuthEnabled
      && Boolean(localId)
      && expectedResult.key !== requestKey,
    expectedError: expectedResult.key === requestKey ? expectedResult.error : '',
    closures: historyResult.key === requestKey ? historyResult.closures : [],
    todayClosure,
    isLoadingHistory: Boolean(localId) && historyResult.key !== requestKey,
    historyError: historyResult.key === requestKey ? historyResult.error : '',
    isSubmitting,
    error,
    fieldErrors,
    submit,
    reload,
    clearErrors: () => {
      setError('')
      setFieldErrors({})
    },
  }
}
