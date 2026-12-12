import { lazy, Suspense } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../../shared/hooks/useAuth'
import { routes } from '../../../shared/constants/routes'
import { SalesActivityScreen } from './SalesActivityScreen'

const NewSaleScreen = lazy(() => import('./NewSaleScreen').then(
  (module) => ({ default: module.NewSaleScreen }),
))

type SalesView = 'new' | 'history' | 'daily' | 'search'

export function SalesModuleScreen() {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) return null

  const isManager = user.role === 'ENCARGADO'
  const basePath = isManager ? routes.manager.modules.sales : routes.owner.modules.sales
  const query = new URLSearchParams(location.search)
  const requestedView = query.get('view')
  const action = query.get('action')
  let view: SalesView = 'new'
  if (isManager) {
    if (requestedView === 'daily') view = 'daily'
    if (requestedView === 'history') view = 'history'
    if (requestedView === 'search' || action === 'search') view = 'search'
  } else {
    if (requestedView === 'history') view = 'history'
    if (requestedView === 'daily') view = 'daily'
    if (requestedView === 'search' || action === 'search') view = 'search'
  }

  const tabs = isManager
    ? [
      { key: 'new' as const, label: 'Nueva venta', path: basePath },
      { key: 'daily' as const, label: 'Ventas de hoy', path: `${basePath}?view=daily` },
      { key: 'history' as const, label: 'Consultar ventas', path: `${basePath}?view=history` },
      { key: 'search' as const, label: 'Buscar venta', path: `${basePath}?view=search` },
    ]
    : [
      { key: 'new' as const, label: 'Nueva venta', path: basePath },
      { key: 'daily' as const, label: 'Ventas de hoy', path: `${basePath}?view=daily` },
      { key: 'history' as const, label: 'Consultar ventas', path: `${basePath}?view=history` },
      { key: 'search' as const, label: 'Buscar venta', path: `${basePath}?view=search` },
    ]

  return (
    <div className="sales-module">
      <nav className="sales-module-tabs" aria-label="Sección de ventas">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            to={tab.path}
            className={view === tab.key ? 'is-active' : ''}
            aria-current={view === tab.key ? 'page' : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      {view === 'new' ? (
        <Suspense fallback={<div className="inventory-loading-fallback" role="status">Cargando ventas…</div>}>
          <NewSaleScreen />
        </Suspense>
      ) : (
        <SalesActivityScreen mode={view} />
      )}
    </div>
  )
}
