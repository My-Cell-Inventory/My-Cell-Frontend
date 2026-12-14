import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useLocalSelection } from '../../../shared/hooks/useLocalSelection'
import { useToast } from '../../../shared/ui/toast/useToast'
import { useLowStockReport } from '../hooks/useLowStockReport'
import { useReports } from '../hooks/useReports'
import { routes } from '../../../shared/constants/routes'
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

function csvCell(value: unknown) {
  const text = String(value ?? '')
  return `"${text.replaceAll('"', '""')}"`
}

export function ReportsScreen() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { showToast } = useToast()
  const localSelection = useLocalSelection()
  const today = todayInBogota()
  const [from, setFrom] = useState(() => dateDaysBefore(todayInBogota(), 30))
  const [to, setTo] = useState(today)
  const [appliedRange, setAppliedRange] = useState({
    from: dateDaysBefore(todayInBogota(), 30),
    to: todayInBogota(),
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
  const reports = useReports(localIds, localNames, appliedRange.from, appliedRange.to, productId || undefined)
  const lowStock = useLowStockReport(localIds, localNames, productId || undefined)
  const report = reports.report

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
      ['REPORTE MY CELL', 'Desde', appliedRange.from, 'Hasta', appliedRange.to, 'Producto', products.products.find((product) => product.id === productId)?.name ?? 'Todos'],
      [],
      ['RESUMEN'],
      ['Ventas', report.salesCount],
      ['Total ventas', report.salesTotal],
      ['Ganancia', report.profit],
      ['Costo', report.cost],
      ['Margen real (%)', report.realMargin],
      ['Pérdidas', report.losses],
      [],
      ['COMPARATIVO POR LOCAL'],
      ['Local', 'Ventas', 'Valor ventas', 'Costo', 'Ganancia', 'Margen real (%)', 'Pérdidas'],
      ...report.locals.map((local) => [
        local.localName,
        local.salesCount,
        local.salesTotal,
        local.cost,
        local.profit,
        local.realMargin,
        local.losses,
      ]),
      [],
      ['MAS VENDIDOS Y GANANCIA POR PRODUCTO'],
      ['Producto', 'Unidades', 'Ventas', 'Costo unitario', 'Ganancia'],
      ...report.products.map((product) => [
        product.productName,
        product.units,
        product.sales,
        product.averageCost,
        product.profit,
      ]),
      [],
      ['PRODUCTOS SIN MOVIMIENTO'],
      ['Producto'],
      ...report.productsWithoutMovement.map((name) => [name]),
      [],
      ['DAÑADOS POR VENDEDOR'],
      ['Vendedor', 'Unidades', 'Pérdida al costo'],
      ...report.damagedBySeller.map((seller) => [
        seller.sellerName,
        seller.units,
        seller.lossAtCost,
      ]),
      [],
      ['CAMBIOS Y GARANTIAS'],
      ['Fecha', 'Tipo', 'Venta', 'Local', 'Producto', 'Detalle', 'Diferencia'],
      ...report.postSales.map((postSale) => [
        postSale.date,
        postSale.type,
        postSale.saleNumber,
        postSale.localName,
        postSale.productName,
        postSale.detail,
        postSale.priceDifference,
      ]),
      [],
      ['STOCK ACTUAL'],
      ['Local', 'Producto', 'Stock', 'Costo promedio', 'Valor total'],
      ...report.stock.map((stock) => [
        stock.localName,
        stock.productName,
        stock.stock,
        stock.averageCost,
        stock.totalValue,
      ]),
      ['TOTAL STOCK', '', '', '', report.stockTotalValue],
      [],
      ['PRODUCTOS CON STOCK BAJO MÍNIMO'],
      ['Local', 'Producto', 'Stock actual', 'Stock mínimo', 'Estado'],
      ...lowStock.products.map((product) => [
        product.localName,
        product.productName,
        product.stock,
        product.minimumStock,
        'Bajo mínimo',
      ]),
    ]
    const csv = '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    document.body.appendChild(link)
    link.href = url
    link.download = `reporte_mycell_${appliedRange.from}_${appliedRange.to}.csv`
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    showToast('Reporte exportado a CSV', 'success')
  }

  if (localSelection.isLoadingLocals) {
    return (
      <section className="reports-page">
        <div className="reports-skeleton" role="status" aria-label="Cargando reportes">
          {Array.from({ length: 4 }, (_, index) => <span key={index} />)}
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

  const maxLocalComparison = Math.max(
    1,
    ...(report?.locals.flatMap((local) => [local.profit, local.losses]) ?? [0]),
  )

  return (
    <section className="reports-page">
      <header className="reports-heading">
        <div>
          <h1>Reportes</h1>
          <p>Ganancias y pérdidas por producto y por local.</p>
        </div>
        <div className="reports-heading-actions">
          <button
            className="button-secondary"
            type="button"
            onClick={() => navigate(routes.owner.modules.sales)}
          >
            Ventas del día
          </button>
          <button
            className="button-secondary"
            type="button"
            onClick={() => navigate(routes.owner.modules.cash)}
          >
            Caja y cierres
          </button>
          <button
            className="button-secondary reports-export"
            type="button"
            disabled={!report}
            onClick={exportCsv}
          >
            ▣ Exportar CSV
          </button>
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
          <label>
            Producto
            <select
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              aria-label="Filtrar reportes por producto"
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
          ▣ Local: <strong>{
            localSelection.selectedLocalId === 'all'
              ? 'Todos los locales'
              : localNames[localSelection.selectedLocalId] ?? 'Local seleccionado'
          }</strong>
        </div>
        {rangeError && <p className="form-error" role="alert">{rangeError}</p>}
        {products.error && <p className="form-error" role="alert">{products.error}</p>}
      </section>

      {reports.isLoading ? (
        <div className="reports-skeleton" role="status" aria-label="Cargando reporte">
          {Array.from({ length: 8 }, (_, index) => <span key={index} />)}
        </div>
      ) : reports.error ? (
        <div className="sales-activity-error" role="alert">
          <EmptyState message={reports.error} />
          <button className="button-secondary" type="button" onClick={reports.reload}>Reintentar</button>
        </div>
      ) : !report ? (
        <EmptyState message="No hay información disponible para los filtros seleccionados." />
      ) : (
        <>
          <div className="reports-kpis">
            <article><span>VENTAS</span><strong>{formatCurrency(report.salesTotal)}</strong><small>{report.salesCount} ventas</small></article>
            <article><span>GANANCIA</span><strong>{formatCurrency(report.profit)}</strong><small>precio - costo del momento</small></article>
            <article><span>MARGEN REAL</span><strong>{report.realMargin} %</strong><small>sobre el costo</small></article>
            <article><span>PÉRDIDAS</span><strong>{formatCurrency(report.losses)}</strong><small>dañados, ventas bajo costo y faltantes</small></article>
          </div>

          <div className="reports-grid">
            <section className="reports-panel">
              <header><h2>Comparativo entre locales</h2><p>Margen real que dejó cada local</p></header>
              {report.locals.length === 0 ? (
                <EmptyState message="Sin ventas por local en el rango." />
              ) : (
                <div className="reports-local-list">
                  {report.locals.map((local) => (
                    <article key={local.localId}>
                      <div className="reports-local-title">
                        <strong>{local.localName}</strong>
                        <span>Ventas {formatCurrency(local.salesTotal)} · margen {local.realMargin} %</span>
                      </div>
                      <div className="profit-loss-bar-row">
                        <span>Ganancia</span>
                        <div><i className="is-profit" style={{ width: `${Math.round(local.profit / maxLocalComparison * 100)}%` }} /></div>
                        <b>{formatCurrency(local.profit)}</b>
                      </div>
                      <div className="profit-loss-bar-row">
                        <span>Pérdidas</span>
                        <div><i className="is-loss" style={{ width: `${Math.round(local.losses / maxLocalComparison * 100)}%` }} /></div>
                        <b>{formatCurrency(local.losses)}</b>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="reports-panel reports-product-table">
              <header><h2>Más vendidos y ganancia por producto</h2></header>
              {report.products.length === 0 ? (
                <EmptyState message="Sin ventas en el rango." />
              ) : (
                <>
                  <div className="reports-table-wrap">
                    <table>
                      <thead><tr><th>Producto</th><th>Unidades</th><th>Ventas</th><th>Ganancia</th></tr></thead>
                      <tbody>{report.products.slice(0, 10).map((product) => (
                        <tr key={product.productId}>
                          <td><strong>{product.productName}</strong></td>
                          <td>{product.units}</td>
                          <td>{formatCurrency(product.sales)}</td>
                          <td className="is-profit">{formatCurrency(product.profit)}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                  <div className="reports-cards">
                    {report.products.slice(0, 10).map((product) => (
                      <article key={product.productId}>
                        <strong>{product.productName}</strong>
                        <p>{product.units} unidades · {formatCurrency(product.sales)}</p>
                        <span>Ganancia {formatCurrency(product.profit)}</span>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </section>

            <section className="reports-panel reports-tags">
              <header><h2>Productos sin movimiento</h2></header>
              {report.productsWithoutMovement.length === 0 ? (
                <EmptyState message="Todos tuvieron ventas." />
              ) : (
                <div>{report.productsWithoutMovement.map((name) => <span key={name}>{name}</span>)}</div>
              )}
            </section>

            <section className="reports-panel reports-seller-table">
              <header className="reports-panel-heading-action">
                <h2>Dañados por vendedor</h2>
                <button
                  className="button-secondary"
                  type="button"
                  onClick={() => navigate(routes.owner.modules.damagedBySellerReport)}
                >
                  Ver detalle
                </button>
              </header>
              {report.damagedBySeller.length === 0 ? (
                <EmptyState message="Sin dañados registrados." />
              ) : (
                <div className="reports-table-wrap">
                  <table>
                    <thead><tr><th>Vendedor</th><th>Unidades</th><th>Pérdida al costo</th></tr></thead>
                    <tbody>{report.damagedBySeller.map((seller) => (
                      <tr key={seller.sellerId}><td><strong>{seller.sellerName}</strong></td><td>{seller.units}</td><td className="is-loss">{formatCurrency(seller.lossAtCost)}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="reports-panel reports-post-sales">
              <header><h2>Cambios y garantías</h2><p>Las garantías no cuentan como pérdida del local.</p></header>
              {report.postSales.length === 0 ? (
                <EmptyState message="Sin cambios ni garantías en el rango." />
              ) : (
                <div className="reports-table-wrap">
                  <table>
                    <thead><tr><th>Fecha</th><th>Tipo</th><th>Venta</th><th>Local</th><th>Producto</th><th>Detalle</th></tr></thead>
                    <tbody>{report.postSales.map((postSale) => (
                      <tr key={postSale.id}>
                        <td>{formatDate(postSale.date)}</td>
                        <td><span className={`reports-badge ${postSale.type === 'Cambio' ? 'is-change' : 'is-warranty'}`}>{postSale.type}</span></td>
                        <td>#{postSale.saleNumber}</td><td>{postSale.localName}</td><td>{postSale.productName}</td><td>{postSale.detail}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="reports-panel reports-stock">
              <header>
                <h2>Stock actual y valor del inventario</h2>
                <p>Total valorizado: <strong>{formatCurrency(report.stockTotalValue)}</strong></p>
              </header>
              {report.stock.length === 0 ? (
                <EmptyState message="Sin productos con stock disponible." />
              ) : (
                <div className="reports-table-wrap">
                  <table>
                    <thead><tr><th>Local</th><th>Producto</th><th>Stock</th><th>Costo promedio</th><th>Valor</th></tr></thead>
                    <tbody>{report.stock.map((stock) => (
                      <tr key={`${stock.localId}-${stock.productId}`}>
                        <td>{stock.localName}</td><td><strong>{stock.productName}</strong></td><td>{stock.stock}</td><td>{formatCurrency(stock.averageCost)}</td><td>{formatCurrency(stock.totalValue)}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="reports-panel reports-low-stock">
              <header>
                <h2>Productos con stock bajo mínimo</h2>
                <p>Productos con existencias inferiores al mínimo configurado.</p>
              </header>
              {lowStock.isLoading ? (
                <div className="reports-skeleton reports-low-stock-skeleton" role="status" aria-label="Cargando stock bajo">
                  {Array.from({ length: 4 }, (_, index) => <span key={index} />)}
                </div>
              ) : lowStock.error ? (
                <div className="sales-activity-error" role="alert">
                  <EmptyState message={lowStock.error} />
                  <button className="button-secondary" type="button" onClick={lowStock.reload}>Reintentar</button>
                </div>
              ) : lowStock.products.length === 0 ? (
                <EmptyState message="Todo el stock está en orden" />
              ) : (
                <>
                  <div className="reports-table-wrap">
                    <table>
                      <thead><tr><th>Local</th><th>Producto</th><th>Stock actual</th><th>Stock mínimo</th><th>Estado</th></tr></thead>
                      <tbody>{lowStock.products.map((product) => (
                        <tr key={`${product.localId}-${product.productId}`}>
                          <td>{product.localName}</td>
                          <td><strong>{product.productName}</strong></td>
                          <td className="is-loss">{product.stock}</td>
                          <td>{product.minimumStock}</td>
                          <td><span className="reports-badge is-low-stock">Bajo mínimo</span></td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                  <div className="reports-low-stock-cards">
                    {lowStock.products.map((product) => (
                      <article key={`${product.localId}-${product.productId}`}>
                        <div>
                          <strong>{product.productName}</strong>
                          <span>{product.localName}</span>
                        </div>
                        <p>Stock actual: <b>{product.stock}</b> · Mínimo: {product.minimumStock}</p>
                        <span className="reports-badge is-low-stock">Bajo mínimo</span>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  )
}
