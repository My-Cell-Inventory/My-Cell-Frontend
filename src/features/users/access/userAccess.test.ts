import { describe, expect, it } from 'vitest'
import type { AuthUser } from '../../../shared/types/auth'
import type { ManagedUser } from '../types'
import {
  canAssignModules,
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

  it('allows only the principal to assign secondary-owner modules', () => {
    expect(canAssignModules(principal, secondaryRecord)).toBe(true)
    expect(canAssignModules(
      { ...secondary, enabledModules: ['identity'] },
      secondaryRecord,
    )).toBe(false)
    expect(canAssignModules(principal, managerRecord)).toBe(false)
    expect(canEditManagedUser(principal, managerRecord)).toBe(true)
    expect(canEditManagedUser(secondary, managerRecord)).toBe(false)
    expect(canEditManagedUser(principal, {
      ...secondaryRecord,
      role: 'DUEÑO_PRINCIPAL',
    })).toBe(false)
  })

  it('never gives managers access to user management or audit logs', () => {
    expect(canManageUsers(manager)).toBe(false)
    expect(canViewAudit(manager)).toBe(false)
    expect(canViewAudit(secondary)).toBe(false)
    expect(canViewAudit({ ...secondary, enabledModules: ['audit'] })).toBe(true)
    expect(canViewAudit(principal)).toBe(true)
  })
})
