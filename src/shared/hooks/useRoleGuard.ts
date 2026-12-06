import { useAuth } from './useAuth'
import type { UserRole } from '../types/auth'

export function useRoleGuard(allowedRoles: UserRole[]) {
  const { user } = useAuth()
  return Boolean(user && allowedRoles.includes(user.role))
}
