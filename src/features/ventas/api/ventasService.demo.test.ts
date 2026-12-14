import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('demo sale cancellation', () => {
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

  it('restores stock and removes the annulled transfer from daily income', async () => {
    const { cancelSale, listDailySales, listSalesByDateRange, registerSale } = await import('./ventasService')
    const { listProducts } = await import('../../productos/api/productosService')
    const localId = 'demo-local-centro'
    const productId = 'demo-product-1'
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())

    const sale = await registerSale({
      localId,
      paymentMethodId: 'demo-payment-transfer',
      lines: [{ productId, quantity: 2 }],
    }, {
      localName: 'Local Centro',
      paymentMethodName: 'Transferencia',
      sellerName: null,
      lines: [{
        productId,
        productName: 'Funda iPhone 14 negra',
        quantity: 2,
      }],
    })
    expect((await listProducts()).find((product) => product.id === productId)?.stockByLocal?.[localId])
      .toBe(22)

    await cancelSale(sale.saleNumber, 'Registro duplicado')

    expect((await listProducts()).find((product) => product.id === productId)?.stockByLocal?.[localId])
      .toBe(24)
    await expect(listSalesByDateRange(localId, today, today, 'Local Centro')).resolves.toMatchObject([
      { status: 'Anulada', cancellationReason: 'Registro duplicado' },
    ])
    await expect(listDailySales(localId, 'Local Centro')).resolves.toMatchObject({
      sales: [],
      cashSummary: { income: 0, expenses: 0, balance: 0 },
    })
  })

  it('stores consecutive receipt numbers and sale-time price, cost, and warranty expiry', async () => {
    const { listSalesByDateRange, registerSale } = await import('./ventasService')
    const localId = 'demo-local-centro'
    const productId = 'demo-product-1'
    const firstSale = await registerSale({
      localId,
      paymentMethodId: 'demo-payment-cash',
      lines: [{ productId, quantity: 1 }],
    })
    const secondSale = await registerSale({
      localId,
      paymentMethodId: 'demo-payment-cash',
      lines: [{ productId, quantity: 1 }],
    })
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
    const [year, month, day] = today.split('-').map(Number)
    const expectedWarrantyExpiry = new Date(Date.UTC(year, month - 1, day + 30))
      .toISOString()
      .slice(0, 10)
    const sales = await listSalesByDateRange(localId, today, today, 'Local Centro')

    expect(firstSale.saleNumber).toBe('1051')
    expect(secondSale.saleNumber).toBe('1052')
    expect(sales[0].lines[0]).toMatchObject({
      productName: 'Funda iPhone 14 negra',
      unitPrice: 12000,
      unitCostAtSale: 4500,
      warrantyDays: 30,
      warrantyExpiresAt: expectedWarrantyExpiry,
    })
  })
})
