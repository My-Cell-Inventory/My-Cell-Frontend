import { beforeEach, describe, expect, it, vi } from 'vitest'
import { http } from '../../../shared/services/http'
import type { AfterSalesOperationRequest } from '../types'
import { registerAfterSalesOperation } from './postventaService'

vi.mock('../../../shared/services/http', () => ({
  http: {
    post: vi.fn(),
  },
}))

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

const exchangeRequest: AfterSalesOperationRequest = {
  type: 'Cambio',
  sale: {
    saleNumber: '1048',
    localId: 'local-1',
    localName: 'Local Centro',
    soldAt: '2026-12-12T14:58:00-05:00',
    lines: [{
      productId: 'product-returned',
      productName: 'Funda iPhone 14 negra',
      quantity: 1,
      unitPrice: 12000,
      warrantyDays: 30,
    }],
  },
  lineIndex: 0,
  actorName: 'Laura Gómez',
  newProductId: 'product-delivered',
  newProductName: 'Funda Samsung A54 transparente',
  returnedCondition: 'defective',
}

function apiError(status: number, data: unknown) {
  return {
    isAxiosError: true,
    response: { status, data },
    config: { method: 'post', url: '/postventas' },
  }
}

describe('post-sale API exchange registration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('sends the exchange contract and returns the server price difference', async () => {
    vi.mocked(http.post).mockResolvedValueOnce({ data: { diferencia: 5000 } } as never)

    await expect(registerAfterSalesOperation(exchangeRequest)).resolves.toMatchObject({
      type: 'Cambio',
      saleNumber: '1048',
      localId: 'local-1',
      returnedProductName: 'Funda iPhone 14 negra',
      deliveredProductName: 'Funda Samsung A54 transparente',
      detail: 'Con defecto de fábrica · se registra como garantía',
      priceDifference: 5000,
    })
    expect(http.post).toHaveBeenCalledWith('/postventas', {
      tipo: 'cambio',
      numero_venta: '1048',
      id_producto_devuelto: 'product-returned',
      id_producto_entregado: 'product-delivered',
      estado_devuelto: 'defectuoso',
    }, { mycellSkipGlobalErrorToast: true })
  })

  it('sends a good returned product using the expected state value', async () => {
    vi.mocked(http.post).mockResolvedValueOnce({ data: { diferencia: 0 } } as never)

    await registerAfterSalesOperation({
      ...exchangeRequest,
      returnedCondition: 'good',
    })

    expect(vi.mocked(http.post).mock.calls[0]?.[1]).toMatchObject({
      estado_devuelto: 'buen_estado',
    })
  })

  it('maps validation and already-claimed API errors', async () => {
    vi.mocked(http.post).mockRejectedValueOnce(apiError(400, {
      errors: [{ loc: ['body', 'id_producto_entregado'], msg: 'Elige un producto válido.' }],
    }) as never)
    await expect(registerAfterSalesOperation(exchangeRequest)).rejects.toMatchObject({
      status: 400,
      message: 'Elige un producto válido.',
      fieldErrors: { newProductId: 'Elige un producto válido.' },
    })

    vi.mocked(http.post).mockRejectedValueOnce(apiError(400, {
      errors: [{ loc: ['body', 'estado_devuelto'], msg: 'Selecciona un estado válido.' }],
    }) as never)
    await expect(registerAfterSalesOperation(exchangeRequest)).rejects.toMatchObject({
      status: 400,
      fieldErrors: { returnedCondition: 'Selecciona un estado válido.' },
    })

    vi.mocked(http.post).mockRejectedValueOnce(apiError(409, { detail: 'Already claimed' }) as never)
    await expect(registerAfterSalesOperation(exchangeRequest)).rejects.toMatchObject({
      status: 409,
      message: 'Esta unidad ya fue reclamada.',
    })
  })

  it('returns a retryable error for server failures and rejects malformed success data', async () => {
    vi.mocked(http.post).mockRejectedValueOnce(apiError(500, {
      detail: 'Internal error',
    }) as never)
    await expect(registerAfterSalesOperation(exchangeRequest)).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible registrar el cambio. Intenta de nuevo.',
    })

    vi.mocked(http.post).mockResolvedValueOnce({ data: { diferencia: '5000' } } as never)
    await expect(registerAfterSalesOperation(exchangeRequest)).rejects.toMatchObject({
      status: 500,
      message: 'La respuesta del cambio no incluye una diferencia válida.',
    })
  })
})
