import type { ProductRecord } from '../../productos/types'
import { useKardex } from '../hooks/useKardex'

interface KardexModalProps {
  product: ProductRecord
  onClose: () => void
}

function formatRecordedAt(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date)
}

function getMovementBadgeClass(type: string, quantity: number) {
  const normalized = type.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
  if (normalized.includes('anulacion')) return 'is-adjustment'
  if (normalized.includes('entrada') || normalized.includes('devolucion')) return 'is-inflow'
  if (
    normalized.includes('salida')
    || normalized.includes('venta')
    || normalized.includes('danado')
  ) return 'is-outflow'
  if (quantity > 0) return 'is-inflow'
  if (quantity < 0) return 'is-outflow'
  return 'is-adjustment'
}

export function KardexModal({ product, onClose }: KardexModalProps) {
  const { movements, isLoading, error, reload } = useKardex(product.id)

  return (
    <div
      className="users-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="users-dialog inventory-kardex-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kardex-title"
      >
        <header className="users-dialog-header">
          <div>
            <h2 id="kardex-title">Kardex del producto</h2>
            <p>{product.name}{product.categoryName ? ` · ${product.categoryName}` : ''}</p>
          </div>
          <button className="users-dialog-close" type="button" aria-label="Cerrar kardex" onClick={onClose}>×</button>
        </header>
        <div className="inventory-kardex-content">
          {isLoading ? (
            <div className="inventory-skeleton kardex-skeleton" role="status" aria-label="Cargando movimientos">
              <span /><span /><span /><span />
              <div>{Array.from({ length: 5 }, (_, index) => <i key={index} />)}</div>
            </div>
          ) : error ? (
            <div className="inventory-empty-state" role="alert">
              <p>{error}</p>
              <button className="button-secondary" type="button" onClick={() => void reload()}>
                Reintentar
              </button>
            </div>
          ) : movements.length === 0 ? (
            <div className="inventory-empty-state">
              <p>Sin movimientos registrados</p>
            </div>
          ) : (
            <>
              <div className="inventory-panel kardex-table-wrap">
                <div className="inventory-table-wrap">
                  <table className="inventory-table">
                    <thead>
                      <tr><th>Tipo</th><th>Cantidad</th><th>Fecha y hora</th><th>Origen</th></tr>
                    </thead>
                    <tbody>
                      {movements.map((movement, index) => (
                        <tr key={`${movement.recordedAt}-${index}`}>
                          <td>
                            <span className={`kardex-badge ${getMovementBadgeClass(movement.type, movement.quantity)}`}>
                              {movement.type}
                            </span>
                          </td>
                          <td>{movement.quantity}</td>
                          <td>{formatRecordedAt(movement.recordedAt)}</td>
                          <td>{movement.origin}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <ol className="kardex-timeline" aria-label={`Movimientos de ${product.name}`}>
                {movements.map((movement, index) => (
                  <li className="kardex-timeline-item" key={`${movement.recordedAt}-${index}`}>
                    <span className={`kardex-timeline-marker ${getMovementBadgeClass(movement.type, movement.quantity)}`} aria-hidden="true" />
                    <article>
                      <header>
                        <span className={`kardex-badge ${getMovementBadgeClass(movement.type, movement.quantity)}`}>
                          {movement.type}
                        </span>
                        <strong>{movement.quantity} unidades</strong>
                      </header>
                      <time dateTime={movement.recordedAt}>{formatRecordedAt(movement.recordedAt)}</time>
                      <p>{movement.origin}</p>
                    </article>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
        <footer className="users-dialog-actions">
          <button className="button-secondary" type="button" onClick={onClose}>Cerrar</button>
        </footer>
      </section>
    </div>
  )
}
