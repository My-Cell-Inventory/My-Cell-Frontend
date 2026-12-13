import { useState } from 'react'
import { ThemeToggleButton } from '../components/ThemeToggleButton'
import { useColombiaDateTime } from '../hooks/useColombiaDateTime'
import { useAuth } from '../hooks/useAuth'
import { useLocalSelection } from '../hooks/useLocalSelection'
import { NotificationDrawer } from '../notifications/NotificationDrawer'
import { useNotifications } from '../notifications/useNotifications'

interface HeaderProps {
  pageTitle: string
  onToggleSidebar: () => void
  onToggleMobileMenu: () => void
  isSidebarCollapsed: boolean
  isMenuOpen: boolean
}

interface MenuToggleButtonProps {
  className: string
  label: string
  isExpanded: boolean
  isOpen: boolean
  onClick: () => void
}

function MenuToggleButton({
  className,
  label,
  isExpanded,
  isOpen,
  onClick,
}: MenuToggleButtonProps) {
  return (
    <button
      className={`drawer-toggle ${className}`}
      type="button"
      aria-label={label}
      aria-expanded={isExpanded}
      aria-controls="primary-sidebar"
      title={label}
      onClick={onClick}
    >
      <span className={`drawer-toggle-icon${isOpen ? ' is-open' : ''}`} aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
    </button>
  )
}

export function Header({
  pageTitle,
  onToggleSidebar,
  onToggleMobileMenu,
  isSidebarCollapsed,
  isMenuOpen,
}: HeaderProps) {
  const { date, time, iso } = useColombiaDateTime()
  const { user } = useAuth()
  const { unreadCount } = useNotifications()
  const [isNotificationDrawerOpen, setIsNotificationDrawerOpen] = useState(false)
  const {
    locals,
    selectedLocalId,
    setSelectedLocalId,
    isLoadingLocals,
    localsError,
    reloadLocals,
  } = useLocalSelection()
  const isOwner = user?.role === 'DUEÑO_PRINCIPAL' || user?.role === 'DUEÑO_SECUNDARIO'

  return (
    <header className="dashboard-header">
      <div className="header-leading">
        <MenuToggleButton
          className="desktop-sidebar-toggle"
          label={isSidebarCollapsed ? 'Expandir menú' : 'Colapsar menú'}
          isExpanded={!isSidebarCollapsed}
          isOpen={false}
          onClick={onToggleSidebar}
        />
        <MenuToggleButton
          className="mobile-sidebar-toggle"
          label={isMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
          isExpanded={isMenuOpen}
          isOpen={isMenuOpen}
          onClick={onToggleMobileMenu}
        />
        <div className="header-page-title">
          <p>{pageTitle}</p>
          <time dateTime={iso}>{date}</time>
        </div>
      </div>
      <div className="header-tools">
        <button
          className="header-notification-button"
          type="button"
          aria-label={`Notificaciones${unreadCount ? `, ${unreadCount} sin leer` : ''}`}
          aria-haspopup="dialog"
          aria-expanded={isNotificationDrawerOpen}
          onClick={() => setIsNotificationDrawerOpen(true)}
        >
          <span aria-hidden="true">♟</span>
          {unreadCount > 0 && <span className="header-notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
        </button>
        {isOwner && (
          <label className="header-local-selector">
            <span aria-hidden="true">⌖</span>
            <span className="sr-only">Local</span>
            <select
              value={selectedLocalId}
              onChange={(event) => setSelectedLocalId(event.target.value)}
              disabled={isLoadingLocals || Boolean(localsError)}
              aria-label="Local"
            >
              <option value="all">Todos los locales</option>
              {locals.map((local) => (
                <option key={local.id} value={local.id}>{local.name}</option>
              ))}
            </select>
          </label>
        )}
        {isOwner && localsError && (
          <button
            className="header-local-retry"
            type="button"
            onClick={() => void reloadLocals()}
            aria-label="Reintentar carga de locales"
            title={localsError}
          >
            Reintentar locales
          </button>
        )}
        <div className="header-colombia-time">
          <span aria-hidden="true">◷</span>
          <span>Hora de Colombia</span>
          <time dateTime={iso}>{time}</time>
        </div>
        <ThemeToggleButton />
      </div>
      {isNotificationDrawerOpen && (
        <NotificationDrawer onClose={() => setIsNotificationDrawerOpen(false)} />
      )}
    </header>
  )
}
