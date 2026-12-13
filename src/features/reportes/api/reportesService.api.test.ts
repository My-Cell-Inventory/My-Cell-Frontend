import { beforeEach, describe, expect, it, vi } from 'vitest'
import { http } from '../../../shared/services/http'
import {
  getDamagedBySellerReport,
  getLowStockReport,
  getProfitLossReport,
  getStockReport,
} from './reportesService'

vi.mock('../../../shared/services/http', () => ({
  http: {
    get: vi.fn(),
  },
}))

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

describe('reports stock API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('maps stock records and calculates the total inventory value', async () => {
    vi.mocked(http.get).mockResolvedValueOnce({
      data: {
        productos: [{
          id_producto: 7,
          nombre: 'Audífonos',
          stock: 5,
          costo_promedio: 32000,
          valor_total: 160000,
        }],
        total_valor: 160000,
      },
    } as never)

    await expect(getStockReport(
      ['local-1'],
      { 'local-1': 'Local Centro' },
    )).resolves.toEqual({
      products: [{
        productId: '7',
        productName: 'Audífonos',
        stock: 5,
        averageCost: 32000,
        totalValue: 160000,
        localId: 'local-1',
        localName: 'Local Centro',
      }],
      totalValue: 160000,
    })
  })

  it('maps stock server failures to a retryable report error', async () => {
    vi.mocked(http.get).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500, data: { detail: 'Internal' } },
      config: { method: 'get', url: '/reportes/stock' },
    })

    await expect(getStockReport(['local-1'])).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible cargar el reporte de stock. Intenta de nuevo.',
    })
  })

  it('requests low-stock records for the selected local and maps alert details', async () => {
    vi.mocked(http.get).mockResolvedValueOnce({
      data: [
        {
          id_producto: 7,
          nombre: 'Audífonos',
          stock: 2,
          stock_minimo: 5,
        },
        {
          id_producto: 8,
          nombre: 'Cable',
          stock: 5,
          stock_minimo: 5,
        },
      ],
    } as never)

    await expect(getLowStockReport(
      ['local-1'],
      { 'local-1': 'Local Centro' },
    )).resolves.toEqual([{
      productId: '7',
      productName: 'Audífonos',
      stock: 2,
      minimumStock: 5,
      localId: 'local-1',
      localName: 'Local Centro',
    }])
    expect(http.get).toHaveBeenCalledWith('/reportes/stock-bajo', {
      params: { local: 'local-1' },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('maps low-stock server failures to a retryable report error', async () => {
    vi.mocked(http.get).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500, data: { detail: 'Internal' } },
      config: { method: 'get', url: '/reportes/stock-bajo' },
    })

    await expect(getLowStockReport(['local-1'])).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible cargar el reporte de stock bajo. Intenta de nuevo.',
    })
  })

  it('aggregates damaged seller records across selected locals', async () => {
    vi.mocked(http.get)
      .mockResolvedValueOnce({
        data: [{
          id_vendedor: 9,
          vendedor: 'Kevin Arango',
          total_danados: 2,
          costo_total: 50000,
        }],
      } as never)
      .mockResolvedValueOnce({
        data: [{
          id_vendedor: 9,
          vendedor: 'Kevin Arango',
          total_danados: 1,
          costo_total: 25000,
        }],
      } as never)

    await expect(getDamagedBySellerReport(
      ['local-1', 'local-2'],
      '2026-12-01',
      '2026-12-13',
    )).resolves.toEqual({
      sellers: [{
        sellerId: '9',
        sellerName: 'Kevin Arango',
        units: 3,
        lossAtCost: 75000,
      }],
      totalUnits: 3,
      totalCost: 75000,
    })
    expect(http.get).toHaveBeenNthCalledWith(1, '/reportes/danados-por-vendedor', {
      params: { desde: '2026-12-01', hasta: '2026-12-13', local: 'local-1' },
      mycellSkipGlobalErrorToast: true,
    })
    expect(http.get).toHaveBeenNthCalledWith(2, '/reportes/danados-por-vendedor', {
      params: { desde: '2026-12-01', hasta: '2026-12-13', local: 'local-2' },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('rejects invalid damaged-by-seller date ranges', async () => {
    await expect(getDamagedBySellerReport(
      ['local-1'],
      '2026-12-13',
      '2026-12-01',
    )).rejects.toMatchObject({
      status: 400,
      message: 'Selecciona un rango de fechas válido.',
    })
    expect(http.get).not.toHaveBeenCalled()
  })

  it('maps damaged-by-seller server errors to retryable report errors', async () => {
    vi.mocked(http.get).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500, data: { detail: 'Internal' } },
      config: { method: 'get', url: '/reportes/danados-por-vendedor' },
    })

    await expect(getDamagedBySellerReport(
      ['local-1'],
      '2026-12-01',
      '2026-12-13',
    )).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible cargar el reporte de dañados por vendedor. Intenta de nuevo.',
    })
  })

  it('maps profit and loss records and totals', async () => {
    vi.mocked(http.get).mockResolvedValueOnce({
      data: [{
        id_producto: 7,
        producto: 'Audífonos',
        unidades: 4,
        ventas: 260000,
        ganancia: 132000,
        perdida: 32000,
        margen_real: 51,
      }],
    } as never)

    await expect(getProfitLossReport(
      ['local-1'],
      { 'local-1': 'Local Centro' },
      '2026-12-01',
      '2026-12-13',
    )).resolves.toEqual({
      products: [{
        productId: '7',
        productName: 'Audífonos',
        unitsSold: 4,
        sales: 260000,
        profit: 132000,
        loss: 32000,
        realMargin: 51,
      }],
      totalSales: 260000,
      totalProfit: 132000,
      totalLoss: 32000,
      realMargin: 51,
    })
    expect(http.get).toHaveBeenCalledWith('/reportes/ganancias', {
      params: {
        desde: '2026-12-01',
        hasta: '2026-12-13',
        local: 'local-1',
      },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('rejects invalid profit-loss ranges before requesting the API', async () => {
    await expect(getProfitLossReport(
      ['local-1'],
      { 'local-1': 'Local Centro' },
      '2026-12-13',
      '2026-12-01',
    )).rejects.toMatchObject({
      status: 400,
      message: 'Selecciona un rango de fechas válido.',
    })
  })

  it('maps profit-loss server failures to a retryable report error', async () => {
    vi.mocked(http.get).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500, data: { detail: 'Internal' } },
      config: { method: 'get', url: '/reportes/ganancias' },
    })

    await expect(getProfitLossReport(
      ['local-1'],
      { 'local-1': 'Local Centro' },
      '2026-12-01',
      '2026-12-13',
    )).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible cargar las ganancias y pérdidas. Intenta de nuevo.',
    })
  })

})
