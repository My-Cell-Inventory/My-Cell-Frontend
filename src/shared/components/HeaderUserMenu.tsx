import type { AuthRole } from '../types/auth'

interface HeaderUserMenuProps {
  name: string
  role: AuthRole
  isLoggingOut: boolean
  onLogout: () => void
}

function getRoleLabel(role: AuthRole) {
  if (role === 'ENCARGADO') return 'Encargado'
  return role === 'DUEÑO_SECUNDARIO' ? 'Dueño secundario' : 'Dueño principal'
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase() ?? '')
    .join('')
}

export function HeaderUserMenu({
  name,
  role,
  isLoggingOut,
  onLogout,
}: HeaderUserMenuProps) {
  return (
    <div className="sidebar-user">
      <span className="sidebar-user-avatar" aria-hidden="true">{getInitials(name)}</span>
      <div className="sidebar-user-copy">
        <strong>{name}</strong>
        <small>{getRoleLabel(role)}</small>
      </div>
      <button
        className="sidebar-logout-button"
        type="button"
        aria-label={isLoggingOut ? 'Cerrando sesión' : 'Cerrar sesión'}
        title="Cerrar sesión"
        disabled={isLoggingOut}
        onClick={onLogout}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
          <path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M10 16l4-4-4-4m4 4H3" />
        </svg>
      </button>
    </div>
  )
}
