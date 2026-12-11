import { beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => vi.fn())

vi.mock('../../../shared/services/http', () => ({
  http: { get: request },
}))

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

import { ProductosServiceError, listPriceHistory } from './productosService'

describe('product price history API', () => {
  beforeEach(() => {
    request.mockReset()
  })

  it('requests and maps the selected product history', async () => {
    request.mockResolvedValueOnce({
      data: [{
        campo: 'precio_venta',
        valor_anterior: 10000,
        valor_nuevo: 12000,
        cambiado_por: 'Marcela Ospina',
        cambiado_en: '2026-12-10T12:00:00.000Z',
      }],
    })

    await expect(listPriceHistory('producto 1')).resolves.toEqual([{
      id: 'producto 1-2026-12-10T12:00:00.000Z-0',
      productId: 'producto 1',
      date: '2026-12-10T12:00:00.000Z',
      userName: 'Marcela Ospina',
      productName: '',
      field: 'Precio',
      before: 10000,
      after: 12000,
    }])
    expect(request).toHaveBeenCalledWith('/productos/producto%201/historial-precios')
  })

  it('surfaces server errors so the screen can offer a retry', async () => {
    request.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500, data: { message: 'Error del servidor' } },
    })

    await expect(listPriceHistory('producto-1')).rejects.toMatchObject({
      status: 500,
      message: 'Error del servidor',
    })
  })

  it('rejects malformed history responses', async () => {
    request.mockResolvedValueOnce({
      data: [{
        campo: 'existencias',
        valor_anterior: 1,
        valor_nuevo: 2,
        cambiado_por: 'Marcela',
        cambiado_en: '2026-12-10T12:00:00.000Z',
      }],
    })

    await expect(listPriceHistory('producto-1')).rejects.toBeInstanceOf(ProductosServiceError)
  })
})
