import { useState } from 'react'
import { usePriceHistory } from '../hooks/usePriceHistory'
import type { PriceHistoryRecord, ProductRecord } from '../types'

function formatHistoryDate(value: string) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return value
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function formatHistoryValue(value: string | number | null, field: PriceHistoryRecord['field']) {
  if (value === null) return '—'
  if (typeof value !== 'number') return value
  if (field === 'Margen') return `${value} %`
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

function HistorySkeleton() {
  return (
    <div className="products-skeleton price-history-skeleton" role="status" aria-label="Cargando historial">
      {Array.from({ length: 5 }, (_, rowIndex) => (
        <div className="price-history-skeleton-row" key={rowIndex}>
          {Array.from({ length: 5 }, (_, cellIndex) => <span key={cellIndex} />)}
        </div>
      ))}
    </div>
  )
}

function PriceChangeBadge({ field }: { field: PriceHistoryRecord['field'] }) {
  return <span className={`price-history-field-badge is-${field.toLocaleLowerCase()}`}>{field}</span>
}

export function PriceHistory({ products }: { products: ProductRecord[] }) {
  const [requestedProductId, setRequestedProductId] = useState('')
  const selectedProductId = products.some((product) => product.id === requestedProductId)
    ? requestedProductId
    : products[0]?.id ?? ''
  const selectedProduct = products.find((product) => product.id === selectedProductId)
  const { history, isLoading, error, retry } = usePriceHistory(selectedProductId)

  return (
    <section className="price-history-view" aria-label="Historial de cambios de precio y margen">
      {products.length > 0 && (
        <div className="price-history-toolbar">
          <label htmlFor="price-history-product">Producto</label>
          <select
            id="price-history-product"
            value={selectedProductId}
            onChange={(event) => setRequestedProductId(event.target.value)}
          >
            {products.map((product) => (
              <option key={product.id} value={product.id}>{product.name}</option>
            ))}
          </select>
        </div>
      )}

      {selectedProduct ? (
        <header className="price-history-heading">
          <div>
            <h2>{selectedProduct.name}</h2>
            <p>Auditoría de cambios de precio y margen</p>
          </div>
        </header>
      ) : (
        <div className="products-empty-state">
          <p>No hay productos para consultar su historial.</p>
        </div>
      )}

      {selectedProduct && isLoading ? (
        <HistorySkeleton />
      ) : selectedProduct && error ? (
        <div className="products-empty-state" role="alert">
          <p>{error}</p>
          <button className="button-secondary" type="button" onClick={retry}>Reintentar</button>
        </div>
      ) : selectedProduct && history.length === 0 ? (
        <div className="products-empty-state">
          <p>Sin cambios registrados</p>
        </div>
      ) : selectedProduct ? (
        <>
          <div className="products-history-table price-history-table-wrap">
            <table className="products-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Campo</th>
                  <th>Valor anterior</th>
                  <th>Valor nuevo</th>
                  <th>Cambiado por</th>
                </tr>
              </thead>
              <tbody>
                {history.map((record) => (
                  <tr key={record.id}>
                    <td><time dateTime={record.date}>{formatHistoryDate(record.date)}</time></td>
                    <td><PriceChangeBadge field={record.field} /></td>
                    <td>{formatHistoryValue(record.before, record.field)}</td>
                    <td>{formatHistoryValue(record.after, record.field)}</td>
                    <td>{record.userName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ol className="price-history-timeline" aria-label={`Cambios de ${selectedProduct.name}`}>
            {history.map((record) => (
              <li className="price-history-event" key={record.id}>
                <span className="price-history-timeline-marker" aria-hidden="true" />
                <article>
                  <div className="price-history-event-heading">
                    <PriceChangeBadge field={record.field} />
                    <time dateTime={record.date}>{formatHistoryDate(record.date)}</time>
                  </div>
                  <div className="price-history-values">
                    <p><span>Anterior</span><strong>{formatHistoryValue(record.before, record.field)}</strong></p>
                    <p><span>Nuevo</span><strong>{formatHistoryValue(record.after, record.field)}</strong></p>
                  </div>
                  <p className="price-history-actor">Cambiado por {record.userName}</p>
                </article>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </section>
  )
}
