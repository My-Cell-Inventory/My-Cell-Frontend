import { beforeEach, describe, expect, it, vi } from 'vitest'
import { http } from '../../../shared/services/http'
import { listPaymentMethods, registerSale } from './ventasService'

vi.mock('../../../shared/services/http', () => ({
  http: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

function apiError(status: number, data: unknown) {
  return {
    isAxiosError: true,
    response: { status, data },
    config: { method: 'post', url: '/ventas' },
  }
}

describe('ventas service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads Efectivo and Transferencia with the ids returned by the API', async () => {
    vi.mocked(http.get).mockResolvedValue({
      data: [
        { id_medio_pago: 5, nombre: 'Efectivo' },
        { id_medio_pago: 8, nombre: 'Transferencia bancaria' },
        { id_medio_pago: 9, nombre: 'Tarjeta' },
      ],
    } as never)

    await expect(listPaymentMethods()).resolves.toEqual([
      { id: '5', name: 'Efectivo' },
      { id: '8', name: 'Transferencia' },
    ])
    expect(http.get).toHaveBeenCalledWith('/medios-pago', {
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('sends the selected local, payment method, optional seller, and quantities', async () => {
    vi.mocked(http.post).mockResolvedValue({
      data: { numero_venta: 1051, total: 24000 },
    } as never)

    await expect(registerSale({
      localId: 'local-1',
      paymentMethodId: 'payment-cash',
      sellerId: 'seller-1',
      lines: [{ productId: 'product-1', quantity: 2 }],
    })).resolves.toEqual({ saleNumber: '1051', total: 24000 })

    expect(http.post).toHaveBeenCalledWith('/ventas', {
      id_local: 'local-1',
      id_medio_pago: 'payment-cash',
      id_vendedor: 'seller-1',
      lineas: [{ id_producto: 'product-1', cantidad: 2 }],
    }, { mycellSkipGlobalErrorToast: true })
  })

  it('omits the seller when none is selected', async () => {
    vi.mocked(http.post).mockResolvedValue({
      data: { numero_venta: '1052', total: 8000 },
    } as never)

    await registerSale({
      localId: 'local-1',
      paymentMethodId: 'payment-transfer',
      lines: [{ productId: 'product-1', quantity: 1 }],
    })

    expect(http.post).toHaveBeenCalledWith('/ventas', {
      id_local: 'local-1',
      id_medio_pago: 'payment-transfer',
      lineas: [{ id_producto: 'product-1', cantidad: 1 }],
    }, { mycellSkipGlobalErrorToast: true })
  })

  it('maps bad-request fields for inline correction', async () => {
    vi.mocked(http.post).mockRejectedValue(apiError(400, {
      errors: [{ loc: ['body', 'id_local'], msg: 'Selecciona un local válido.' }],
    }) as never)

    await expect(registerSale({
      localId: 'local-1',
      paymentMethodId: 'payment-cash',
      lines: [{ productId: 'product-1', quantity: 1 }],
    })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { localId: 'Selecciona un local válido.' },
    })
  })

  it('does not expose stock details from an unprocessable sale', async () => {
    vi.mocked(http.post).mockRejectedValue(apiError(422, {
      detail: 'Insufficient stock for product 1: available 0',
    }) as never)

    await expect(registerSale({
      localId: 'local-1',
      paymentMethodId: 'payment-cash',
      lines: [{ productId: 'product-1', quantity: 4 }],
    })).rejects.toMatchObject({
      status: 422,
      message: 'No se pudo completar la venta',
    })
  })

  it('maps server failures to a generic retryable message', async () => {
    vi.mocked(http.post).mockRejectedValue(apiError(500, {
      message: 'Sensitive backend detail',
    }) as never)

    await expect(registerSale({
      localId: 'local-1',
      paymentMethodId: 'payment-cash',
      lines: [{ productId: 'product-1', quantity: 1 }],
    })).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible registrar la venta. Intenta de nuevo.',
    })
  })
})
