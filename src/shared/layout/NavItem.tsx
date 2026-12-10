import { NavLink } from 'react-router-dom'
import type { NavigationItem } from './navigationConfig'

export function NavItem({ item, onNavigate }: {
  item: NavigationItem
  onNavigate: () => void
}) {
  return (
    <NavLink
      className={({ isActive }) => `sidebar-nav-item${isActive ? ' active' : ''}`}
      to={item.path}
      aria-label={item.label}
      title={item.label}
      onClick={onNavigate}
    >
      <span className="sidebar-nav-icon" aria-hidden="true">{item.icon}</span>
      <span>{item.label}</span>
    </NavLink>
  )
}
