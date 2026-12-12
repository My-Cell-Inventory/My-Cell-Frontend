import { Link, NavLink, useLocation } from 'react-router-dom'
import type { AuthUser } from '../types/auth'
import { HeaderUserMenu } from '../components/HeaderUserMenu'
import { routes } from '../constants/routes'
import { EmptyState } from './EmptyState'
import { NavItem } from './NavItem'
import { getNavigationItems } from './navigationConfig'
import { useNotifications } from '../notifications/useNotifications'

interface SidebarProps {
  user: AuthUser
  isCollapsed: boolean
  isLoggingOut: boolean
  onLogout: () => void
  onNavigate: () => void
}

export function Sidebar({ user, isCollapsed, isLoggingOut, onLogout, onNavigate }: SidebarProps) {
  const items = getNavigationItems(user)
  const { unreadCount } = useNotifications()
  const location = useLocation()
  const homePath = user.role === 'ENCARGADO' ? routes.manager.root : routes.owner.root
  const sectionName = user.role === 'ENCARGADO'
    ? 'OPERACIÓN DEL LOCAL'
    : user.role === 'DUEÑO_SECUNDARIO'
      ? 'MIS MÓDULOS'
      : 'ADMINISTRACIÓN'

  return (
    <aside
      className={`dashboard-sidebar${isCollapsed ? ' is-collapsed' : ''}`}
      id="primary-sidebar"
    >
      <div className="sidebar-brand-row">
        <Link className="dashboard-brand" to={homePath} aria-label="MY CELL" title="MY CELL">
          <img src="/mycell-mark.png" alt="" />
          <span className="sidebar-brand-copy">
            <strong>MY CELL</strong>
            <small>TECNOLOGÍA</small>
          </span>
        </Link>
        <button
          className="sidebar-close-button"
          type="button"
          aria-label="Cerrar menú"
          title="Cerrar menú"
          onClick={onNavigate}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <nav className="dashboard-sidebar-nav" aria-label="Navegación principal">
        <p className="sidebar-section-label">{sectionName}</p>
        <NavLink
          className={`sidebar-nav-item${location.pathname === homePath ? ' active' : ''}`}
          to={homePath}
          end
          aria-label="Inicio"
          title="Inicio"
          onClick={onNavigate}
        >
          <span className="sidebar-nav-icon" aria-hidden="true">⌂</span>
          <span>Inicio</span>
        </NavLink>
        {items.length > 0
          ? items.map((item) => (
            <NavItem
              key={item.key}
              item={item}
              onNavigate={onNavigate}
              badgeCount={item.key === 'audit' ? unreadCount : 0}
            />
          ))
          : <EmptyState message="No tienes módulos habilitados" />}
      </nav>
      {user.role === 'DUEÑO_SECUNDARIO' && items.length > 0 && (
        <div className="sidebar-access-note" role="note">
          <strong><span aria-hidden="true">⌑</span> Acceso limitado</strong>
          <p>
            Tienes habilitados {items.map((item) => item.label).join(', ')}.
            {' '}Los demás módulos los asigna el Dueño Principal.
          </p>
        </div>
      )}
      <HeaderUserMenu
        name={user.name}
        role={user.role}
        isLoggingOut={isLoggingOut}
        onLogout={onLogout}
      />
    </aside>
  )
}
