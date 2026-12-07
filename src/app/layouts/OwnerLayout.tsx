import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../../shared/hooks/useAuth'
import { identityApi } from '../../features/identity/api/identityApi'
import { modules } from '../../shared/constants/modules'
import { routes } from '../../shared/constants/routes'

export function OwnerLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  if (!user || (user.role !== 'DUEÑO_PRINCIPAL' && user.role !== 'DUEÑO_SECUNDARIO')) {
    return null
  }

  const onLogout = async () => {
    try { await identityApi.logout() } catch { /* The local session is still cleared. */ }
    logout()
    navigate(routes.auth.login)
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink className="sidebar-brand" to={routes.owner.root} aria-label="Inicio">
          <span className="brand-mark small">MY</span>
          <span><strong>MY CELL</strong><small>Tecnologia</small></span>
        </NavLink>
        <nav className="sidebar-nav" aria-label="Menu principal">
          {modules
            .filter((module) => module.roles.includes('owner') && user.enabledModules.includes(module.key))
            .map((module) => (
              <NavLink
                key={module.key}
                to={module.route}
                className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              >
                {module.label}
              </NavLink>
            ))}
        </nav>
        <button className="logout-button" type="button" onClick={onLogout}>Cerrar sesion</button>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div>
            <span className="status-dot" /> Sistema operativo
          </div>
          <NavLink to={routes.notifications} className="notification-button" aria-label="Notificaciones">
            <span aria-hidden="true">Bell</span><b>3</b>
          </NavLink>
          <div className="user-chip"><span>{user.name.slice(0, 1)}</span><div><strong>{user.name}</strong><small>Propietario</small></div></div>
        </header>
        <div className="content"><Outlet /></div>
      </main>
    </div>
  )
}
