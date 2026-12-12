import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../shared/hooks/useAuth'
import { Toast } from '../../features/identity/components/LoginComponents'
import { useLogout } from '../../features/identity/hooks/useLogout'
import { DrawerMobile } from '../../shared/layout/DrawerMobile'
import { Header } from '../../shared/layout/Header'
import { Sidebar } from '../../shared/layout/Sidebar'
import { EmptyState } from '../../shared/layout/EmptyState'
import { getNavigationModuleByPath, getQuickActions } from '../../shared/layout/navigationConfig'
import { LocalSelectionProvider } from '../../shared/contexts/LocalSelectionProvider'
import { NotificationProvider } from '../../shared/notifications/NotificationContext'

interface DashboardLocationState {
  welcome?: string
}

export function DashboardLayout() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { endSession, isLoggingOut } = useLogout()
  const location = useLocation()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const locationState = location.state as DashboardLocationState | null
  const welcome = locationState?.welcome ?? ''

  useEffect(() => {
    if (!welcome) return

    const timeout = window.setTimeout(
      () => navigate(location.pathname, { replace: true, state: null }),
      3500,
    )
    return () => window.clearTimeout(timeout)
  }, [location.pathname, navigate, welcome])

  if (!user) return null
  const activeModule = getNavigationModuleByPath(location.pathname)
  const pageTitle = user.role === 'ENCARGADO'
    ? activeModule?.managerLabel ?? activeModule?.label ?? 'Inicio'
    : activeModule?.label ?? 'Inicio'

  return (
    <LocalSelectionProvider enabled={user.role !== 'ENCARGADO'}>
      <NotificationProvider>
        <div className="dashboard-page">
          {welcome && <Toast message={welcome} variant="success" />}
          <div className={`dashboard-shell${isSidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
            <DrawerMobile
              isOpen={isMobileMenuOpen}
              onClose={() => setIsMobileMenuOpen(false)}
            >
              <Sidebar
                user={user}
                isCollapsed={isSidebarCollapsed}
                isLoggingOut={isLoggingOut}
                onLogout={() => void endSession('manual')}
                onNavigate={() => setIsMobileMenuOpen(false)}
              />
            </DrawerMobile>
            <main className="dashboard-main">
              <Header
                pageTitle={pageTitle}
                onToggleSidebar={() => setIsSidebarCollapsed((isCollapsed) => !isCollapsed)}
                onToggleMobileMenu={() => setIsMobileMenuOpen((isOpen) => !isOpen)}
                isSidebarCollapsed={isSidebarCollapsed}
                isMenuOpen={isMobileMenuOpen}
              />
              <Outlet />
            </main>
          </div>
        </div>
      </NotificationProvider>
    </LocalSelectionProvider>
  )
}

export function DashboardPage() {
  const { user } = useAuth()
  if (!user) return null
  const quickActions = getQuickActions(user)

  return (
    <section className="dashboard-content" aria-labelledby="quick-actions-title">
      <h1 id="quick-actions-title">Accesos rápidos</h1>
      {quickActions.length > 0
        ? (
          <div className="quick-action-grid">
            {quickActions.map((action) => {
              const target = user.role === 'ENCARGADO'
                ? action.managerPath
                : action.ownerPath
              if (!target) return null

              return (
                <Link
                  className={`quick-action-card tone-${action.tone}`}
                  key={action.key}
                  to={target}
                >
                  <span className="quick-action-icon" aria-hidden="true">{action.icon}</span>
                  <span>{action.label}</span>
                </Link>
              )
            })}
          </div>
        )
        : <EmptyState message="No tienes acciones rápidas disponibles" />}
    </section>
  )
}
