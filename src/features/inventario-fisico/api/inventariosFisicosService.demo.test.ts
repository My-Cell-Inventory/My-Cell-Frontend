import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('physical inventory demo', () => {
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

  it('closes a complete count, updates local stock and adds the result to history', async () => {
    const { listProducts } = await import('../../productos/api/productosService')
    const {
      closePhysicalInventory,
      createPhysicalInventory,
      getPhysicalInventoryResults,
      listPhysicalInventoryRecords,
    } = await import('./inventariosFisicosService')
    const products = await listProducts('demo-local-centro')
    const countable = products.filter((product) => (
      product.status === 'active'
      && ((product.stockByLocal?.['demo-local-centro'] ?? 0) > 0 || product.salePrice !== null)
    ))
    const lines = countable.map((product) => {
      const systemStock = product.stockByLocal?.['demo-local-centro'] ?? 0
      return {
        productId: product.id,
        productName: product.name,
        systemStock,
        averageCost: product.averageCost,
        countedQuantity: product.id === 'demo-product-1'
          ? systemStock - 4
          : product.id === 'demo-product-8'
            ? systemStock - 2
            : systemStock,
      }
    })

    const countRequest = {
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      lines,
      damagedUnits: 1,
      damagedCost: 2500,
    }
    const inventoryId = await createPhysicalInventory(countRequest)

    await expect(createPhysicalInventory(countRequest)).rejects.toMatchObject({
      status: 409,
      message: 'Ya existe un inventario físico pendiente para este local.',
    })
    await expect(listProducts('demo-local-centro')).resolves.toContainEqual(
      expect.objectContaining({
        id: 'demo-product-1',
        stockByLocal: expect.objectContaining({ 'demo-local-centro': 24 }),
      }),
    )
    await expect(listPhysicalInventoryRecords('demo-local-centro')).resolves.not.toContainEqual(
      expect.objectContaining({ id: inventoryId }),
    )
    await expect(getPhysicalInventoryResults(inventoryId)).resolves.toContainEqual(
      expect.objectContaining({
        productId: 'demo-product-1',
        systemStock: 24,
        countedQuantity: 20,
        difference: -4,
      }),
    )

    await closePhysicalInventory(inventoryId, {
      finalAmount: 7000,
      resultType: 'charge',
      observation: 'Faltante verificado',
    })

    const [record] = await listPhysicalInventoryRecords('demo-local-centro')
    expect(record).toMatchObject({
      localId: 'demo-local-centro',
      shortageProducts: 2,
      missingValue: 94000,
      finalAmount: 7000,
      resultType: 'charge',
    })
    expect(record.lossesByProduct).toContainEqual({
      productId: 'demo-product-1',
      productName: 'Funda iPhone 14 negra',
      quantity: 4,
      unitCost: 4500,
      lossValue: 18000,
    })
    await expect(listProducts('demo-local-centro')).resolves.toContainEqual(
      expect.objectContaining({
        id: 'demo-product-1',
        stockByLocal: expect.objectContaining({ 'demo-local-centro': 20 }),
      }),
    )
    await expect(listProducts('demo-local-centro')).resolves.toContainEqual(
      expect.objectContaining({
        id: 'demo-product-8',
        salePrice: null,
        stockByLocal: expect.objectContaining({ 'demo-local-centro': 3 }),
      }),
    )
    await expect(listPhysicalInventoryRecords('demo-local-centro')).resolves.toContainEqual(record)
  })

  it('rejects a count with an uncounted product without changing stock', async () => {
    const { listProducts } = await import('../../productos/api/productosService')
    const { createPhysicalInventory } = await import('./inventariosFisicosService')
    const products = await listProducts('demo-local-centro')
    const countable = products.filter((product) => (
      product.status === 'active'
      && ((product.stockByLocal?.['demo-local-centro'] ?? 0) > 0 || product.salePrice !== null)
    ))
    const lines = countable.slice(1).map((product) => {
      const systemStock = product.stockByLocal?.['demo-local-centro'] ?? 0
      return {
        productId: product.id,
        productName: product.name,
        systemStock,
        averageCost: product.averageCost,
        countedQuantity: systemStock,
      }
    })

    await expect(createPhysicalInventory({
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      lines,
      damagedUnits: 0,
      damagedCost: 0,
    })).rejects.toMatchObject({
      status: 400,
      message: 'Cuenta todos los productos antes de cerrar el inventario.',
    })
    await expect(listProducts('demo-local-centro')).resolves.toContainEqual(
      expect.objectContaining({
        id: 'demo-product-1',
        stockByLocal: expect.objectContaining({ 'demo-local-centro': 24 }),
      }),
    )
  })

  it('returns only the latest closed result for the manager assigned local', async () => {
    const { getManagerPhysicalInventoryResult } = await import('./inventariosFisicosService')

    await expect(getManagerPhysicalInventoryResult('demo-local-centro')).resolves.toEqual({
      date: expect.any(String),
      finalAmount: 21500,
      resultType: 'charge',
      observation: 'Faltantes descontados en la siguiente liquidación.',
      shortageProducts: 3,
      surplusProducts: 1,
    })
    await expect(getManagerPhysicalInventoryResult('unknown-local')).resolves.toBeNull()
  })

  it('creates one sorted six-month reminder for each demo local', async () => {
    const { listUpcomingPhysicalInventoryReminders } = await import('./inventariosFisicosService')
    const reminders = await listUpcomingPhysicalInventoryReminders()

    expect(reminders.map(({ localName, daysRemaining }) => ({ localName, daysRemaining }))).toEqual([
      { localName: 'Local Centro', daysRemaining: 12 },
      { localName: 'Local Unicentro', daysRemaining: 85 },
    ])
    expect(reminders.every((reminder) => /^\d{4}-\d{2}-\d{2}$/.test(reminder.nextInventoryDate))).toBe(true)
  })

  it('reminds about a first inventory for a newly created local', async () => {
    const { createLocal } = await import('../../locales/api/localesService')
    const { listUpcomingPhysicalInventoryReminders } = await import('./inventariosFisicosService')
    const local = await createLocal({ name: 'Local Norte', address: 'Calle 10 # 20-30' })

    await expect(listUpcomingPhysicalInventoryReminders()).resolves.toContainEqual(
      expect.objectContaining({
        localId: local.id,
        localName: local.name,
        daysRemaining: 0,
        nextInventoryDate: expect.any(String),
      }),
    )
  })

  it('uses the damage cost captured when the damage was registered', async () => {
    const { loadPhysicalInventoryCountData } = await import('./inventariosFisicosService')
    const { registerDamagedProduct } = await import('../../danados/api/danadosService')
    const before = await loadPhysicalInventoryCountData('demo-local-centro', undefined)

    await registerDamagedProduct({
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      productId: 'demo-product-1',
      productName: 'Funda iPhone 14 negra',
      sellerId: 'demo-seller-kevin',
      sellerName: 'Kevin Arango',
      quantity: 2,
      date: '2026-12-13',
      observation: 'Producto roto',
    })

    const after = await loadPhysicalInventoryCountData('demo-local-centro', undefined)
    expect(after.damagedCost - before.damagedCost).toBe(9000)
  })
})
