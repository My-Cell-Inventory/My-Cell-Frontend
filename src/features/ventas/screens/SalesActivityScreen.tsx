import { useMemo, useState, type FormEvent } from 'react'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useToast } from '../../../shared/ui/toast/useToast'
import { useLocalSelection } from '../../../shared/hooks/useLocalSelection'
import { findDemoAccountByDocument } from '../../identity/demo/demoCredentials'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { useDailySales, type SalesLocalOption } from '../hooks/useDailySales'
import { useSaleLookup } from '../hooks/useSaleLookup'
import { useAnularVenta } from '../hooks/useAnularVenta'
import { useSalesHistory } from '../hooks/useSalesHistory'
import type { SaleRecord, SaleRecordLine } from '../types'
import { AnularVentaModal } from '../components/AnularVentaModal'
import { recordDemoAuditEntry } from '../../users/api/usersService'

type SalesActivityMode = 'history' | 'daily' | 'search'
const noSalesLocals: SalesLocalOption[] = []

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

function daysBefore(value: string, days: number) {
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day - days))
  return date.toISOString().slice(0, 10)
}

function dateOnlyInBogota(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => (
    parts.find((valuePart) => valuePart.type === type)?.value ?? ''
  )
  return `${part('year')}-${part('month')}-${part('day')}`
}

