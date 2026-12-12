import { beforeEach, describe, expect, it, vi } from 'vitest'
import { http } from '../../../shared/services/http'
import { getStockReport } from './reportesService'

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
})
