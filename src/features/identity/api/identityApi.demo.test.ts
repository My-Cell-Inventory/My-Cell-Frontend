import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('demo identity login', () => {
  let storage: Map<string, string>

  beforeEach(() => {
    vi.resetModules()
    storage = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, String(value)),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear(),
    })
    vi.stubGlobal('window', {
      setTimeout: (callback: () => void) => {
        callback()
        return 0
      },
    })
    vi.doMock('../demo/isDemoAuthEnabled', () => ({
      isDemoAuthEnabled: true,
    }))
  })

  afterEach(() => {
    vi.doUnmock('../demo/isDemoAuthEnabled')
    vi.unstubAllGlobals()
  })

  it('accepts the active Encargado demo account credentials', async () => {
    const { identityApi } = await import('./identityApi')

    await expect(identityApi.login({
      numeroDocumento: '1032456789',
      contrasena: 'demo1234',
    })).resolves.toMatchObject({
      usuario: {
        documentNumber: '1032456789',
        role: 'ENCARGADO',
        assignedStoreId: 'demo-local-centro',
      },
    })
  })

  it('explains when a demo account was deactivated instead of reporting bad credentials', async () => {
    storage.set('mycell_demo_users', JSON.stringify([{
      id: 'demo-manager',
      firstName: 'Laura',
      lastName: 'Gómez Patiño',
      documentNumber: '1032456789',
      email: 'laura.gomez@mycell.co',
      role: 'ENCARGADO',
      enabledModules: ['sales', 'cash'],
      assignedStore: 'Local Centro',
      status: 'inactive',
    }]))
    const { identityApi } = await import('./identityApi')

    await expect(identityApi.login({
      numeroDocumento: '1032456789',
      contrasena: 'demo1234',
    })).rejects.toMatchObject({
      status: 403,
      message: 'La cuenta está desactivada. Pide al Dueño Principal que la reactive.',
    })
  })
})