function dateAfterDays(value: string, days: number) {
  const datePart = dateOnlyInBogota(value)
  if (!datePart) return ''
  const [year, month, day] = datePart.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

function formatDate(value: string) {
  if (!value) return '—'
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00-05:00`)
    : new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'short',
  }).format(date)
}

function formatTime(value: string) {
  if (!value || !value.includes('T')) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function saleStatus(value: string) {
  const normalized = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return normalized.includes('anul') || normalized.includes('cancel')
    ? { label: 'Anulada', className: 'is-cancelled' }
    : { label: 'Activa', className: 'is-active' }
}

function SaleProducts({ lines }: { lines: SaleRecordLine[] }) {
  if (!lines.length) return <span>—</span>
  return (
    <ul className="sales-record-products">
      {lines.map((line, index) => (
        <li key={`${line.productName}-${index}`}>
          {line.quantity} × {line.productName}
        </li>
      ))}
    </ul>
  )
}

function SalesTable({
  sales,
  isOwner,
  showDate,
  showLocal,
  onCancelSale,
}: {
  sales: SaleRecord[]
  isOwner: boolean
  showDate: boolean
  showLocal: boolean
  onCancelSale?: (sale: SaleRecord) => void
}) {
  return (
    <>
      <div className="sales-record-table-wrap">
        <table className="sales-record-table">
          <thead>
            <tr>
              <th>N.º</th>
              {showDate && <th>Fecha</th>}
              <th>Hora</th>
              {showLocal && <th>Local</th>}
              <th>Productos</th>
              <th>Vendedor</th>
              <th>Pago</th>
              <th>Total</th>
              {isOwner && <th>Ganancia</th>}
              <th>Estado</th>
              {isOwner && <th>Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {sales.map((sale) => {
              const status = saleStatus(sale.status)
              return (
                <tr key={`${sale.localId}-${sale.id}`}>
                  <td><strong className="sales-record-number">#{sale.saleNumber}</strong></td>
                  {showDate && <td>{formatDate(sale.soldAt)}</td>}
                  <td>{formatTime(sale.soldAt)}</td>
                  {showLocal && <td>{sale.localName || '—'}</td>}
                  <td><SaleProducts lines={sale.lines} /></td>
                  <td>{sale.sellerName || '—'}</td>
                  <td><span className="sales-payment-badge">{sale.paymentMethodName}</span></td>
                  <td><strong>{formatCurrency(sale.total)}</strong></td>
                  {isOwner && (
                    <td className="sales-record-profit">
                      {sale.profit === undefined ? '—' : formatCurrency(sale.profit)}
                    </td>
                  )}
                  <td>
                    <span className={`sales-status-badge ${status.className}`}>{status.label}</span>
                    {status.className === 'is-cancelled' && sale.cancellationReason && (
                      <small className="sales-cancellation-reason">
                        Motivo: {sale.cancellationReason}
                      </small>
                    )}
                  </td>
                  {isOwner && (
                    <td>
                      {status.className === 'is-active' && onCancelSale && (
                        <button
                          className="sales-cancel-action"
                          type="button"
                          onClick={() => onCancelSale(sale)}
                        >
                          Anular
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="sales-record-cards">
        {sales.map((sale) => {
          const status = saleStatus(sale.status)
          return (
            <article className="sales-record-card" key={`${sale.localId}-${sale.id}`}>
              <header>
                <strong className="sales-record-number">#{sale.saleNumber}</strong>
                <span className={`sales-status-badge ${status.className}`}>{status.label}</span>
              </header>
              {status.className === 'is-cancelled' && sale.cancellationReason && (
                <p className="sales-cancellation-reason">
                  Motivo: {sale.cancellationReason}
                </p>
              )}
              <div className="sales-record-card-meta">
                {showDate && <span>{formatDate(sale.soldAt)}</span>}
                <span>{formatTime(sale.soldAt)}</span>
                {showLocal && sale.localName && <span>{sale.localName}</span>}
              </div>
              <div className="sales-record-card-products"><SaleProducts lines={sale.lines} /></div>
              <div className="sales-record-card-details">
                <span><small>Vendedor</small>{sale.sellerName || '—'}</span>
                <span><small>Pago</small>{sale.paymentMethodName}</span>
              </div>
              <footer>
                {isOwner && sale.profit !== undefined && (
                  <span><small>Ganancia</small>{formatCurrency(sale.profit)}</span>
                )}
                <strong>{formatCurrency(sale.total)}</strong>
                {isOwner && status.className === 'is-active' && onCancelSale && (
                  <button
                    className="sales-cancel-action"
                    type="button"
                    onClick={() => onCancelSale(sale)}
                  >
                    Anular
                  </button>
                )}
              </footer>
            </article>
          )
        })}
      </div>
    </>
  )
}

function SalesSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="sales-activity-skeleton" role="status" aria-label="Cargando ventas">
      {Array.from({ length: count }, (_, index) => <span key={index} />)}
    </div>
  )
}

function SalesList({
  sales,
  isOwner,
  showDate,
  showLocal,
  emptyMessage,
  onCancelSale,
}: {
  sales: SaleRecord[]
  isOwner: boolean
  showDate?: boolean
  showLocal?: boolean
  emptyMessage: string
  onCancelSale?: (sale: SaleRecord) => void
}) {
  if (!sales.length) {
    return <div className="sales-activity-empty"><EmptyState message={emptyMessage} /></div>
  }
  return (
    <SalesTable
      sales={sales}
      isOwner={isOwner}
      showDate={showDate ?? isOwner}
      showLocal={showLocal ?? isOwner}
      onCancelSale={onCancelSale}
    />
  )
}

function SaleLookupResult({ sale }: { sale: SaleRecord }) {
  const isCancelled = saleStatus(sale.status).className === 'is-cancelled'
  return (
    <section className="sale-lookup-result" aria-label={`Venta ${sale.saleNumber}`}>
      <header>
        <strong>Venta #{sale.saleNumber}</strong>
        <span>Fecha de venta: <b>{formatDate(sale.soldAt)}</b></span>
      </header>
      {sale.lines.length ? (
        <ul className="sale-lookup-lines">
          {sale.lines.map((line, index) => {
            const hasWarranty = line.warrantyDays !== undefined
              ? line.warrantyDays > 0
              : Boolean(line.warrantyExpiresAt) || line.warrantyCurrent !== undefined
            const expiration = line.warrantyExpiresAt
              ?? (hasWarranty && line.warrantyDays !== undefined
                ? dateAfterDays(dateOnlyInBogota(sale.soldAt), line.warrantyDays)
                : '')
            const isValid = hasWarranty && !isCancelled
              ? line.warrantyCurrent ?? (expiration ? expiration >= todayInBogota() : undefined)
              : hasWarranty
                ? false
                : undefined
            const warrantyText = !hasWarranty
              ? 'Sin garantía'
              : line.warrantyDays === undefined
                ? 'Garantía sin plazo informado'
                : `Garantía de ${line.warrantyDays} días`
            return (
              <li key={`${line.productName}-${index}`}>
                <div>
                  <strong>{line.productName}</strong>
                  <small>
                    {warrantyText}
                    {hasWarranty && expiration ? ` · vence ${formatDate(expiration)}` : ''}
                  </small>
                </div>
                {!hasWarranty ? (
                  <span className="sales-warranty-badge is-unknown">Sin garantía</span>
                ) : isCancelled ? (
                  <span className="sales-warranty-badge is-expired">Venta anulada · no vigente</span>
                ) : isValid !== undefined ? (
                  <span className={`sales-warranty-badge ${isValid ? 'is-valid' : 'is-expired'}`}>
                    {isValid ? 'Garantía vigente' : 'Garantía vencida'}
                    {line.warrantyDays !== undefined ? ` · ${line.warrantyDays} días` : ''}
                  </span>
                ) : (
                  <span className="sales-warranty-badge is-unknown">Sin fecha de vencimiento</span>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="sales-activity-empty">
          <EmptyState message="La venta no tiene productos detallados para mostrar." />
        </div>
      )}
    </section>
  )
}

export function SalesActivityScreen({ mode }: { mode: SalesActivityMode }) {
  const { user } = useAuth()
  const { showToast } = useToast()
  const localSelection = useLocalSelection()
  const demoAccount = user && isDemoAuthEnabled
    ? findDemoAccountByDocument(user.documentNumber)
    : undefined
  const isOwner = user?.role !== 'ENCARGADO'
  const effectiveMode = !isOwner && mode === 'history' ? 'daily' : mode
  const assignedLocalId = user?.assignedStoreId ?? demoAccount?.assignedStoreId ?? ''
  const assignedLocalName = user?.assignedStore ?? demoAccount?.assignedStore ?? 'Local asignado'
  const selectedLocal = localSelection.locals.find(
    (local) => local.id === localSelection.selectedLocalId,
  )
  const targetLocals = useMemo<SalesLocalOption[]>(() => {
    if (!isOwner) {
      return assignedLocalId ? [{ id: assignedLocalId, name: assignedLocalName }] : []
    }
    if (localSelection.selectedLocalId === 'all') {
      return localSelection.locals.map(({ id, name }) => ({ id, name }))
    }
    return selectedLocal ? [{ id: selectedLocal.id, name: selectedLocal.name }] : []
  }, [
    assignedLocalId,
    assignedLocalName,
    isOwner,
    localSelection.locals,
    localSelection.selectedLocalId,
    selectedLocal,
  ])
  const dailyLocals = effectiveMode === 'daily' ? targetLocals : noSalesLocals
  const [today] = useState(todayInBogota)
  const [fromDate, setFromDate] = useState(() => daysBefore(todayInBogota(), 7))
  const [toDate, setToDate] = useState(today)
  const [appliedRange, setAppliedRange] = useState({
    from: daysBefore(today, 7),
    to: today,
  })
  const [dateError, setDateError] = useState('')
  const historyLocals = effectiveMode === 'history' ? targetLocals : noSalesLocals
  const daily = useDailySales(dailyLocals)
  const history = useSalesHistory(historyLocals, appliedRange.from, appliedRange.to)
  const cancellation = useAnularVenta()
  const lookup = useSaleLookup()
  const [saleToCancel, setSaleToCancel] = useState<SaleRecord | null>(null)
  const [saleNumberInput, setSaleNumberInput] = useState('')

  if (!user) return null

  const handleHistorySubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!fromDate || !toDate || fromDate > toDate) {
      setDateError('Selecciona un rango de fechas válido.')
      return
    }
    setDateError('')
    setAppliedRange({ from: fromDate, to: toDate })
  }

  const handleSaleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const saleNumber = saleNumberInput.replace(/\D/g, '')
    if (!saleNumber || !assignedLocalId) return
    void lookup.search({
      saleNumber,
      localId: assignedLocalId,
      localName: assignedLocalName,
    })
  }

  const handleExampleSearch = (saleNumber: string) => {
    setSaleNumberInput(saleNumber)
    if (!assignedLocalId) return
    void lookup.search({
      saleNumber,
      localId: assignedLocalId,
      localName: assignedLocalName,
    })
  }

  const handleCancelSale = async (sale: SaleRecord, reason: string) => {
    if (await cancellation.submit(sale.id, reason)) {
      try {
        await recordDemoAuditEntry({
          userName: user?.name ?? 'Usuario',
          userRole: user?.role ?? 'DUEÑO_PRINCIPAL',
          store: sale.localName,
          action: 'Venta',
          detail: `Anuló la venta #${sale.saleNumber}. Motivo: ${reason}`,
        })
      } catch {
        showToast('Venta anulada, pero no se pudo actualizar la bitácora.', 'error')
      }
      setSaleToCancel(null)
      history.reload()
    }
  }

  const openCancelSale = (sale: SaleRecord) => {
    cancellation.clearErrors()
    setSaleToCancel(sale)
  }

  if (isOwner && localSelection.isLoadingLocals && !targetLocals.length) {
    return <div className="sales-activity-content"><SalesSkeleton /></div>
  }

  if (isOwner && localSelection.localsError) {
    return (
      <div className="sales-activity-content">
        <div className="sales-activity-error" role="alert">
          <EmptyState message={localSelection.localsError} />
          <button className="button-secondary" type="button" onClick={() => void localSelection.reloadLocals()}>
            Reintentar
          </button>
        </div>
      </div>
    )
  }

  if (!isOwner && !assignedLocalId) {
    return (
      <div className="sales-activity-content">
        <div className="sales-activity-empty">
          <EmptyState message="No tienes un local asignado para consultar ventas." />
        </div>
      </div>
    )
  }

  if (effectiveMode === 'history') {
    const activeSales = history.sales.filter((sale) => saleStatus(sale.status).className === 'is-active')
    const total = activeSales.reduce((sum, sale) => sum + sale.total, 0)
    const profits = isOwner ? activeSales.filter((sale) => sale.profit !== undefined) : []
    const totalProfit = profits.reduce((sum, sale) => sum + (sale.profit ?? 0), 0)
    const localLabel = !isOwner
      ? assignedLocalName
      : localSelection.selectedLocalId === 'all'
        ? 'Todos los locales'
        : selectedLocal?.name ?? 'Local seleccionado'

    return (
      <>
      <section className="sales-activity-content" aria-labelledby="sales-activity-title">
        <header className="sales-activity-heading">
          <div>
            <h1 id="sales-activity-title">Ventas</h1>
            <p>
              Consulta las ventas de {localLabel.toLocaleLowerCase()} por fecha.
              {!isOwner && ' Solo puedes consultar tu local asignado.'}
            </p>
          </div>
        </header>
        <section className="sales-activity-panel">
          <form className="sales-history-filters" onSubmit={handleHistorySubmit}>
            <label>
              <span>Desde</span>
              <input
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </label>
            <label>
              <span>Hasta</span>
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                max={today}
                onChange={(event) => setToDate(event.target.value)}
              />
            </label>
            <button className="button-primary" type="submit">Consultar</button>
            <div className="sales-history-totals" aria-live="polite">
              <span>Ventas<strong>{activeSales.length}</strong></span>
              <span>Total<strong>{formatCurrency(total)}</strong></span>
              {profits.length > 0 && (
                <span>Ganancia<strong>{formatCurrency(totalProfit)}</strong></span>
              )}
            </div>
          </form>
          {dateError && <p className="form-error sales-date-error" role="alert">{dateError}</p>}
          {history.isLoading ? (
            <SalesSkeleton />
          ) : history.error && history.errorStatus === 400 ? (
            <p className="form-error sales-date-error" role="alert">{history.error}</p>
          ) : history.error ? (
            <div className="sales-activity-error" role="alert">
              <EmptyState message={history.error} />
              <button className="button-secondary" type="button" onClick={history.reload}>
                Reintentar
              </button>
            </div>
          ) : (
            <SalesList
              sales={history.sales}
              isOwner={isOwner}
              showDate
              showLocal
              emptyMessage="No hay ventas registradas en este rango de fechas."
              onCancelSale={isOwner ? openCancelSale : undefined}
            />
          )}
        </section>
      </section>
      {isOwner && saleToCancel && (
        <AnularVentaModal
          sale={saleToCancel}
          isSubmitting={cancellation.isSubmitting}
          error={cancellation.error}
          fieldErrors={cancellation.fieldErrors}
          onClose={() => {
            setSaleToCancel(null)
            cancellation.clearErrors()
          }}
          onConfirm={(sale, reason) => { void handleCancelSale(sale, reason) }}
          onClearErrors={cancellation.clearErrors}
        />
      )}
      </>
    )
  }

  if (effectiveMode === 'daily') {
    const localLabel = !isOwner
      ? assignedLocalName
      : localSelection.selectedLocalId === 'all'
        ? 'Todos los locales'
        : selectedLocal?.name ?? 'Local seleccionado'
    return (
      <section className="sales-activity-content" aria-labelledby="sales-activity-title">
        <header className="sales-activity-heading">
          <div>
            <h1 id="sales-activity-title">Ventas</h1>
            <p>
              Consulta las ventas de hoy de {localLabel.toLocaleLowerCase()}.
              {!isOwner && ' Solo ves las ventas de tu local asignado.'}
            </p>
          </div>
        </header>
        <section className="sales-activity-panel sales-daily-panel">
          <header className="sales-daily-title">
            <h2>Ventas de hoy · {localLabel}</h2>
            {!daily.isLoading && !daily.error && (
              <strong>{formatCurrency(daily.sales.reduce((sum, sale) => sum + sale.total, 0))}</strong>
            )}
          </header>
          {daily.isLoading ? (
            <SalesSkeleton />
          ) : daily.error ? (
            <div className="sales-activity-error" role="alert">
              <EmptyState message={daily.error} />
              <button className="button-secondary" type="button" onClick={daily.reload}>
                Reintentar
              </button>
            </div>
          ) : (
            <>
              <SalesList
                sales={daily.sales}
                isOwner={isOwner}
                showDate={isOwner}
                showLocal={isOwner}
                emptyMessage="Sin ventas registradas hoy."
              />
              <div className="sales-cash-summary" aria-label="Resumen de caja">
                <div><span>Ingresos</span><strong>{formatCurrency(daily.cashSummary.income)}</strong></div>
                <div><span>Egresos</span><strong>{formatCurrency(daily.cashSummary.expenses)}</strong></div>
                <div><span>Saldo</span><strong>{formatCurrency(daily.cashSummary.balance)}</strong></div>
              </div>
            </>
          )}
          {!daily.isLoading && !daily.error && daily.sales.length > 0 && (
            <p className="sales-daily-note">
              Las ventas no se pueden editar ni borrar. Si hay un error, el Dueño debe anularla con un motivo.
            </p>
          )}
        </section>
      </section>
    )
  }

  return (
    <section className="sales-activity-content" aria-labelledby="sales-activity-title">
      <header className="sales-activity-heading">
        <div>
          <h1 id="sales-activity-title">Ventas</h1>
          <p>Busca una venta de {assignedLocalName} y consulta sus garantías.</p>
        </div>
      </header>
      <section className="sales-activity-panel sale-lookup-panel">
        <h2>Buscar una venta por número</h2>
        <p>Verás solo el producto, la fecha y si la garantía sigue vigente.</p>
        <form className="sale-lookup-form" onSubmit={handleSaleSearch}>
          <label className="sale-lookup-input">
            <span aria-hidden="true">#</span>
            <span className="sr-only">Número de venta</span>
            <input
              inputMode="numeric"
              value={saleNumberInput}
              onChange={(event) => setSaleNumberInput(event.target.value)}
              placeholder="Número de venta"
              aria-label="Número de venta"
            />
          </label>
          <button
            className="button-primary"
            type="submit"
            disabled={!saleNumberInput.replace(/\D/g, '') || lookup.isLoading}
          >
            {lookup.isLoading ? 'Buscando…' : '⌕ Buscar'}
          </button>
        </form>
        <div className="sale-lookup-examples">
          <span>Prueba:</span>
          {['1012', '987', '1048'].map((number) => (
            <button
              key={number}
              type="button"
              onClick={() => handleExampleSearch(number)}
              disabled={lookup.isLoading}
            >
              #{number}
            </button>
          ))}
        </div>
        {lookup.isLoading && <SalesSkeleton count={2} />}
        {lookup.error && (
          <div className="sales-activity-error" role="alert">
            <EmptyState message={lookup.error} />
            {!lookup.isNotFound && (
              <button className="button-secondary" type="button" onClick={lookup.reload}>
                Reintentar
              </button>
            )}
          </div>
        )}
        {lookup.sale && <SaleLookupResult sale={lookup.sale} />}
      </section>
    </section>
  )
}
