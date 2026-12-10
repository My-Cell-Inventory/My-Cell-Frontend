import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  assignLocalManager,
  createLocal,
  createSeller,
  listLocals,
  listSellers,
  updateLocal,
} from './localesService'

describe('locales service', () => {
  beforeEach(() => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, String(value)),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    })
    vi.stubGlobal('window', {
      setTimeout: (callback: () => void) => {
        callback()
        return 0
      },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lists seeded demo locations and active seller totals', async () => {
    const [locals, sellers] = await Promise.all([listLocals(), listSellers()])
    const activeSellersByLocal = sellers.reduce<Record<string, number>>((counts, seller) => {
      if (seller.status === 'active') counts[seller.localId] = (counts[seller.localId] ?? 0) + 1
      return counts
    }, {})

    expect(locals).toHaveLength(2)
    expect(activeSellersByLocal['demo-local-centro']).toBe(2)
    expect(activeSellersByLocal['demo-local-unicentro']).toBe(2)
  })

  it('creates a local and persists edits in demo mode', async () => {
    const created = await createLocal({
      name: 'Local Chapinero',
      address: 'Carrera 13, Bogotá',
    })

    const updated = await updateLocal(created.id, {
      name: 'Local Chapinero Norte',
      address: 'Calle 72, Bogotá',
    })

    await expect(listLocals()).resolves.toContainEqual(updated)
  })

  it('assigns an active manager and creates a seller for that location', async () => {
    const local = await createLocal({
      name: 'Local de prueba',
      address: 'Calle 10',
    })
    localStorage.setItem('mycell_demo_users', JSON.stringify([{
      id: 'manager-free',
      firstName: 'Encargado',
      lastName: 'Disponible',
      documentNumber: '99999999',
      email: 'manager@example.com',
      role: 'ENCARGADO',
      enabledModules: [],
      assignedStore: null,
      status: 'active',
    }]))
    const assigned = await assignLocalManager(local, 'manager-free', 'Encargado Disponible')
    const seller = await createSeller({ name: 'Nuevo vendedor', localId: local.id })

    expect(assigned.managerId).toBe('manager-free')
    expect(seller.localId).toBe(local.id)
    await expect(listSellers()).resolves.toContainEqual(seller)
  })
})
