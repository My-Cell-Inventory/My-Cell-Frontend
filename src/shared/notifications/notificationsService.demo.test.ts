import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('notifications service demo', () => {
  beforeEach(() => {
    vi.resetModules()
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, String(value)),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    })
    vi.doMock('../services/http', () => ({ http: {} }))
    vi.doMock('../../features/identity/demo/isDemoAuthEnabled', () => ({
      isDemoAuthEnabled: true,
    }))
  })

  afterEach(() => {
    vi.doUnmock('../services/http')
    vi.doUnmock('../../features/identity/demo/isDemoAuthEnabled')
    vi.unstubAllGlobals()
  })

  it('creates local system notifications and marks them all read atomically', async () => {
    const {
      createDemoSystemNotification,
      listNotifications,
      markNotificationsAsRead,
    } = await import('./notificationsService')
    const created = createDemoSystemNotification({
      type: 'caja',
      message: 'Diferencia en Local Centro',
      store: 'Local Centro',
      storeId: 'local-1',
    })

    await markNotificationsAsRead([created.id])

    await expect(listNotifications()).resolves.toContainEqual({
      ...created,
      read: true,
    })
  })

  it('does not duplicate unread low-stock alerts for the same product and local', async () => {
    const { createDemoSystemNotification } = await import('./notificationsService')
    const first = createDemoSystemNotification({
      type: 'stock',
      message: 'Stock bajo: Funda (Local Centro)',
      store: 'Local Centro',
      storeId: 'local-1',
    })
    const repeated = createDemoSystemNotification({
      type: 'stock',
      message: 'Stock bajo: Funda (Local Centro)',
      store: 'Local Centro',
      storeId: 'local-1',
    })

    expect(repeated.id).toBe(first.id)
  })
})
