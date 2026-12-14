import { describe, expect, it } from 'vitest'
import type { AuthUser } from '../../../shared/types/auth'
import type { ManagedUser } from '../types'
import {
  canAssignModules,
  canChangeManagedUserStatus,
  canCreateUserRole,
  canEditManagedUser,
  canManageUsers,
  canViewAudit,
} from './userAccess'

const principal: AuthUser = {
  id: 'principal',
  name: 'Dueño Principal',
  documentNumber: '100',
  role: 'DUEÑO_PRINCIPAL',
  enabledModules: ['identity', 'audit'],
}

const secondary: AuthUser = {
  ...principal,
  id: 'secondary',
  role: 'DUEÑO_SECUNDARIO',
  enabledModules: ['catalog'],
}

const manager: AuthUser = {
  ...principal,
  id: 'manager',
  role: 'ENCARGADO',
  enabledModules: ['identity', 'audit'],
}

const secondaryRecord: ManagedUser = {
  id: 'secondary-record',
  firstName: 'Dueño',
  lastName: 'Secundario',
  documentNumber: '200',
  email: 'secondary@example.com',
  role: 'DUEÑO_SECUNDARIO',
  enabledModules: ['catalog'],
  assignedStore: null,
  status: 'active',
}

const managerRecord: ManagedUser = {
  ...secondaryRecord,
  id: 'manager-record',
  role: 'ENCARGADO',
}

const principalRecord: ManagedUser = {
  ...secondaryRecord,
  id: 'principal',
  role: 'DUEÑO_PRINCIPAL',
}

describe('user access rules', () => {
  it('lets a secondary owner manage users only when the principal grants RF-1', () => {
    expect(canManageUsers(secondary)).toBe(false)
    expect(canManageUsers({ ...secondary, enabledModules: ['identity'] })).toBe(true)
    expect(canCreateUserRole(secondary, 'ENCARGADO')).toBe(false)
    expect(canCreateUserRole(
      { ...secondary, enabledModules: ['identity'] },
      'ENCARGADO',
    )).toBe(true)
    expect(canCreateUserRole(
      { ...secondary, enabledModules: ['identity'] },
      'DUEÑO_SECUNDARIO',
    )).toBe(false)
  })

  it('allows only the principal owner to assign modules to other secondary owners', () => {
    expect(canAssignModules(principal, secondaryRecord)).toBe(true)
    expect(canAssignModules(
      { ...secondary, enabledModules: ['identity'] },
      secondaryRecord,
    )).toBe(false)
    expect(canAssignModules(secondary, secondaryRecord)).toBe(false)
    expect(canAssignModules(principal, {
      ...secondaryRecord,
      id: principal.id,
    })).toBe(false)
    expect(canAssignModules({ ...secondary, enabledModules: ['identity'] }, {
      ...secondaryRecord,
      id: 'secondary',
    })).toBe(false)
    expect(canAssignModules(principal, managerRecord)).toBe(false)
    expect(canAssignModules(principal, principalRecord)).toBe(false)
  })

  it('allows authorized owners to edit other users but protects the principal profile', () => {
    const authorizedSecondary = { ...secondary, enabledModules: ['identity'] }
    const selfSecondary = { ...authorizedSecondary, id: secondaryRecord.id }

    expect(canEditManagedUser(principal, managerRecord)).toBe(true)
    expect(canEditManagedUser(principal, secondaryRecord)).toBe(true)
    expect(canEditManagedUser(principal, principalRecord)).toBe(true)
    expect(canEditManagedUser(authorizedSecondary, managerRecord)).toBe(true)
    expect(canEditManagedUser(authorizedSecondary, secondaryRecord)).toBe(true)
    expect(canEditManagedUser(selfSecondary, secondaryRecord)).toBe(true)
    expect(canEditManagedUser(secondary, managerRecord)).toBe(false)
    expect(canEditManagedUser(authorizedSecondary, principalRecord)).toBe(false)
    expect(canEditManagedUser(secondary, principalRecord)).toBe(false)
    expect(canEditManagedUser(manager, managerRecord)).toBe(false)
  })

  it('does not allow users to deactivate themselves or the principal profile', () => {
    expect(canChangeManagedUserStatus(principal, secondaryRecord)).toBe(true)
    expect(canChangeManagedUserStatus(principal, principalRecord)).toBe(false)
    expect(canChangeManagedUserStatus({ ...secondary, enabledModules: ['identity'] }, {
      ...secondaryRecord,
      id: secondary.id,
    })).toBe(false)
    expect(canChangeManagedUserStatus(secondary, managerRecord)).toBe(false)
  })

  it('never gives managers access to user management or audit logs', () => {
    expect(canManageUsers(manager)).toBe(false)
    expect(canViewAudit(manager)).toBe(false)
    expect(canViewAudit(secondary)).toBe(false)
    expect(canViewAudit({ ...secondary, enabledModules: ['audit'] })).toBe(true)
    expect(canViewAudit(principal)).toBe(true)
    expect(canViewAudit({ ...principal, enabledModules: [] })).toBe(true)
  })
})
