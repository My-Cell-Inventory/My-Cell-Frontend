import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('damaged product demo registration', () => {
  beforeEach(() => {
    vi.resetModules()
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
    vi.doMock('../../identity/demo/isDemoAuthEnabled', () => ({
      isDemoAuthEnabled: true,
    }))
  })

  afterEach(() => {
    vi.doUnmock('../../identity/demo/isDemoAuthEnabled')
    vi.unstubAllGlobals()
  })

  const request = {
    localId: 'demo-local-centro',
    localName: 'Local Centro',
    productId: 'demo-product-1',
    productName: 'Funda iPhone 14 negra',
    sellerId: 'demo-seller-kevin',
    sellerName: 'Kevin Arango',
    quantity: 2,
    date: '2026-12-12',
    observation: 'Caja golpeada durante el traslado',
  }

  it('records damaged items, removes the same quantity from local stock and lists the report', async () => {
    const { registerDamagedProduct, listDamagedRecords } = await import('./danadosService')
    const { listProducts } = await import('../../productos/api/productosService')

    await expect(listProducts('demo-local-centro')).resolves.toContainEqual(
      expect.objectContaining({
        id: 'demo-product-1',
        stockByLocal: expect.objectContaining({ 'demo-local-centro': 24 }),
      }),
    )
    const record = await registerDamagedProduct(request)

    expect(record).toMatchObject({
      productName: 'Funda iPhone 14 negra',
      quantity: 2,
      sellerName: 'Kevin Arango',
      observation: 'Caja golpeada durante el traslado',
      unitCost: 4500,
      lossValue: 9000,
    })
    await expect(listProducts('demo-local-centro')).resolves.toContainEqual(
      expect.objectContaining({
        id: 'demo-product-1',
        stockByLocal: expect.objectContaining({ 'demo-local-centro': 22 }),
      }),
    )
    await expect(listDamagedRecords('demo-local-centro')).resolves.toContainEqual(record)
  })

  it('creates a demo panel notification with the responsible seller', async () => {
    const {
      createDemoDamagedNotification,
      listNotifications,
    } = await import('../../../shared/notifications/notificationsService')
    const notification = createDemoDamagedNotification({
      productName: request.productName,
      sellerName: request.sellerName,
      localId: request.localId,
      localName: request.localName,
    })

    expect(notification).toMatchObject({
      type: 'danado',
      message: 'Dañado registrado: Funda iPhone 14 negra · responsable Kevin Arango (Local Centro)',
      storeId: 'demo-local-centro',
      read: false,
    })
    await expect(listNotifications()).resolves.toContainEqual(notification)
  })

  it('rejects insufficient stock without changing the report or inventory', async () => {
    const { registerDamagedProduct, listDamagedRecords } = await import('./danadosService')
    const { listProducts } = await import('../../productos/api/productosService')

    await expect(registerDamagedProduct({ ...request, quantity: 99 })).rejects.toMatchObject({
      status: 422,
      message: 'No se pudo registrar el daño.',
    })
    await expect(listProducts('demo-local-centro')).resolves.toContainEqual(
      expect.objectContaining({
        id: 'demo-product-1',
        stockByLocal: expect.objectContaining({ 'demo-local-centro': 24 }),
      }),
    )
    await expect(listDamagedRecords('demo-local-centro')).resolves.toHaveLength(1)
  })

  it('requires an active seller assigned to the selected local', async () => {
    const { registerDamagedProduct } = await import('./danadosService')

    await expect(registerDamagedProduct({
      ...request,
      sellerId: 'demo-seller-mateo',
    })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { sellerId: 'Selecciona un vendedor activo de este local.' },
    })
  })
})
