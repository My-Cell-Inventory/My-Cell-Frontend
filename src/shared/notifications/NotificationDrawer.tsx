import { useEffect } from 'react'
import { NotificationPanel } from './NotificationPanel'

export function NotificationDrawer({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div className="notification-drawer-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <aside className="notification-drawer" role="dialog" aria-modal="true" aria-label="Notificaciones">
        <header className="notification-drawer-heading">
          <h2>Notificaciones</h2>
          <button className="users-dialog-close" type="button" onClick={onClose} aria-label="Cerrar notificaciones">×</button>
        </header>
        <NotificationPanel />
      </aside>
    </div>
  )
}
