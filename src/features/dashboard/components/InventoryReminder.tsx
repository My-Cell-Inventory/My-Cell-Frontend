import { Link } from 'react-router-dom'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { routes } from '../../../shared/constants/routes'
import { useInventoryReminder } from '../hooks/useInventoryReminder'

function formatDate(value: string) {
  const date = new Date(`${value}T12:00:00-05:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'medium',
  }).format(date)
}

function getUrgency(daysRemaining: number) {
  if (daysRemaining < 0) {
    const daysOverdue = Math.abs(daysRemaining)
    return {
      state: 'is-overdue',
      label: `Vencido hace ${daysOverdue} ${daysOverdue === 1 ? 'día' : 'días'}`,
    }
  }
  if (daysRemaining === 0) return { state: 'is-urgent', label: 'Toca hoy' }
  if (daysRemaining <= 15) {
    return { state: 'is-urgent', label: `Toca en ${daysRemaining} días` }
  }
  if (daysRemaining <= 45) {
    return { state: 'is-warning', label: `En ${daysRemaining} días` }
  }
  return { state: 'is-upcoming', label: `En ${daysRemaining} días` }
}

export function InventoryReminder() {
  const { reminders, isLoading, error, retry } = useInventoryReminder()

  return (
    <section className="inventory-reminder-widget" aria-labelledby="inventory-reminder-title">
      <header className="inventory-reminder-heading">
        <div>
          <span className="inventory-reminder-eyebrow">CONTROL SEMESTRAL</span>
          <h2 id="inventory-reminder-title">Próximos inventarios físicos</h2>
          <p>Fechas de conteo y recordatorios para cada local.</p>
        </div>
        <Link className="inventory-reminder-link" to={routes.owner.modules.stockControl}>
          Ver inventarios <span aria-hidden="true">→</span>
        </Link>
      </header>

      {isLoading ? (
        <div className="inventory-reminder-skeleton" role="status" aria-label="Cargando recordatorios">
          <span />
          <span />
        </div>
      ) : error ? (
        <div className="inventory-reminder-empty" role="alert">
          <EmptyState message={error} />
          <button className="button-secondary" type="button" onClick={retry}>Reintentar</button>
        </div>
      ) : reminders.length === 0 ? (
        <div className="inventory-reminder-empty">
          <EmptyState message="Sin inventarios próximos" />
        </div>
      ) : (
        <ul className="inventory-reminder-list">
          {reminders.map((reminder) => {
            const urgency = getUrgency(reminder.daysRemaining)
            return (
              <li className="inventory-reminder-item" key={reminder.localId}>
                <span className="inventory-reminder-local-icon" aria-hidden="true">▦</span>
                <div className="inventory-reminder-local">
                  <h3>{reminder.localName}</h3>
                  <p>Próximo inventario · {formatDate(reminder.nextInventoryDate)}</p>
                </div>
                <span className={`inventory-reminder-badge ${urgency.state}`}>
                  {urgency.label}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
