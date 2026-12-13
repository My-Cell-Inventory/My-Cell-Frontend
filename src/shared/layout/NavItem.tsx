import { NavLink } from 'react-router-dom'
import type { NavigationItem } from './navigationConfig'

export function NavItem({ item, onNavigate, badgeCount = 0 }: {
  item: NavigationItem
  onNavigate: () => void
  badgeCount?: number
}) {
  return (
    <NavLink
      className={({ isActive }) => `sidebar-nav-item${isActive ? ' active' : ''}`}
      to={item.path}
      aria-label={badgeCount ? `${item.label}, ${badgeCount} sin leer` : item.label}
      title={item.label}
      onClick={onNavigate}
    >
      <span className="sidebar-nav-icon" aria-hidden="true">{item.icon}</span>
      <span className="sidebar-nav-label">{item.label}</span>
      {badgeCount > 0 && <span className="sidebar-nav-badge">{badgeCount > 99 ? '99+' : badgeCount}</span>}
    </NavLink>
  )
}
