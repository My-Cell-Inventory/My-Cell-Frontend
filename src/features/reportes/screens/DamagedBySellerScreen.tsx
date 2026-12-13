import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useLocalSelection } from '../../../shared/hooks/useLocalSelection'
import { routes } from '../../../shared/constants/routes'
import { useDamagedBySeller } from '../hooks/useDamagedBySeller'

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

function dateDaysBefore(value: string, days: number) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10)
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

export function DamagedBySellerScreen() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const localSelection = useLocalSelection()
  const today = todayInBogota()
  const [from, setFrom] = useState(() => dateDaysBefore(today, 30))
  const [to, setTo] = useState(today)
  const [appliedRange, setAppliedRange] = useState({
    from: dateDaysBefore(today, 30),
    to: today,
  })
  const [rangeError, setRangeError] = useState('')

  const targetLocals = useMemo(() => (
    localSelection.selectedLocalId === 'all'
      ? localSelection.locals
      : localSelection.locals.filter((local) => local.id === localSelection.selectedLocalId)
  ), [localSelection.locals, localSelection.selectedLocalId])
  const localIds = useMemo(() => targetLocals.map((local) => local.id), [targetLocals])
  const report = useDamagedBySeller(localIds, appliedRange.from, appliedRange.to)

  if (!user) return null

  const submitRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!from || !to || from > to) {
      setRangeError('Selecciona un rango de fechas válido.')
      return
    }
    setRangeError('')
    setAppliedRange({ from, to })
  }

  if (localSelection.isLoadingLocals) {
    return (
      <section className="reports-page damaged-by-seller-page">
        <div className="reports-skeleton" role="status" aria-label="Cargando locales">
          {Array.from({ length: 4 }, (_, index) => <span key={index} />)}
        </div>
      </section>
    )
  }

  if (localSelection.localsError) {
    return (
      <section className="reports-page damaged-by-seller-page">
        <div className="sales-activity-error" role="alert">
          <EmptyState message={localSelection.localsError} />
          <button className="button-secondary" type="button" onClick={() => void localSelection.reloadLocals()}>
            Reintentar
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="reports-page damaged-by-seller-page">
      <header className="reports-heading">
        <div>
          <button
            className="profit-loss-back"
            type="button"
            onClick={() => navigate(routes.owner.modules.reports)}
          >
            ← Volver a Reportes
          </button>
          <h1>Dañados por vendedor</h1>
          <p>Unidades dañadas y costo asociado por responsable.</p>
        </div>
      </header>

      <section className="reports-filters">
        <form onSubmit={submitRange}>
          <label>
            Desde
            <input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label>
            Hasta
            <input type="date" value={to} min={from || undefined} max={today} onChange={(event) => setTo(event.target.value)} />
          </label>
          <button className="button-primary" type="submit">Consultar</button>
        </form>
        <div className="reports-local-note">
          ▣ Local: <strong>{localSelection.selectedLocalId === 'all'
            ? 'Todos los locales'
            : targetLocals[0]?.name ?? 'Local seleccionado'
          }</strong>
        </div>
        {rangeError && <p className="form-error" role="alert">{rangeError}</p>}
      </section>

      {report.isLoading ? (
        <div className="reports-skeleton damaged-by-seller-skeleton" role="status" aria-label="Cargando dañados por vendedor">
          {Array.from({ length: 6 }, (_, index) => <span key={index} />)}
        </div>
      ) : report.error ? (
        <div className="sales-activity-error" role="alert">
          <EmptyState message={report.error} />
          <button className="button-secondary" type="button" onClick={report.reload}>Reintentar</button>
        </div>
      ) : !report.report || report.report.sellers.length === 0 ? (
        <EmptyState message="No hay productos dañados en el rango seleccionado." />
      ) : (
        <>
          <div className="reports-kpis damaged-by-seller-kpis">
            <article>
              <span>UNIDADES DAÑADAS</span>
              <strong>{report.report.totalUnits}</strong>
              <small>En el periodo seleccionado</small>
            </article>
            <article>
              <span>COSTO TOTAL</span>
              <strong>{formatCurrency(report.report.totalCost)}</strong>
              <small>Valor de los productos dañados</small>
            </article>
          </div>

          <section className="reports-panel damaged-by-seller-table">
            <header><h2>Detalle por vendedor</h2><p>Ordenado por costo de daños, de mayor a menor.</p></header>
            <div className="reports-table-wrap">
              <table>
                <thead><tr><th>Vendedor</th><th>Total dañados</th><th>Costo total</th></tr></thead>
                <tbody>
                  {report.report.sellers.map((seller) => (
                    <tr key={seller.sellerId}>
                      <td><strong>{seller.sellerName}</strong></td>
                      <td>{seller.units}</td>
                      <td className="is-loss">{formatCurrency(seller.lossAtCost)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><th>Total</th><th>{report.report.totalUnits}</th><th>{formatCurrency(report.report.totalCost)}</th></tr>
                </tfoot>
              </table>
            </div>
            <div className="damaged-by-seller-cards">
              {report.report.sellers.map((seller) => (
                <article key={seller.sellerId}>
                  <strong>{seller.sellerName}</strong>
                  <span>{seller.units} unidades dañadas</span>
                  <b>{formatCurrency(seller.lossAtCost)}</b>
                </article>
              ))}
              <article className="damaged-by-seller-card-total">
                <strong>Total</strong>
                <span>{report.report.totalUnits} unidades dañadas</span>
                <b>{formatCurrency(report.report.totalCost)}</b>
              </article>
            </div>
          </section>
        </>
      )}
    </section>
  )
}
