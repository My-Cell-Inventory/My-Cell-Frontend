import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('post-sale demo operations', () => {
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

  async function createDemoSale(productId: string, productName: string, unitPrice: number) {
    const { registerSale, findSaleForAfterSales } = await import('../../ventas/api/ventasService')
    const result = await registerSale({
      localId: 'demo-local-centro',
      paymentMethodId: 'demo-payment-cash',
      lines: [{ productId, quantity: 1 }],
    }, {
      localName: 'Local Centro',
      paymentMethodName: 'Efectivo',
      sellerName: null,
      lines: [{
        productId,
        productName,
        quantity: 1,
        unitPrice,
        warrantyDays: 30,
      }],
    })
    return findSaleForAfterSales(result.saleNumber, 'demo-local-centro', 'Local Centro')
  }

  it('records an exchange, adjusts stock and reflects the cash refund', async () => {
    const { listProducts } = await import('../../productos/api/productosService')
    const {
      getAfterSalesCashMovements,
      getAfterSalesClaimCounts,
      listAfterSalesRecords,
      registerAfterSalesOperation,
    } = await import('./postventaService')
    const sale = await createDemoSale('demo-product-1', 'Funda iPhone 14 negra', 12000)

    await expect(listProducts()).resolves.toContainEqual(expect.objectContaining({
      id: 'demo-product-1',
      stockByLocal: expect.objectContaining({ 'demo-local-centro': 23 }),
    }))

    const record = await registerAfterSalesOperation({
      type: 'Cambio',
      sale,
      lineIndex: 0,
      actorName: 'Laura Gómez',
      newProductId: 'demo-product-2',
      returnedCondition: 'good',
    })

    expect(record).toMatchObject({
      type: 'Cambio',
      returnedProductName: 'Funda iPhone 14 negra',
      deliveredProductName: 'Funda Samsung A54 transparente',
      detail: 'Buen estado · vuelve al stock',
      priceDifference: -2100,
      registeredBy: 'Laura Gómez',
    })
    const products = await listProducts()
    expect(products.find((product) => product.id === 'demo-product-1')?.stockByLocal?.['demo-local-centro'])
      .toBe(24)
    expect(products.find((product) => product.id === 'demo-product-2')?.stockByLocal?.['demo-local-centro'])
      .toBe(5)
    const recordedDateInBogota = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(record.recordedAt))
    expect(getAfterSalesCashMovements('demo-local-centro', recordedDateInBogota))
      .toMatchObject([{
        direction: 'expense',
        concept: `Diferencia por cambio · venta #${sale.saleNumber}`,
        paymentMethodName: 'Efectivo',
        amount: 2100,
      }])
    expect(getAfterSalesClaimCounts(sale.saleNumber).get(0)).toBe(1)
    await expect(listAfterSalesRecords(['demo-local-centro'])).resolves.toContainEqual(record)
  })

  it('keeps a defective exchange return out of available stock and records its defect', async () => {
    const { listProducts } = await import('../../productos/api/productosService')
    const { registerAfterSalesOperation } = await import('./postventaService')
    const sale = await createDemoSale('demo-product-1', 'Funda iPhone 14 negra', 12000)

    const record = await registerAfterSalesOperation({
      type: 'Cambio',
      sale,
      lineIndex: 0,
      actorName: 'Laura Gómez',
      newProductId: 'demo-product-2',
      returnedCondition: 'defective',
      defectDescription: 'No carga correctamente',
    })

    expect(record).toMatchObject({
      returnedCondition: 'defective',
      defectDescription: 'No carga correctamente',
      detail: 'Con defecto de fábrica · se registra como garantía: No carga correctamente',
    })
    const products = await listProducts()
    expect(products.find((product) => product.id === 'demo-product-1')?.stockByLocal?.['demo-local-centro'])
      .toBe(23)
  })

  it('prevents a unit from being claimed twice', async () => {
    const { registerAfterSalesOperation } = await import('./postventaService')
    const sale = await createDemoSale('demo-product-1', 'Funda iPhone 14 negra', 12000)
    const request = {
      type: 'Garantía' as const,
      sale,
      lineIndex: 0,
      actorName: 'Laura Gómez',
      defectDescription: 'No carga',
      deliverReplacement: false,
    }

    await registerAfterSalesOperation(request)
    await expect(registerAfterSalesOperation(request)).rejects.toMatchObject({
      status: 409,
      message: 'Esta unidad ya fue reclamada.',
    })
  })

  it('provides prototype example sales and the pre-existing warranty history', async () => {
    const { findSaleForAfterSales } = await import('../../ventas/api/ventasService')
    const {
      getAfterSalesClaimCounts,
      listAfterSalesRecords,
      registerAfterSalesOperation,
    } = await import('./postventaService')

    const currentSale = await findSaleForAfterSales('1048', 'demo-local-centro', 'Local Centro')
    const warrantySale = await findSaleForAfterSales('1012', 'demo-local-centro', 'Local Centro')
    const expiredSale = await findSaleForAfterSales('987', 'demo-local-centro', 'Local Centro')

    expect(currentSale.lines).toHaveLength(2)
    expect(warrantySale.lines[0]).toMatchObject({
      productName: 'Audífonos Bluetooth TWS Pro',
      warrantyDays: 180,
    })
    expect(getAfterSalesClaimCounts('1012').get(0)).toBe(1)
    await expect(listAfterSalesRecords(['demo-local-centro'])).resolves.toContainEqual(
      expect.objectContaining({
        type: 'Garantía',
        saleNumber: '1012',
        returnedProductName: 'Audífonos Bluetooth TWS Pro',
      }),
    )
    await expect(listAfterSalesRecords(['demo-local-centro', 'demo-local-unicentro'])).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'Garantía',
          localId: 'demo-local-centro',
          returnedProductName: 'Audífonos Bluetooth TWS Pro',
        }),
        expect.objectContaining({
          type: 'Cambio',
          localId: 'demo-local-unicentro',
          returnedProductName: 'Funda Samsung A54 transparente',
          deliveredProductName: 'Funda iPhone 14 negra',
        }),
      ]),
    )
    expect(expiredSale.lines[0]).toMatchObject({
      productName: 'Funda iPhone 14 negra',
      warrantyDays: 30,
    })
    await expect(registerAfterSalesOperation({
      type: 'Garantía',
      sale: expiredSale,
      lineIndex: 0,
      actorName: 'Laura Gómez',
      defectDescription: 'No funciona',
      deliverReplacement: false,
    })).rejects.toMatchObject({ status: 410 })
  })

  it('notifies the owner about a demo after-sales operation', async () => {
    const {
      createDemoAfterSalesNotification,
      listNotifications,
    } = await import('../../../shared/notifications/notificationsService')

    const notification = createDemoAfterSalesNotification({
      type: 'Garantía',
      saleNumber: '1012',
      localId: 'demo-local-centro',
      localName: 'Local Centro',
    })

    expect(notification).toMatchObject({
      type: 'garantia',
      message: 'Garantía registrada en venta #1012 (Local Centro)',
      storeId: 'demo-local-centro',
      read: false,
    })
    await expect(listNotifications()).resolves.toContainEqual(notification)
  })

  it('rejects a claim after the product warranty has expired', async () => {
    const { registerAfterSalesOperation } = await import('./postventaService')
    const expiredSale = {
      saleNumber: '9001',
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      soldAt: '2026-10-01T10:00:00-05:00',
      lines: [{
        productId: 'demo-product-1',
        productName: 'Funda iPhone 14 negra',
        quantity: 1,
        unitPrice: 12000,
        warrantyDays: 30,
      }],
    }

    await expect(registerAfterSalesOperation({
      type: 'Garantía',
      sale: expiredSale,
      lineIndex: 0,
      actorName: 'Laura Gómez',
      defectDescription: 'No carga',
      deliverReplacement: false,
    })).rejects.toMatchObject({
      status: 410,
      message: 'El plazo de garantía de este producto ya venció.',
    })
  })

  it('rejects claims for products with a zero-day warranty', async () => {
    const { registerAfterSalesOperation } = await import('./postventaService')
    const sale = {
      saleNumber: '9002',
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      soldAt: new Date().toISOString(),
      lines: [{
        productId: 'demo-product-1',
        productName: 'Funda iPhone 14 negra',
        quantity: 1,
        unitPrice: 12000,
        warrantyDays: 0,
        warrantyCurrent: true,
      }],
    }

    await expect(registerAfterSalesOperation({
      type: 'Garantía',
      sale,
      lineIndex: 0,
      actorName: 'Laura Gómez',
      defectDescription: 'No carga',
      deliverReplacement: false,
    })).rejects.toMatchObject({
      status: 400,
      message: 'Este producto no tiene un plazo de garantía vigente.',
    })
  })
})
