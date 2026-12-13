import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CajaServiceError, listCashClosures } from '../../caja/api/cajaService'
import { getManagerPhysicalInventoryResult } from '../../inventario-fisico/api/inventariosFisicosService'
import {
  PhysicalInventoryServiceError,
  type PhysicalInventoryManagerResult,
} from '../../inventario-fisico/types'
import { findDemoAccountByDocument } from '../../identity/demo/demoCredentials'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { useCashDashboard } from '../../caja/hooks/useCashDashboard'
import { useDailySales } from '../../ventas/hooks/useDailySales'
import { useAuth } from '../../../shared/hooks/useAuth'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { getQuickActions } from '../../../shared/layout/navigationConfig'
import { routes } from '../../../shared/constants/routes'
import type { CashClosure } from '../../caja/types'

interface ManagerDashboardDetails {
  localId: string
  result: PhysicalInventoryManagerResult | null
  closures: CashClosure[]
  resultError: string
  closureError: string
  isLoading: boolean
}

const emptyDetails: ManagerDashboardDetails = {
  localId: '',
  result: null,
  closures: [],
  resultError: '',
  closureError: '',
  isLoading: true,
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

function todayInBogota() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: Intl.DateTimeFormatPartTypes) => (
    parts.find((value) => value.type === type)?.value ?? ''
  )
  return `${part('year')}-${part('month')}-${part('day')}`
}

