import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { useAuth } from '../../shared/hooks/useAuth'
import { routes } from '../../shared/constants/routes'
import { LoginScreen } from '../../features/identity'
import { OwnerLayout } from '../layouts/OwnerLayout'
import { ManagerLayout } from '../layouts/ManagerLayout'
import { DashboardPage } from '../pages/DashboardPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { FeaturePlaceholder } from '../../shared/components/FeaturePlaceholder'
import { NotificationsPage } from '../../features/audit/screens/NotificationsPage'
import { PasswordRecoveryScreen } from '../../features/auth/recovery'

function AuthGuard() {
  const { user } = useAuth()
  if (!user) return <Navigate to={routes.auth.login} replace />
  return <Outlet />
}

function RoleGuard({ role }: { role: 'owner' | 'manager' }) {
  const { user } = useAuth()
  if (!user) return <Navigate to={routes.auth.login} replace />
  const allowed = role === 'owner'
    ? user.role === 'DUEÑO_PRINCIPAL' || user.role === 'DUEÑO_SECUNDARIO'
    : user.role === 'ENCARGADO'
  return allowed ? <Outlet /> : <Navigate to={user.role === 'ENCARGADO' ? routes.manager.root : routes.owner.root} replace />
}

function Placeholder({ title, description }: { title: string; description: string }) {
  return <FeaturePlaceholder title={title} description={description} />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to={routes.auth.login} replace />} />
      <Route path="/auth/login" element={<LoginScreen />} />
      <Route path={routes.auth.passwordRecovery} element={<PasswordRecoveryScreen />} />
      <Route element={<AuthGuard />}>
        <Route element={<RoleGuard role="owner" />}>
          <Route path="/owner" element={<OwnerLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="identity/*" element={<Placeholder title="Usuarios y roles" description="Gestion de usuarios, roles y modulos habilitados." />} />
            <Route path="stores/*" element={<Placeholder title="Locales y vendedores" description="Administracion de locales y vendedores." />} />
            <Route path="catalog/*" element={<Placeholder title="Catalogo" description="Productos, categorias, precios y pendientes." />} />
            <Route path="inventory/*" element={<Placeholder title="Inventario" description="Entradas, carga CSV, kardex y stock por local." />} />
            <Route path="sales/*" element={<Placeholder title="Ventas" description="Registro de ventas, detalle y cierres." />} />
            <Route path="cash/*" element={<Placeholder title="Caja" description="Movimientos de caja e historial de cierres." />} />
            <Route path="after-sales/*" element={<Placeholder title="Cambios y garantias" description="Posventa, cambios y garantias." />} />
            <Route path="stock-control/*" element={<Placeholder title="Control de stock" description="Dañados, faltantes y conteos fisicos." />} />
            <Route path="reports/*" element={<Placeholder title="Reportes" description="Reportes operativos y exportacion CSV." />} />
            <Route path="audit/*" element={<Placeholder title="Auditoria" description="Bitacora y configuracion SMTP." />} />
          </Route>
        </Route>
        <Route element={<RoleGuard role="manager" />}>
          <Route path="/manager" element={<ManagerLayout />}>
            <Route index element={<Navigate to="sales" replace />} />
            <Route path="catalog" element={<Placeholder title="Catalogo" description="Productos disponibles para venta." />} />
            <Route path="sales/*" element={<Placeholder title="Ventas" description="Nueva venta y ventas del dia." />} />
            <Route path="cash/*" element={<Placeholder title="Caja" description="Caja del dia y cierre." />} />
            <Route path="after-sales/*" element={<Placeholder title="Cambios y garantias" description="Registro de cambios y garantias." />} />
            <Route path="stock-control/*" element={<Placeholder title="Control de stock" description="Registro de dañados y resultado de conteos." />} />
            <Route path="reports/*" element={<Placeholder title="Reporte del dia" description="Ventas y caja del local." />} />
          </Route>
        </Route>
        <Route path="/notifications" element={<NotificationsPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
