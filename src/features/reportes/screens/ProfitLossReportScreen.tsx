import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useLocalSelection } from '../../../shared/hooks/useLocalSelection'
import { useToast } from '../../../shared/ui/toast/useToast'
import { routes } from '../../../shared/constants/routes'
import { useProfitLossReport } from '../hooks/useProfitLossReport'
import { useProductos } from '../../productos/hooks/useProductos'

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

function csvCell(value: unknown) {
  const text = String(value ?? '')
  return `"${text.replaceAll('"', '""')}"`
}

export function ProfitLossReportScreen() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { showToast } = useToast()
  const localSelection = useLocalSelection()
  const today = todayInBogota()
  const [from, setFrom] = useState(() => dateDaysBefore(today, 30))
  const [to, setTo] = useState(today)
  const [appliedRange, setAppliedRange] = useState({
    from: dateDaysBefore(today, 30),
    to: today,
  })
  const [productId, setProductId] = useState('')
  const [rangeError, setRangeError] = useState('')
  const products = useProductos('all', { includeCategories: false })

  const targetLocals = useMemo(() => (
    localSelection.selectedLocalId === 'all'
      ? localSelection.locals
      : localSelection.locals.filter((local) => local.id === localSelection.selectedLocalId)
  ), [localSelection.locals, localSelection.selectedLocalId])
  const localIds = useMemo(() => targetLocals.map((local) => local.id), [targetLocals])
  const localNames = useMemo(() => Object.fromEntries(
    targetLocals.map((local) => [local.id, local.name]),
  ), [targetLocals])
  const result = useProfitLossReport(
    localIds,
    localNames,
    appliedRange.from,
    appliedRange.to,
    productId || undefined,
  )
  const report = result.report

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

  const exportCsv = () => {
    if (!report) return
    const rows: unknown[][] = [
      ['REPORTE GANANCIAS Y PÉRDIDAS', 'Desde', appliedRange.from, 'Hasta', appliedRange.to, 'Producto', products.products.find((product) => product.id === productId)?.name ?? 'Todos'],
      [],
      ['Totales', 'Ventas', 'Ganancia', 'Pérdidas', 'Margen real'],
      ['', report.totalSales, report.totalProfit, report.totalLoss, `${report.realMargin}%`],
      [],
      ['Producto', 'Unidades vendidas', 'Ventas', 'Ganancia', 'Pérdida', 'Margen real'],
      ...report.products.map((product) => [
        product.productName,
        product.unitsSold,
        product.sales,
        product.profit,
        product.loss,
        `${product.realMargin}%`,
      ]),
    ]
    const csv = '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    document.body.appendChild(link)
    link.href = url
    link.download = `ganancias_perdidas_mycell_${appliedRange.from}_${appliedRange.to}.csv`
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    showToast('Reporte exportado a CSV', 'success')
  }

  if (localSelection.isLoadingLocals) {
    return (
      <section className="reports-page">
        <div className="reports-skeleton" role="status" aria-label="Cargando reportes">
          {Array.from({ length: 6 }, (_, index) => <span key={index} />)}
        </div>
      </section>
    )
  }

  if (localSelection.localsError) {
    return (
      <section className="reports-page">
        <div className="sales-activity-error" role="alert">
          <EmptyState message={localSelection.localsError} />
          <button className="button-secondary" type="button" onClick={() => void localSelection.reloadLocals()}>
            Reintentar
          </button>
        </div>
      </section>
    )
  }

  const maxResult = Math.max(
    1,
    ...(report?.products.map((product) => Math.max(product.profit, product.loss)) ?? [0]),
  )

  return (
    <section className="reports-page profit-loss-page">
      <header className="reports-heading">
        <div>
          <button
            className="profit-loss-back"
            type="button"
            onClick={() => navigate(routes.owner.modules.reports)}
          >
            ← Volver a Reportes
          </button>
          <h1>Ganancias y pérdidas por producto</h1>
          <p>Rentabilidad histórica por producto.</p>
        </div>
        <button className="button-secondary reports-export" type="button" disabled={!report} onClick={exportCsv}>
          ▣ Exportar CSV
        </button>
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
          <label>
            Producto
            <select
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              aria-label="Filtrar ganancias y pérdidas por producto"
            >
              <option value="">Todos los productos</option>
              {[...products.products]
                .sort((left, right) => left.name.localeCompare(right.name, 'es'))
                .map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
            </select>
          </label>
          <button className="button-primary" type="submit">Consultar</button>
        </form>
        <div className="reports-local-note">
          ▣ Local: <strong>{localSelection.selectedLocalId === 'all'
            ? 'Todos los locales'
            : localNames[localSelection.selectedLocalId] ?? 'Local seleccionado'
          }</strong>
        </div>
        {rangeError && <p className="form-error" role="alert">{rangeError}</p>}
        {products.error && <p className="form-error" role="alert">{products.error}</p>}
      </section>

      {result.isLoading ? (
        <div className="reports-skeleton" role="status" aria-label="Cargando ganancias y pérdidas">
          {Array.from({ length: 8 }, (_, index) => <span key={index} />)}
        </div>
      ) : result.error ? (
        <div className="sales-activity-error" role="alert">
          <EmptyState message={result.error} />
          <button className="button-secondary" type="button" onClick={result.reload}>Reintentar</button>
        </div>
      ) : !report || report.products.length === 0 ? (
        <EmptyState message="No hay ganancias ni pérdidas en el rango seleccionado." />
      ) : (
        <>
          <div className="reports-kpis profit-loss-kpis">
            <article><span>VENTAS</span><strong>{formatCurrency(report.totalSales)}</strong></article>
            <article><span>GANANCIA</span><strong>{formatCurrency(report.totalProfit)}</strong></article>
            <article><span>PÉRDIDAS</span><strong>{formatCurrency(report.totalLoss)}</strong></article>
            <article><span>MARGEN REAL</span><strong>{report.realMargin} %</strong></article>
          </div>

          <div className="profit-loss-grid">
            <section className="reports-panel profit-loss-chart">
              <header><h2>Comparativo por producto</h2><p>Ganancia frente a pérdida al costo</p></header>
              <div className="profit-loss-chart-bars">
                {report.products.map((product) => (
                  <article key={product.productId}>
                    <strong>{product.productName}</strong>
                    <div className="profit-loss-bar-row">
                      <span>Ganancia</span>
                      <div><i className="is-profit" style={{ width: `${Math.round(product.profit / maxResult * 100)}%` }} /></div>
                      <b>{formatCurrency(product.profit)}</b>
                    </div>
                    <div className="profit-loss-bar-row">
                      <span>Pérdida</span>
                      <div><i className="is-loss" style={{ width: `${Math.round(product.loss / maxResult * 100)}%` }} /></div>
                      <b>{formatCurrency(product.loss)}</b>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section className="reports-panel profit-loss-table">
              <header><h2>Detalle por producto</h2><p>Totales del rango seleccionado</p></header>
              <div className="reports-table-wrap">
                <table>
                  <thead><tr><th>Producto</th><th>Unidades</th><th>Ventas</th><th>Ganancia</th><th>Pérdida</th><th>Margen real</th></tr></thead>
                  <tbody>{report.products.map((product) => (
                    <tr key={product.productId}>
                      <td><strong>{product.productName}</strong></td>
                      <td>{product.unitsSold}</td>
                      <td>{formatCurrency(product.sales)}</td>
                      <td className="is-profit">{formatCurrency(product.profit)}</td>
                      <td className="is-loss">{formatCurrency(product.loss)}</td>
                      <td>{product.realMargin} %</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              <div className="profit-loss-cards">
                {report.products.map((product) => (
                  <article key={product.productId}>
                    <strong>{product.productName}</strong>
                    <p>{product.unitsSold} unidades · {formatCurrency(product.sales)} en ventas</p>
                    <div><span>Ganancia {formatCurrency(product.profit)}</span><span>Pérdida {formatCurrency(product.loss)}</span></div>
                    <b>Margen real {product.realMargin} %</b>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </section>
  )
}
