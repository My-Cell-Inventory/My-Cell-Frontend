import { describe, expect, it } from 'vitest'
import type { AuthUser } from '../types/auth'
import {
  getNavigationItems,
  getNavigationModuleByPath,
  getQuickActions,
} from './navigationConfig'
import { routes } from '../constants/routes'

function createUser(role: AuthUser['role'], enabledModules: string[]): AuthUser {
  return {
    id: 'test-user',
    name: 'Usuario de prueba',
    documentNumber: '12345678',
    role,
    enabledModules,
  }
}

describe('navigation configuration', () => {
  it('limits manager navigation and quick actions to enabled modules', () => {
    const manager = createUser('ENCARGADO', [
      'catalog',
      'sales',
      'cash',
      'after-sales',
      'stock-control',
    ])

    expect(getNavigationItems(manager).map((item) => item.key)).toEqual([
      'catalog',
      'sales',
      'cash',
      'after-sales',
      'stock-control',
    ])
    expect(getQuickActions(manager)).toHaveLength(6)
    expect(getQuickActions(manager).some((action) => action.module === 'inventory')).toBe(false)
  })

  it('limits a secondary owner to actions and sections from their modules', () => {
    const secondaryOwner = createUser('DUEÑO_SECUNDARIO', ['catalog', 'inventory'])

    expect(getNavigationItems(secondaryOwner).map((item) => item.key)).toEqual([
      'catalog',
      'inventory',
    ])
    expect(getQuickActions(secondaryOwner).map((action) => action.key)).toEqual([
      'register-stock',
      'view-catalog',
    ])
  })

  it('always grants the principal owner every module', () => {
    const user = createUser('DUEÑO_PRINCIPAL', [])

    expect(getNavigationItems(user).map((item) => item.key)).toEqual([
      'identity',
      'stores',
      'catalog',
      'inventory',
      'sales',
      'cash',
      'after-sales',
      'stock-control',
      'reports',
      'audit',
    ])
    expect(getQuickActions(user).length).toBeGreaterThan(0)
  })

  it('only exposes quick actions whose module is present in the sidebar', () => {
    const owner = createUser('DUEÑO_PRINCIPAL', ['sales', 'cash'])
    const sidebarModules = getNavigationItems(owner).map((item) => item.key)

    expect(getQuickActions(owner).every((action) => sidebarModules.includes(action.module))).toBe(true)
    expect(getQuickActions(owner).some((action) => action.key === 'search-sale')).toBe(false)
  })

  it('protects nested module-permission paths with the identity module', () => {
    expect(getNavigationModuleByPath(
      routes.owner.userModules.replace(':userId', 'demo-owner-secondary'),
    )?.key).toBe('identity')
    expect(getNavigationModuleByPath('/owner/reports/user/modules')).toBeUndefined()
  })

  it('maps report subroutes to the reports permission', () => {
    expect(getNavigationModuleByPath('/owner/reports/profit-loss')?.key).toBe('reports')
    expect(getNavigationModuleByPath('/owner/reports/damaged-by-seller')?.key).toBe('reports')
  })
})
