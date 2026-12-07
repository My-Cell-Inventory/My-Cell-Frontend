import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../../shared/hooks/useAuth'
import { identityApi } from '../../features/identity/api/identityApi'
import { routes } from '../../shared/constants/routes'

export function ManagerLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  if (!user || user.role !== 'ENCARGADO') return null

  const onLogout = async () => {
    try { await identityApi.logout() } catch { /* The local session is still cleared. */ }
    logout()
    navigate(routes.auth.login)
  }

  const tabs = [
    ['Ventas', routes.manager.sales],
    ['Caja', routes.manager.cash],
    ['Garantias', routes.manager.afterSales],
    ['Dañados', routes.manager.stockControl],
  ]

  return (
    <div className="manager-shell">
      <header className="manager-topbar">
        <div><span className="brand-mark small">MY</span><strong>My Cell</strong></div>
        <button type="button" onClick={onLogout}>Salir</button>
      </header>
      <main className="manager-content"><Outlet /></main>
      <nav className="bottom-tabs" aria-label="Navegacion principal">
        {tabs.map(([label, route]) => (
          <NavLink key={route} to={route} className={({ isActive }) => isActive ? 'active' : ''}>{label}</NavLink>
        ))}
        <NavLink to={routes.notifications} className={({ isActive }) => isActive ? 'active' : ''}>Avisos</NavLink>
      </nav>
    </div>
  )
}
