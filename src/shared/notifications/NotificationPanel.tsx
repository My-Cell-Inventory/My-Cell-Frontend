import { useState } from 'react'
import { EmptyState } from '../layout/EmptyState'
import { useNotifications } from './useNotifications'
import type { NotificationRecord } from './types'

function formatNotificationDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible'
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}

function notificationIcon(type: string) {
  switch (type.toLocaleLowerCase()) {
    case 'caja': return '⚖'
    case 'venta_bajo_costo': return '!'
    case 'stock': return '▣'
    case 'danado':
    case 'dañado': return '▲'
    case 'cambio': return '⇄'
    case 'inventario': return '▣'
    default: return '•'
  }
}

function notificationClass(type: string) {
  const normalizedType = type.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
  return `notification-icon-${normalizedType}`
}

function NotificationRow({
  notification,
  onRead,
}: {
  notification: NotificationRecord
  onRead: (id: string) => Promise<void>
}) {
  const [actionError, setActionError] = useState('')
  const handleRead = async () => {
    setActionError('')
    try {
      await onRead(notification.id)
    } catch (error) {
      setActionError(error instanceof Error
        ? error.message
        : 'No fue posible marcar la notificación como leída.')
    }
  }

  return (
    <li className={`notification-item${notification.read ? ' is-read' : ' is-unread'}`}>
      <span className={`notification-icon ${notificationClass(notification.type)}`} aria-hidden="true">
        {notificationIcon(notification.type)}
      </span>
      <div className="notification-item-content">
        <button className="notification-message" type="button" onClick={() => void handleRead()}>
          {notification.message}
        </button>
        <p className="notification-meta">
          {formatNotificationDate(notification.createdAt)}
          {notification.sentByEmail && <span> · ✉ Enviado por correo</span>}
        </p>
        {actionError && <p className="notification-action-error" role="alert">{actionError}</p>}
      </div>
      {notification.read ? (
        <span className="notification-read-badge">◈ Leída</span>
      ) : (
        <button className="button-secondary notification-mark-read" type="button" onClick={() => void handleRead()}>
          Marcar leída
        </button>
      )}
    </li>
  )
}

export function NotificationPanel() {
  const {
    notifications,
    unreadCount,
    isLoading,
    error,
    reload,
    markAsRead,
    markAllAsRead,
  } = useNotifications()
  const [actionError, setActionError] = useState('')

  const handleMarkAll = async () => {
    setActionError('')
    try {
      await markAllAsRead()
    } catch (requestError) {
      setActionError(requestError instanceof Error
        ? requestError.message
        : 'No fue posible marcar todas las notificaciones como leídas.')
    }
  }

  return (
    <section className="notification-panel" aria-labelledby="notification-panel-title">
      <header className="notification-panel-header">
        <div>
          <h2 id="notification-panel-title">Panel de notificaciones</h2>
          <span className="notification-unread-summary" aria-live="polite">
            {unreadCount} sin leer
          </span>
        </div>
        <button
          className="button-secondary notification-mark-all"
          type="button"
          onClick={() => void handleMarkAll()}
          disabled={isLoading || unreadCount === 0}
        >
          ✓ Marcar todas como leídas
        </button>
      </header>
      {actionError && <p className="notification-action-error notification-panel-error" role="alert">{actionError}</p>}
      {isLoading ? (
        <div className="notification-skeleton" role="status" aria-label="Cargando notificaciones">
          {Array.from({ length: 4 }, (_, index) => <div key={index} />)}
        </div>
      ) : error ? (
        <div className="notification-error" role="alert">
          <EmptyState message={error} />
          <button className="button-secondary" type="button" onClick={() => void reload()}>Reintentar</button>
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState message="Sin notificaciones" />
      ) : (
        <ul className="notification-list">
          {notifications.map((notification) => (
            <NotificationRow key={notification.id} notification={notification} onRead={markAsRead} />
          ))}
        </ul>
      )}
    </section>
  )
}
