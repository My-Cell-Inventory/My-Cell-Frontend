import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { LoginScreen } from '../../features/identity'
import { routes } from '../../shared/constants/routes'
import { DashboardLayout, DashboardPage } from '../pages/DashboardPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { AccessDeniedPage } from '../../shared/routing/AccessDeniedPage'
import { ModulePage } from '../../shared/routing/ModulePage'
import { ProtectedRoute } from '../../shared/routing/ProtectedRoute'
import type { AuthRole } from '../../shared/types/auth'
import { UsersPermissionsScreen } from '../../features/users/screens/UsersPermissionsScreen'
import { AuditLogScreen } from '../../features/audit/screens/AuditLogScreen'
import { LocalesListScreen } from '../../features/locales/screens/LocalesListScreen'
import { ProductsScreen } from '../../features/productos/screens/ProductsScreen'
import { ManagerCatalogScreen } from '../../features/productos/screens/ManagerCatalogScreen'

const ManualEntryScreen = lazy(() => import(
  '../../features/inventario/screens/ManualEntryScreen'
).then((module) => ({ default: module.ManualEntryScreen })))
const SalesModuleScreen = lazy(() => import(
  '../../features/ventas/screens/SalesModuleScreen'
).then((module) => ({ default: module.SalesModuleScreen })))
const WithdrawalScreen = lazy(() => import(
  '../../features/caja/screens/WithdrawalScreen'
).then((module) => ({ default: module.WithdrawalScreen })))
const SaleSearchScreen = lazy(() => import(
  '../../features/postventa/screens/SaleSearchScreen'
).then((module) => ({ default: module.SaleSearchScreen })))
const DamagedScreen = lazy(() => import(
  '../../features/danados/screens/DamagedScreen'
).then((module) => ({ default: module.DamagedScreen })))
const ReportsScreen = lazy(() => import(
  '../../features/reportes/screens/ReportsScreen'
).then((module) => ({ default: module.ReportsScreen })))
const ProfitLossReportScreen = lazy(() => import(
  '../../features/reportes/screens/ProfitLossReportScreen'
).then((module) => ({ default: module.ProfitLossReportScreen })))
const DamagedBySellerScreen = lazy(() => import(
  '../../features/reportes/screens/DamagedBySellerScreen'
).then((module) => ({ default: module.DamagedBySellerScreen })))

function SalesRoute() {
  return (
    <Suspense fallback={<div className="inventory-loading-fallback" role="status">Cargando ventas…</div>}>
      <SalesModuleScreen />
    </Suspense>
  )
}

function CashRoute() {
  return (
    <Suspense fallback={<div className="inventory-loading-fallback" role="status">Cargando caja…</div>}>
      <WithdrawalScreen />
    </Suspense>
  )
}

function AfterSalesRoute() {
  return (
    <Suspense fallback={<div className="inventory-loading-fallback" role="status">Cargando cambios y garantías…</div>}>
      <SaleSearchScreen />
    </Suspense>
  )
}

function DamagedRoute() {
  return (
    <Suspense fallback={<div className="inventory-loading-fallback" role="status">Cargando productos dañados…</div>}>
      <DamagedScreen />
    </Suspense>
  )
}

function ReportsRoute() {
  return (
    <Suspense fallback={<div className="inventory-loading-fallback" role="status">Cargando reportes…</div>}>
      <ReportsScreen />
    </Suspense>
  )
}

function ProfitLossReportRoute() {
  return (
    <Suspense fallback={<div className="inventory-loading-fallback" role="status">Cargando ganancias y pérdidas…</div>}>
      <ProfitLossReportScreen />
    </Suspense>
  )
}

function DamagedBySellerReportRoute() {
  return (
    <Suspense fallback={<div className="inventory-loading-fallback" role="status">Cargando dañados por vendedor…</div>}>
      <DamagedBySellerScreen />
    </Suspense>
  )
}

const ownerRoles: readonly AuthRole[] = ['DUEÑO_PRINCIPAL', 'DUEÑO_SECUNDARIO']
const managerRoles: readonly AuthRole[] = ['ENCARGADO']

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to={routes.auth.login} replace />} />
      <Route path={routes.auth.login} element={<LoginScreen />} />
      <Route path={routes.accessDenied} element={<AccessDeniedPage />} />
      <Route element={<ProtectedRoute allowedRoles={ownerRoles} />}>
        <Route element={<DashboardLayout />}>
          <Route path={routes.owner.root} element={<DashboardPage />} />
          <Route element={<ProtectedRoute allowedRoles={ownerRoles} requireModule />} >
            <Route
              path={routes.owner.modules.identity}
              element={<UsersPermissionsScreen />}
            />
            <Route
              path={routes.owner.modules.stores}
              element={<LocalesListScreen />}
            />
            <Route
              path={routes.owner.modules.catalog}
              element={<ProductsScreen />}
            />
            <Route
              path={routes.owner.modules.inventory}
              element={(
                <Suspense fallback={<div className="inventory-loading-fallback" role="status">Cargando inventario…</div>}>
                  <ManualEntryScreen />
                </Suspense>
              )}
            />
            <Route path={routes.owner.modules.sales} element={<SalesRoute />} />
            <Route path={routes.owner.modules.cash} element={<CashRoute />} />
            <Route path={routes.owner.modules.afterSales} element={<AfterSalesRoute />} />
            <Route path={routes.owner.modules.stockControl} element={<DamagedRoute />} />
            <Route path={routes.owner.modules.reports} element={<ReportsRoute />} />
            <Route path={routes.owner.modules.profitLossReport} element={<ProfitLossReportRoute />} />
            <Route path={routes.owner.modules.damagedBySellerReport} element={<DamagedBySellerReportRoute />} />
            <Route
              path={routes.owner.userModules}
              element={<Navigate to={routes.owner.modules.identity} replace />}
            />
            <Route path={routes.owner.modules.audit} element={<AuditLogScreen />} />
            <Route path={`${routes.owner.root}/:module`} element={<ModulePage />} />
          </Route>
        </Route>
      </Route>
      <Route element={<ProtectedRoute allowedRoles={managerRoles} />}>
        <Route element={<DashboardLayout />}>
          <Route path={routes.manager.root} element={<DashboardPage />} />
          <Route element={<ProtectedRoute allowedRoles={managerRoles} requireModule />} >
            <Route
              path={routes.manager.modules.catalog}
              element={<ManagerCatalogScreen />}
            />
            <Route path={routes.manager.modules.sales} element={<SalesRoute />} />
            <Route path={routes.manager.modules.cash} element={<CashRoute />} />
            <Route path={routes.manager.modules.afterSales} element={<AfterSalesRoute />} />
            <Route path={routes.manager.modules.stockControl} element={<DamagedRoute />} />
            <Route path={`${routes.manager.root}/:module`} element={<ModulePage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
