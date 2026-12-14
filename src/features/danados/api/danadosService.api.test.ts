import { beforeEach, describe, expect, it, vi } from 'vitest'
import { http } from '../../../shared/services/http'
import { listDamagedRecords, registerDamagedProduct } from './danadosService'

vi.mock('../../../shared/services/http', () => ({
  http: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

const request = {
  localId: 'local-1',
  localName: 'Local Centro',
  productId: 'product-2',
  productName: 'Vidrio templado',
  sellerId: 'seller-4',
  sellerName: 'Kevin Arango',
  quantity: 3,
  date: '2026-12-12',
  observation: 'Se quebró al instalarlo',
  unitCost: 2500,
}

function apiError(status: number, data: unknown) {
  return {
    isAxiosError: true,
    response: { status, data },
    config: { method: 'post', url: '/danados' },
  }
}

describe('damaged product API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads the damage report scoped to the selected local', async () => {
    vi.mocked(http.get).mockResolvedValueOnce({
      data: [{
        id_danado: 19,
        id_local: 1,
        id_producto: 2,
        nombre_producto: 'Vidrio templado',
        id_vendedor: 4,
        nombre_vendedor: 'Kevin Arango',
        cantidad: 1,
        fecha_dano: '2026-12-10',
        observacion: 'Se quebró al instalarlo',
        costo_unitario: 2500,
        valor_perdida: 2500,
      }],
    } as never)

    await expect(listDamagedRecords(
      'local-1',
      '2026-12-01',
      '2026-12-12',
    )).resolves.toEqual([{
      id: '19',
      localId: '1',
      productId: '2',
      productName: 'Vidrio templado',
      sellerId: '4',
      sellerName: 'Kevin Arango',
      quantity: 1,
      date: '2026-12-10',
      observation: 'Se quebró al instalarlo',
      unitCost: 2500,
      lossValue: 2500,
    }])
    expect(http.get).toHaveBeenCalledWith('/danados', {
      params: {
        local: 'local-1',
        desde: '2026-12-01',
        hasta: '2026-12-12',
      },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('posts the responsible seller, quantity, date and observation', async () => {
    vi.mocked(http.post).mockResolvedValueOnce({ data: { id_danado: 21 } } as never)

    await expect(registerDamagedProduct(request)).resolves.toMatchObject({
      productId: 'product-2',
      sellerId: 'seller-4',
      quantity: 3,
      date: '2026-12-12',
      unitCost: 2500,
      lossValue: 7500,
    })
    expect(http.post).toHaveBeenCalledWith('/danados', {
      id_local: 'local-1',
      id_producto: 'product-2',
      id_vendedor: 'seller-4',
      cantidad: 3,
      fecha_dano: '2026-12-12',
      observacion: 'Se quebró al instalarlo',
    }, { mycellSkipGlobalErrorToast: true })
  })

  it('maps bad-request fields and keeps stock errors generic', async () => {
    vi.mocked(http.post).mockRejectedValueOnce(apiError(400, {
      errors: [{ loc: ['body', 'id_vendedor'], msg: 'El vendedor es obligatorio.' }],
    }) as never)
    await expect(registerDamagedProduct(request)).rejects.toMatchObject({
      status: 400,
      fieldErrors: { sellerId: 'El vendedor es obligatorio.' },
    })

    vi.mocked(http.post).mockRejectedValueOnce(apiError(422, {
      detail: 'Only 1 item is available.',
    }) as never)
    await expect(registerDamagedProduct(request)).rejects.toMatchObject({
      status: 422,
      message: 'No se pudo registrar el daño.',
    })
  })

  it('returns a retryable message for server failures', async () => {
    vi.mocked(http.post).mockRejectedValueOnce(apiError(500, {
      detail: 'Internal error',
    }) as never)

    await expect(registerDamagedProduct(request)).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible registrar el daño. Intenta de nuevo.',
    })
  })
})
