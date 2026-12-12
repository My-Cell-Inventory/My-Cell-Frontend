import { beforeEach, describe, expect, it, vi } from 'vitest'
import { http } from '../../../shared/services/http'
import {
  cancelSale,
  findSaleByNumber,
  findSaleForAfterSales,
  listDailySales,
  listPaymentMethods,
  listSalesByDateRange,
  registerSale,
} from './ventasService'

vi.mock('../../../shared/services/http', () => ({
  http: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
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

  it('sends the cancellation reason to the sale cancellation endpoint', async () => {
    vi.mocked(http.patch).mockResolvedValue({ data: { estado: 'Anulada' } } as never)

    await expect(cancelSale('sale-14', 'Producto equivocado')).resolves.toBeUndefined()
    expect(http.patch).toHaveBeenCalledWith(
      '/ventas/sale-14/anular',
      { motivo: 'Producto equivocado' },
      { mycellSkipGlobalErrorToast: true },
    )
  })

  it('rejects a missing or too-short cancellation reason before requesting the API', async () => {
    for (const reason of ['  ', 'mal']) {
      await expect(cancelSale('sale-14', reason)).rejects.toMatchObject({
        status: 400,
        fieldErrors: { cancellationReason: 'Escribe un motivo de al menos 5 caracteres.' },
      })
    }
    expect(http.patch).not.toHaveBeenCalled()
  })

  it('maps cancellation validation and already-cancelled errors', async () => {
    vi.mocked(http.patch).mockRejectedValueOnce(apiError(400, {
      errors: [{ loc: ['body', 'motivo'], msg: 'El motivo es obligatorio.' }],
    }) as never)
    await expect(cancelSale('sale-14', 'Motivo válido')).rejects.toMatchObject({
      status: 400,
      fieldErrors: { cancellationReason: 'El motivo es obligatorio.' },
    })

    vi.mocked(http.patch).mockRejectedValueOnce(apiError(409, { detail: 'Conflict' }) as never)
    await expect(cancelSale('sale-14', 'Motivo válido')).rejects.toMatchObject({
      status: 409,
      message: 'La venta ya fue anulada.',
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

  it('loads the manager daily sales and cash summary for the assigned local', async () => {
    vi.mocked(http.get).mockResolvedValue({
      data: {
        ventas: [
          {
            id_venta: 4,
            numero_venta: 1052,
            fecha: '2026-12-12',
            hora: '10:33',
            id_local: 'local-1',
            local: 'Local Centro',
            lineas: [{
              cantidad: 1,
              nombre_producto: 'Vidrio templado iPhone 13',
              dias_garantia: 15,
              fecha_vencimiento_garantia: '2026-12-27',
            }],
            vendedor: 'Kevin Arango',
            medio_pago: 'Efectivo',
            total: 23000,
            ganancia: 14000,
            estado: 'Activa',
          },
          {
            id_venta: 5,
            numero_venta: 1053,
            fecha: '2026-12-12',
            hora: '10:40',
            id_local: 'local-1',
            total: 10000,
            medio_pago: 'Transferencia',
            estado: 'Anulada',
          },
        ],
        resumen_caja: { ingresos: 23000, egresos: 4000, saldo: 19000 },
      },
    } as never)

    await expect(listDailySales('local-1', 'Local Centro')).resolves.toEqual({
      sales: [{
        id: '4',
        saleNumber: '1052',
        soldAt: '2026-12-12T10:33-05:00',
        localId: 'local-1',
        localName: 'Local Centro',
        lines: [{
          productName: 'Vidrio templado iPhone 13',
          quantity: 1,
          warrantyDays: 15,
          warrantyExpiresAt: '2026-12-27',
        }],
        sellerName: 'Kevin Arango',
        paymentMethodName: 'Efectivo',
        total: 23000,
        profit: 14000,
        status: 'Activa',
      }],
      cashSummary: { income: 23000, expenses: 4000, balance: 19000 },
    })
    expect(http.get).toHaveBeenCalledWith('/ventas/dia', {
      params: { local: 'local-1' },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('queries the owner history by local and date range', async () => {
    vi.mocked(http.get).mockResolvedValue({
      data: [{
        numero_venta: '1048',
        fecha: '2026-12-12',
        local: { id: 'local-1', nombre: 'Local Centro' },
        productos: [{ nombre: 'Funda iPhone 14 negra', cantidad: 2 }],
        vendedor: { nombre: 'Kevin Arango' },
        forma_pago: 'Efectivo',
        total: 40000,
        ganancia: 26000,
        estado: 'Activa',
      }],
    } as never)

    await expect(listSalesByDateRange(
      'local-1',
      '2026-12-05',
      '2026-12-12',
      'Local Centro',
    )).resolves.toMatchObject([{
      saleNumber: '1048',
      localId: 'local-1',
      localName: 'Local Centro',
      total: 40000,
      profit: 26000,
      lines: [{ productName: 'Funda iPhone 14 negra', quantity: 2 }],
    }])
    expect(http.get).toHaveBeenCalledWith('/ventas', {
      params: { local: 'local-1', desde: '2026-12-05', hasta: '2026-12-12' },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('preserves invalid-date and server errors from the range query', async () => {
    vi.mocked(http.get).mockRejectedValueOnce(apiError(400, {
      detail: 'El rango de fechas no es válido.',
    }) as never)
    await expect(listSalesByDateRange('local-1', '2026-12-12', '2026-12-05'))
      .rejects.toMatchObject({
        status: 400,
        message: 'El rango de fechas no es válido.',
      })

    vi.mocked(http.get).mockRejectedValueOnce(apiError(500, {
      message: 'Sensitive backend detail',
    }) as never)
    await expect(listSalesByDateRange('local-1', '2026-12-05', '2026-12-12'))
      .rejects.toMatchObject({
        status: 500,
        message: 'No fue posible consultar el historial de ventas. Intenta de nuevo.',
      })
  })

  it('preserves the cancellation reason in owner history records', async () => {
    vi.mocked(http.get).mockResolvedValue({
      data: [{
        id_venta: 8,
        numero_venta: '1049',
        fecha: '2026-12-12',
        local: { id: 'local-1', nombre: 'Local Centro' },
        total: 40000,
        estado: 'Anulada',
        motivo_anulacion: 'Se registró el producto equivocado',
      }],
    } as never)

    await expect(listSalesByDateRange('local-1', '2026-12-12', '2026-12-12'))
      .resolves.toMatchObject([{
        status: 'Anulada',
        cancellationReason: 'Se registró el producto equivocado',
      }])
  })

  it('looks up warranty data by sale number within the manager local', async () => {
    vi.mocked(http.get).mockResolvedValue({
      data: {
        venta: {
          numero_venta: '1048',
          fecha: '2026-12-12',
          lineas: [{
            nombre_producto: 'Funda iPhone 14 negra',
            cantidad: 1,
            dias_garantia: 30,
            fecha_vencimiento_garantia: '2027-01-11',
            garantia_vigente: true,
          }],
          total: 20000,
        },
      },
    } as never)

    await expect(findSaleByNumber('1048', 'local-1', 'Local Centro')).resolves.toMatchObject({
      saleNumber: '1048',
      soldAt: '2026-12-12',
      localId: 'local-1',
      lines: [{
        productName: 'Funda iPhone 14 negra',
        warrantyDays: 30,
        warrantyExpiresAt: '2027-01-11',
        warrantyCurrent: true,
      }],
    })
    expect(http.get).toHaveBeenCalledWith('/ventas/buscar', {
      params: { numero: '1048', local: 'local-1' },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('searches after-sales by receipt number with local scope', async () => {
    vi.mocked(http.get).mockResolvedValue({
      data: {
        numero_venta: '1048',
        fecha: '2026-12-12',
        id_local: 'local-1',
        local: 'Local Centro',
        total: 24000,
        estado: 'Activa',
        lineas: [{
          id_producto: 9,
          nombre_producto: 'Funda iPhone 14 negra',
          cantidad: 2,
          precio_unitario: 12000,
          dias_garantia: 30,
          unidades_reclamadas: 1,
        }],
      },
    } as never)

    await expect(findSaleForAfterSales('1048', 'local-1', 'Local Centro')).resolves.toMatchObject({
      saleNumber: '1048',
      localId: 'local-1',
      lines: [{
        productId: '9',
        unitPrice: 12000,
        warrantyDays: 30,
        claimedQuantity: 1,
      }],
    })
    expect(http.get).toHaveBeenCalledWith('/ventas/1048', {
      params: { local: 'local-1' },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('retains sale data and marks warranty expired for an API 410 response', async () => {
    vi.mocked(http.get).mockRejectedValue(apiError(410, {
      venta: {
        numero_venta: '1048',
        fecha: '2026-10-01',
        total: 12000,
        lineas: [{
          nombre_producto: 'Funda iPhone 14 negra',
          cantidad: 1,
          garantia_vigente: true,
        }],
      },
    }) as never)

    await expect(findSaleForAfterSales('1048', 'local-1')).resolves.toMatchObject({
      saleNumber: '1048',
      lines: [{ warrantyCurrent: false }],
    })
  })

  it('shows a not-found error for an unknown sale number', async () => {
    vi.mocked(http.get).mockRejectedValue(apiError(404, { detail: 'Not found' }) as never)

    await expect(findSaleByNumber('9999', 'local-1')).rejects.toMatchObject({
      status: 404,
      message: 'No encontramos una venta con ese número.',
    })
  })
})
