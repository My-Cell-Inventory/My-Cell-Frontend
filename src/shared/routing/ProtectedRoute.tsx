import { useEffect, useRef } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { AuthRole } from '../types/auth'
import { routes } from '../constants/routes'
import { useAuth } from '../hooks/useAuth'
import { AccessDeniedPage } from './AccessDeniedPage'
import { getNavigationModuleByPath } from '../layout/navigationConfig'

interface ProtectedRouteProps {
  allowedRoles: readonly AuthRole[]
  requireModule?: boolean
}

export function ProtectedRoute({ allowedRoles, requireModule = false }: ProtectedRouteProps) {
  const { user, apiAccessDenied, clearApiAccessDenied } = useAuth()
  const location = useLocation()
  const module = requireModule ? getNavigationModuleByPath(location.pathname) : undefined
  const deniedByRole = Boolean(user && !allowedRoles.includes(user.role))
  const deniedByModule = requireModule && (
    !module
    || (user?.role !== 'DUEÑO_PRINCIPAL' && !user?.enabledModules.includes(module.key))
  )
  const denied = deniedByRole || deniedByModule
  const deniedAttempt = user && denied
    ? `${location.pathname}:${user.role}:${module?.key ?? ''}`
    : null
  const loggedAttemptRef = useRef<string | null>(null)

  useEffect(() => {
    clearApiAccessDenied()
  }, [clearApiAccessDenied, location.pathname])

  useEffect(() => {
    if (!deniedAttempt) {
      loggedAttemptRef.current = null
      return
    }

    if (loggedAttemptRef.current !== deniedAttempt && user) {
      console.warn('[MY CELL] Acceso a ruta no autorizada', {
        path: location.pathname,
        role: user.role,
        module: module?.key,
      })
      loggedAttemptRef.current = deniedAttempt
    }
  }, [deniedAttempt, location.pathname, module?.key, user])

  if (!user) return <Navigate to={routes.auth.login} replace />
  if (apiAccessDenied) return <AccessDeniedPage />
  if (denied) return <AccessDeniedPage />

  return <Outlet />
}