function formatLongDate(value: Date) {
  const formatted = new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'full',
  }).format(value)
  return formatted.charAt(0).toLocaleUpperCase('es-CO') + formatted.slice(1)
}

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00-05:00`)
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible'
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'short',
  }).format(date)
}

function formatTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function addDaysToDate(value: string, days: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function formatRelativeDays(value: string, today: string) {
  const nextTimestamp = Date.parse(`${value}T00:00:00Z`)
  const todayTimestamp = Date.parse(`${today}T00:00:00Z`)
  if (!Number.isFinite(nextTimestamp) || !Number.isFinite(todayTimestamp)) return ''
  const days = Math.round((nextTimestamp - todayTimestamp) / 86_400_000)
  if (days < 0) {
    const overdue = Math.abs(days)
    return `Vencido hace ${overdue} ${overdue === 1 ? 'día' : 'días'}`
  }
  if (days === 0) return 'Toca hoy'
  return `En ${days} ${days === 1 ? 'día' : 'días'}`
}

function getResultError(error: unknown) {
  if (error instanceof PhysicalInventoryServiceError && error.status === 403) {
    return 'No tienes permiso para consultar el resultado del inventario.'
  }
  return error instanceof Error
    ? error.message
    : 'No fue posible cargar el resultado del inventario.'
}

function getClosureError(error: unknown) {
  return error instanceof CajaServiceError || error instanceof Error
    ? error.message
    : 'No fue posible consultar el estado del cierre de caja.'
}

export function ManagerDashboardScreen() {
  const { user } = useAuth()
  const demoAccount = user && isDemoAuthEnabled
    ? findDemoAccountByDocument(user.documentNumber)
    : undefined
  const localId = user?.assignedStoreId ?? demoAccount?.assignedStoreId ?? ''
  const localName = user?.assignedStore ?? demoAccount?.assignedStore ?? 'Local asignado'
  const salesLocals = useMemo(
    () => localId ? [{ id: localId, name: localName }] : [],
    [localId, localName],
  )
  const {
    sales,
    isLoading: isLoadingSales,
    error: salesError,
    reload: reloadSales,
  } = useDailySales(salesLocals)
  const {
    dashboard: cashDashboard,
    isLoading: isLoadingCash,
    error: cashError,
    reload: reloadCash,
  } = useCashDashboard(localId, localName)
  const [details, setDetails] = useState<ManagerDashboardDetails>(emptyDetails)
  const [detailsVersion, setDetailsVersion] = useState(0)
  const today = todayInBogota()
  const quickActions = user ? getQuickActions(user) : []

  useEffect(() => {
    let active = true
    if (!localId) return () => { active = false }

    void Promise.allSettled([
      getManagerPhysicalInventoryResult(localId),
      listCashClosures(localId),
    ]).then(([resultResponse, closuresResponse]) => {
      if (!active) return
      setDetails({
        localId,
        result: resultResponse.status === 'fulfilled' ? resultResponse.value : null,
        closures: closuresResponse.status === 'fulfilled' ? closuresResponse.value : [],
        resultError: resultResponse.status === 'rejected' ? getResultError(resultResponse.reason) : '',
        closureError: closuresResponse.status === 'rejected' ? getClosureError(closuresResponse.reason) : '',
        isLoading: false,
      })
    })

    return () => { active = false }
  }, [detailsVersion, localId])

  const retryDetails = useCallback(() => {
    setDetailsVersion((version) => version + 1)
  }, [])

  if (!user || user.role !== 'ENCARGADO') return null

  const currentDetails = localId
    ? details.localId === localId
      ? details
      : emptyDetails
    : {
        ...emptyDetails,
        isLoading: false,
        resultError: 'No tienes un local asignado para consultar el inventario.',
        closureError: 'No tienes un local asignado para consultar la caja.',
      }
  const salesTotal = sales.reduce((total, sale) => total + sale.total, 0)
  const isCashClosed = currentDetails.closures.some((closure) => closure.closureDate === today)
  const nextInventoryDate = currentDetails.result?.date
    ? addDaysToDate(currentDetails.result.date.slice(0, 10), 180)
    : ''
  const nextInventoryLabel = nextInventoryDate
    ? formatRelativeDays(nextInventoryDate, today)
    : 'Fecha próxima no disponible'

  return (
    <section className="owner-dashboard manager-dashboard" aria-labelledby="manager-dashboard-title">
      <header className="owner-dashboard-welcome">
        <div>
          <span className="owner-dashboard-eyebrow">RESUMEN DE TU LOCAL</span>
          <h1 id="manager-dashboard-title">Hola, {user.name.split(' ')[0]}</h1>
          <p>{localName} · {formatLongDate(new Date())}</p>
        </div>
      </header>

      <div className="owner-dashboard-stat-grid">
        <article className="owner-dashboard-stat tone-blue">
          <div>
            <span className="owner-dashboard-stat-label">Ventas de hoy</span>
            <strong className="owner-dashboard-stat-value">
              {!localId || isLoadingSales ? 'Cargando…' : salesError ? '—' : formatCurrency(salesTotal)}
            </strong>
            <small>
              {isLoadingSales
                ? 'Consultando ventas del día…'
                : salesError
                  ? 'No fue posible consultar las ventas'
                  : `${sales.length} ${sales.length === 1 ? 'venta' : 'ventas'} registradas`}
            </small>
          </div>
          <span className="owner-dashboard-stat-icon" aria-hidden="true">▤</span>
        </article>
        <article className="owner-dashboard-stat tone-purple">
          <div>
            <span className="owner-dashboard-stat-label">Efectivo esperado</span>
            <strong className="owner-dashboard-stat-value">
              {isLoadingCash ? 'Cargando…' : cashError ? '—' : formatCurrency(cashDashboard.expectedCash)}
            </strong>
            <small>
              {cashError ? 'No fue posible consultar la caja' : `Retiros y gastos: ${formatCurrency(cashDashboard.expenses)}`}
            </small>
          </div>
          <span className="owner-dashboard-stat-icon" aria-hidden="true">▣</span>
        </article>
        <article className="owner-dashboard-stat tone-blue">
          <div>
            <span className="owner-dashboard-stat-label">Transferencias</span>
            <strong className="owner-dashboard-stat-value">
              {isLoadingCash ? 'Cargando…' : cashError ? '—' : formatCurrency(cashDashboard.transfers)}
            </strong>
            <small>No entran a caja física</small>
          </div>
          <span className="owner-dashboard-stat-icon" aria-hidden="true">▤</span>
        </article>
        <article className="owner-dashboard-stat tone-amber">
          <div>
            <span className="owner-dashboard-stat-label">Cierre de caja</span>
            <strong className="owner-dashboard-stat-value">
              {currentDetails.isLoading ? 'Cargando…' : currentDetails.closureError ? '—' : isCashClosed ? 'Cerrada' : 'Abierta'}
            </strong>
            <small>
              {currentDetails.closureError
                ? 'No fue posible consultar el cierre'
                : isCashClosed ? 'Cierre registrado hoy' : 'Pendiente al final del día'}
            </small>
          </div>
          <span className="owner-dashboard-stat-icon" aria-hidden="true">▣</span>
        </article>
      </div>

      {cashError && (
        <div className="manager-dashboard-inline-error" role="alert">
          {cashError}
          <button type="button" onClick={reloadCash}>Reintentar</button>
        </div>
      )}
      {currentDetails.closureError && (
        <div className="manager-dashboard-inline-error" role="alert">
          {currentDetails.closureError}
          <button type="button" onClick={retryDetails}>Reintentar</button>
        </div>
      )}

      <section className="manager-dashboard-actions" aria-labelledby="manager-quick-actions-title">
        <h2 id="manager-quick-actions-title">Accesos rápidos</h2>
        <div className="quick-action-grid manager-dashboard-action-grid">
          {quickActions.map((action) => {
            if (!action.managerPath) return null
            return (
              <Link
                className={`quick-action-card tone-${action.tone}`}
                key={action.key}
                to={action.managerPath}
              >
                <span className="quick-action-icon" aria-hidden="true">{action.icon}</span>
                <span>{action.label}</span>
              </Link>
            )
          })}
        </div>
      </section>

      <div className="owner-dashboard-columns">
        <section className="owner-dashboard-panel manager-dashboard-sales" aria-labelledby="manager-sales-title">
          <header className="owner-dashboard-panel-header">
            <div>
              <h2 id="manager-sales-title">Ventas del día</h2>
              <p>Solo se muestran las ventas de tu local</p>
            </div>
            <Link to={routes.manager.modules.sales}>Ver todas <span aria-hidden="true">→</span></Link>
          </header>
          {isLoadingSales ? (
            <div className="owner-dashboard-skeleton owner-dashboard-table-skeleton" role="status" aria-label="Cargando ventas">
              <span /><span /><span /><span />
            </div>
          ) : salesError ? (
            <div className="owner-dashboard-state" role="alert">
              <EmptyState message={salesError} />
              <button className="button-secondary" type="button" onClick={reloadSales}>Reintentar</button>
            </div>
          ) : sales.length === 0 ? (
            <div className="owner-dashboard-state">
              <EmptyState message="No hay ventas registradas hoy." />
            </div>
          ) : (
            <div className="owner-dashboard-table-scroll">
              <table className="owner-dashboard-stock-table manager-dashboard-sales-table">
                <thead>
                  <tr>
                    <th scope="col">N.º</th>
                    <th scope="col">Hora</th>
                    <th scope="col">Productos</th>
                    <th scope="col">Pago</th>
                    <th scope="col">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.slice(0, 8).map((sale) => (
                    <tr key={`${sale.localId}-${sale.id}`}>
                      <td data-label="N.º"><strong>#{sale.saleNumber}</strong></td>
                      <td data-label="Hora">{formatTime(sale.soldAt)}</td>
                      <td className="manager-dashboard-sale-lines" data-label="Productos">
                        {sale.lines.map((line, index) => (
                          <span key={`${line.productId ?? line.productName}-${index}`}>
                            {line.quantity} × {line.productName}
                          </span>
                        ))}
                      </td>
                      <td data-label="Pago">
                        <span className={`manager-dashboard-payment${sale.paymentMethodName.toLocaleLowerCase().includes('transfer') ? ' is-transfer' : ''}`}>
                          {sale.paymentMethodName}
                        </span>
                      </td>
                      <td data-label="Total"><strong>{formatCurrency(sale.total)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="owner-dashboard-panel manager-dashboard-inventory" aria-labelledby="manager-inventory-title">
          <header className="owner-dashboard-panel-header">
            <div>
              <h2 id="manager-inventory-title">Último inventario físico</h2>
              <p>Resultado registrado por el Dueño</p>
            </div>
          </header>
          {currentDetails.isLoading ? (
            <div className="owner-dashboard-skeleton owner-dashboard-inventory-skeleton" role="status" aria-label="Cargando resultado del inventario">
              <span /><span /><span />
            </div>
          ) : currentDetails.resultError ? (
            <div className="owner-dashboard-state" role="alert">
              <EmptyState message={currentDetails.resultError} />
              <button className="button-secondary" type="button" onClick={retryDetails}>Reintentar</button>
            </div>
          ) : currentDetails.result ? (
            <div className="manager-dashboard-inventory-content">
              <div className="manager-dashboard-inventory-date">
                <span>Fecha</span>
                <strong>{currentDetails.result.date ? formatDate(currentDetails.result.date) : 'Fecha no disponible'}</strong>
              </div>
              {(currentDetails.result.shortageProducts !== undefined || currentDetails.result.surplusProducts !== undefined) && (
                <div className="manager-dashboard-inventory-differences">
                  {currentDetails.result.shortageProducts !== undefined && (
                    <span>
                      {currentDetails.result.shortageProducts}{' '}
                      {currentDetails.result.shortageProducts === 1 ? 'faltante' : 'faltantes'}
                    </span>
                  )}
                  {currentDetails.result.surplusProducts !== undefined && (
                    <span>
                      {currentDetails.result.surplusProducts}{' '}
                      {currentDetails.result.surplusProducts === 1 ? 'sobrante' : 'sobrantes'}
                    </span>
                  )}
                </div>
              )}
              <div className="manager-dashboard-inventory-amount">
                <span>Monto</span>
                <strong className={currentDetails.result.resultType === 'charge' ? 'is-charge' : 'is-favor'}>
                  {formatCurrency(currentDetails.result.finalAmount)}
                </strong>
                <span className={`manager-dashboard-result-badge ${currentDetails.result.resultType === 'charge' ? 'is-charge' : 'is-favor'}`}>
                  {currentDetails.result.resultType === 'charge' ? 'A cargo del Encargado' : 'A favor del Encargado'}
                </span>
              </div>
              <p className="manager-dashboard-inventory-observation">
                {currentDetails.result.observation || 'Sin observación registrada.'}
              </p>
            </div>
          ) : (
            <div className="owner-dashboard-state">
              <EmptyState message="Sin inventario cerrado" />
            </div>
          )}
          {!currentDetails.isLoading && (
            <footer className="manager-dashboard-next-inventory">
              <span aria-hidden="true">▣</span>
              {nextInventoryDate
                ? `Próximo inventario: ${formatDate(nextInventoryDate)} · ${nextInventoryLabel}`
                : 'Próximo inventario: se calculará al registrar el conteo'}
            </footer>
          )}
        </section>
      </div>
    </section>
  )
}
