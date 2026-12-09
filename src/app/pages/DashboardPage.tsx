import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../shared/hooks/useAuth'
import { Toast } from '../../features/identity/components/LoginComponents'
import { useLogout } from '../../features/identity/hooks/useLogout'
import { DrawerMobile } from '../../shared/layout/DrawerMobile'
import { Header } from '../../shared/layout/Header'
import { Sidebar } from '../../shared/layout/Sidebar'
import { getQuickActions } from '../../shared/layout/navigationConfig'

interface DashboardLocationState {
  welcome?: string
}

export function DashboardPage() {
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
  const quickActions = getQuickActions(user)

  return (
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
            onToggleSidebar={() => setIsSidebarCollapsed((isCollapsed) => !isCollapsed)}
            onToggleMobileMenu={() => setIsMobileMenuOpen((isOpen) => !isOpen)}
            isSidebarCollapsed={isSidebarCollapsed}
            isMenuOpen={isMobileMenuOpen}
          />
          <section className="dashboard-content" aria-labelledby="quick-actions-title">
            <h1 id="quick-actions-title">Accesos rápidos</h1>
            {quickActions.length > 0 && (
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
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      <span className="quick-action-icon" aria-hidden="true">{action.icon}</span>
                      <span>{action.label}</span>
                    </Link>
                  )
                })}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  )
}
