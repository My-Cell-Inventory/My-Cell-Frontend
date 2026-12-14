import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('reports service demo', () => {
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

  it('builds report totals, local comparison, top products and stock value', async () => {
    const { getReports } = await import('./reportesService')
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())

    const report = await getReports(
      ['demo-local-centro'],
      { 'demo-local-centro': 'Local Centro' },
      today,
      today,
    )

    expect(report.locals).toHaveLength(1)
    expect(report.locals[0]).toMatchObject({
      localId: 'demo-local-centro',
      localName: 'Local Centro',
    })
    expect(report.salesCount).toBeGreaterThanOrEqual(0)
    expect(report.products).toBeInstanceOf(Array)
    expect(report.stockTotalValue).toBeGreaterThan(0)
  })

  it('provides demo comparison data per local for the main reports screen', async () => {
    const { getReports } = await import('./reportesService')
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
    const [year, month, day] = today.split('-').map(Number)
    const from = new Date(Date.UTC(year, month - 1, day - 30)).toISOString().slice(0, 10)

    const report = await getReports(
      ['demo-local-centro', 'demo-local-unicentro'],
      {
        'demo-local-centro': 'Local Centro',
        'demo-local-unicentro': 'Local Unicentro',
      },
      from,
      today,
    )

    expect(report.locals.map((local) => local.localName)).toEqual([
      'Local Centro',
      'Local Unicentro',
    ])
    expect(report.locals.some((local) => local.salesTotal > 0)).toBe(true)
    expect(report.locals.some((local) => local.losses > 0)).toBe(true)
    expect(report.products.length).toBe(3)
    expect(report.products[0].units).toBeGreaterThan(report.products[1].units)
    expect(report.productsWithoutMovement.length).toBeGreaterThan(0)
  })

  it('groups demo damaged products by seller and totals units and cost', async () => {
    const { getDamagedBySellerReport } = await import('./reportesService')
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
    const [year, month, day] = today.split('-').map(Number)
    const from = new Date(Date.UTC(year, month - 1, day - 7)).toISOString().slice(0, 10)

    const report = await getDamagedBySellerReport(
      ['demo-local-centro', 'demo-local-unicentro'],
      from,
      today,
    )

    expect(report.sellers.length).toBeGreaterThan(0)
    expect(report.totalUnits).toBe(report.sellers.reduce((sum, seller) => sum + seller.units, 0))
    expect(report.totalCost).toBe(report.sellers.reduce((sum, seller) => sum + seller.lossAtCost, 0))
  })

  it('lists stock by local and calculates inventory value', async () => {
    const { getStockReport } = await import('./reportesService')
    const report = await getStockReport(
      ['demo-local-centro'],
      { 'demo-local-centro': 'Local Centro' },
    )

    expect(report.products.length).toBeGreaterThan(0)
    expect(report.totalValue).toBeGreaterThan(0)
    expect(report.products[0]).toMatchObject({
      localId: 'demo-local-centro',
      localName: 'Local Centro',
    })
  })

  it('lists demo products only when local stock is below the configured minimum', async () => {
    const { getLowStockReport } = await import('./reportesService')
    const report = await getLowStockReport(
      ['demo-local-unicentro'],
      { 'demo-local-unicentro': 'Local Unicentro' },
    )

    expect(report).toContainEqual({
      productId: 'demo-product-5',
      productName: 'Cargador rápido 20W USB-C',
      stock: 3,
      minimumStock: 5,
      localId: 'demo-local-unicentro',
      localName: 'Local Unicentro',
    })
    expect(report.every((product) => product.stock < product.minimumStock)).toBe(true)
  })

  it('builds profit and loss totals for the selected local and date range', async () => {
    const { getProfitLossReport } = await import('./reportesService')
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())

    const report = await getProfitLossReport(
      ['demo-local-centro'],
      { 'demo-local-centro': 'Local Centro' },
      today,
      today,
    )

    expect(report.products).toBeInstanceOf(Array)
    expect(report.totalSales).toBeGreaterThanOrEqual(0)
    expect(report.totalProfit).toBeGreaterThanOrEqual(0)
    expect(report.totalLoss).toBeGreaterThanOrEqual(0)
  })

  it('uses the unit cost saved on each sale instead of the current catalog cost', async () => {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
    localStorage.setItem('mycell_demo_sales', JSON.stringify([{
      number: 'HIST-001',
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      createdAt: `${today}T10:00:00-05:00`,
      lines: [{
        productId: 'demo-product-1',
        productName: 'Funda iPhone 14 negra',
        quantity: 2,
        unitPrice: 1000,
        unitCostAtSale: 100,
      }],
      total: 2000,
      status: 'Activa',
    }]))
    const { getProfitLossReport, getReports } = await import('./reportesService')
    const localIds = ['demo-local-centro']
    const localNames = { 'demo-local-centro': 'Local Centro' }

    const profitLoss = await getProfitLossReport(localIds, localNames, today, today)
    const report = await getReports(localIds, localNames, today, today)

    expect(profitLoss.totalProfit).toBe(1800)
    expect(profitLoss.products).toContainEqual(expect.objectContaining({
      productId: 'demo-product-1',
      profit: 1800,
    }))
    expect(report.profit).toBe(1800)
  })

  it('includes physical inventory shortages in the loss report', async () => {
    const { getProfitLossReport } = await import('./reportesService')
    const { listPhysicalInventoryRecords } = await import('../../inventario-fisico/api/inventariosFisicosService')
    const [inventory] = await listPhysicalInventoryRecords('demo-local-centro')

    const report = await getProfitLossReport(
      ['demo-local-centro'],
      { 'demo-local-centro': 'Local Centro' },
      inventory.date,
      inventory.date,
    )

    expect(report.products).toContainEqual(expect.objectContaining({
      productName: `Faltantes de inventario (${inventory.localName})`,
      loss: inventory.missingValue,
    }))
  })

})
