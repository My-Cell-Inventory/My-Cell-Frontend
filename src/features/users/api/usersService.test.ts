import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getManagedUserModules,
  updateManagedUserModules,
} from './usersService'

describe('managed user modules service', () => {
  beforeEach(() => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, String(value)),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    })
    vi.stubGlobal('window', { setTimeout: globalThis.setTimeout })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('persists demo module changes for later user sessions', async () => {
    const updatedModules = ['sales', 'cash', 'audit']

    await updateManagedUserModules('demo-owner-secondary', updatedModules)

    await expect(getManagedUserModules('demo-owner-secondary')).resolves.toMatchObject({
      user: { role: 'DUEÑO_SECUNDARIO' },
      modules: updatedModules,
    })
    expect(JSON.parse(localStorage.getItem('mycell_demo_account_modules') ?? '{}')[
      'demo-owner-secondary'
    ]).toEqual(updatedModules)
  })

  it('rejects module assignment for non-secondary users', async () => {
    await expect(getManagedUserModules('demo-manager')).rejects.toMatchObject({
      name: 'UsersServiceError',
      status: 403,
    })
  })
})
