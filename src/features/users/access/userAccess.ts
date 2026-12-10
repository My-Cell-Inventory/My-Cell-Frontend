import type { AuthUser } from '../../../shared/types/auth'
import type { ManagedUser } from '../types'

export function canManageUsers(user: AuthUser) {
  return user.role === 'DUEÑO_PRINCIPAL'
    || (user.role === 'DUEÑO_SECUNDARIO' && user.enabledModules.includes('identity'))
}

export function canCreateUserRole(
  actor: AuthUser,
  role: ManagedUser['role'],
) {
  if (!canManageUsers(actor) || role === 'DUEÑO_PRINCIPAL') return false
  return role !== 'DUEÑO_SECUNDARIO' || actor.role === 'DUEÑO_PRINCIPAL'
}

export function canEditManagedUser(actor: AuthUser, target: ManagedUser) {
  if (target.role === 'DUEÑO_PRINCIPAL') {
    return actor.role === 'DUEÑO_PRINCIPAL' && actor.id === target.id
  }
  return canManageUsers(actor)
}

export function canChangeManagedUserStatus(actor: AuthUser, target: ManagedUser) {
  return canManageUsers(actor)
    && target.role !== 'DUEÑO_PRINCIPAL'
    && actor.id !== target.id
}

export function canAssignModules(actor: AuthUser, target: ManagedUser) {
  const canManageModuleAssignments = actor.role === 'DUEÑO_PRINCIPAL'
    || (
      actor.role === 'DUEÑO_SECUNDARIO'
      && actor.enabledModules.includes('identity')
    )

  return canManageModuleAssignments
    && actor.id !== target.id
    && target.role === 'DUEÑO_SECUNDARIO'
}

export function canViewAudit(user: AuthUser) {
  return user.role !== 'ENCARGADO' && user.enabledModules.includes('audit')
}
