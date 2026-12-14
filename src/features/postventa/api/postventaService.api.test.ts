import { beforeEach, describe, expect, it, vi } from 'vitest'
import { http } from '../../../shared/services/http'
import type { AfterSalesOperationRequest } from '../types'
import { listAfterSalesRecords, registerAfterSalesOperation } from './postventaService'

vi.mock('../../../shared/services/http', () => ({
  http: {
    get: vi.fn(),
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
  defectDescription: 'No carga correctamente',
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
      returnedCondition: 'defective',
      defectDescription: 'No carga correctamente',
      detail: 'Con defecto de fábrica · se registra como garantía: No carga correctamente',
      priceDifference: 5000,
    })
    expect(http.post).toHaveBeenCalledWith('/postventas', {
      tipo: 'cambio',
      numero_venta: '1048',
      id_producto_devuelto: 'product-returned',
      id_producto_entregado: 'product-delivered',
      estado_devuelto: 'defectuoso',
      descripcion_defecto: 'No carga correctamente',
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

  it('registers a warranty without charging and omits an unselected replacement', async () => {
    vi.mocked(http.post).mockResolvedValueOnce({ data: {} } as never)

    await expect(registerAfterSalesOperation({
      ...exchangeRequest,
      type: 'Garantía',
      defectDescription: 'El equipo no carga',
      deliverReplacement: false,
    })).resolves.toMatchObject({
      type: 'Garantía',
      returnedProductName: 'Funda iPhone 14 negra',
      deliveredProductName: '',
      detail: 'Defecto: El equipo no carga',
      priceDifference: 0,
    })
    expect(http.post).toHaveBeenCalledWith('/postventas', {
      tipo: 'garantia',
      numero_venta: '1048',
      id_producto_devuelto: 'product-returned',
      descripcion_defecto: 'El equipo no carga',
    }, { mycellSkipGlobalErrorToast: true })
  })

  it('includes the selected replacement in a warranty request', async () => {
    vi.mocked(http.post).mockResolvedValueOnce({ data: { id: 21 } } as never)

    await registerAfterSalesOperation({
      ...exchangeRequest,
      type: 'Garantía',
      defectDescription: 'No enciende',
      deliverReplacement: true,
    })

    expect(vi.mocked(http.post).mock.calls[0]?.[1]).toMatchObject({
      tipo: 'garantia',
      id_producto_entregado: 'product-delivered',
      descripcion_defecto: 'No enciende',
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

    vi.mocked(http.post).mockRejectedValueOnce(apiError(400, {
      errors: [{ loc: ['body', 'descripcion_defecto'], msg: 'Describe el defecto.' }],
    }) as never)
    await expect(registerAfterSalesOperation({
      ...exchangeRequest,
      type: 'Garantía',
      defectDescription: 'No enciende',
      deliverReplacement: false,
    })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { defectDescription: 'Describe el defecto.' },
    })
  })

  it('lists post-sale records with local and date-range filters', async () => {
    vi.mocked(http.get).mockResolvedValueOnce({
      data: [{
        id_postventa: 31,
        tipo: 'cambio',
        numero_venta: '1048',
        nombre_producto_devuelto: 'Funda iPhone 14 negra',
        nombre_producto_entregado: 'Funda Samsung A54 transparente',
        estado_devuelto: 'defectuoso',
        descripcion_defecto: 'No carga correctamente',
        descripcion: 'Con defecto de fábrica · se registra como garantía',
        diferencia: -2100,
        registrado_en: '2026-12-12T14:00:00-05:00',
        nombre_local: 'Local Centro',
        registrado_por: 'Laura Gómez',
      }],
    } as never)

    await expect(listAfterSalesRecords(
      ['local-1'],
      '2026-12-01',
      '2026-12-12',
    )).resolves.toMatchObject([{
      type: 'Cambio',
      saleNumber: '1048',
      localId: 'local-1',
      returnedCondition: 'defective',
      defectDescription: 'No carga correctamente',
      priceDifference: -2100,
    }])
    expect(http.get).toHaveBeenCalledWith('/postventas', {
      params: {
        local: 'local-1',
        desde: '2026-12-01',
        hasta: '2026-12-12',
      },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('returns a retryable error for server failures and rejects malformed exchange success data', async () => {
    vi.mocked(http.post).mockRejectedValueOnce(apiError(500, {
      detail: 'Internal error',
    }) as never)
    await expect(registerAfterSalesOperation(exchangeRequest)).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible registrar el cambio. Intenta de nuevo.',
    })

    vi.mocked(http.post).mockRejectedValueOnce(apiError(500, {
      detail: 'Internal error',
    }) as never)
    await expect(registerAfterSalesOperation({
      ...exchangeRequest,
      type: 'Garantía',
      defectDescription: 'No carga',
      deliverReplacement: false,
    })).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible registrar la garantía. Intenta de nuevo.',
    })

    vi.mocked(http.post).mockResolvedValueOnce({ data: { diferencia: '5000' } } as never)
    await expect(registerAfterSalesOperation(exchangeRequest)).rejects.toMatchObject({
      status: 500,
      message: 'La respuesta del cambio no incluye una diferencia válida.',
    })
  })
})
