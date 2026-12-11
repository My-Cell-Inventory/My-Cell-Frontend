import { beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => vi.fn())

vi.mock('../../../shared/services/http', () => ({
  http: { get: request },
}))

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

import { ProductosServiceError, listPendingProducts, listPriceHistory } from './productosService'

describe('product API queries', () => {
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

  it('requests pending products for the selected local', async () => {
    request.mockResolvedValueOnce({
      data: [
        {
          id_producto: 31,
          nombre: 'Producto sin precio',
          id_categoria: 7,
          categoria: 'Accesorios',
          costo_promedio: 10000,
          margen: 120,
          precio_venta: null,
          stock_minimo: 3,
          dias_garantia: 30,
          stock_total: 4,
          activo: true,
        },
        {
          id_producto: 32,
          nombre: 'Producto disponible',
          id_categoria: 7,
          categoria: 'Accesorios',
          costo_promedio: 10000,
          margen: 120,
          precio_venta: 20000,
          stock_minimo: 3,
          dias_garantia: 30,
          stock_total: 4,
          activo: true,
        },
      ],
    })

    await expect(listPendingProducts('local-7')).resolves.toMatchObject([
      { id: '31', name: 'Producto sin precio', salePrice: null },
    ])
    expect(request).toHaveBeenCalledWith('/productos', {
      params: { pendientes: true, local: 'local-7' },
    })
  })

  it('surfaces pending-list server errors', async () => {
    request.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500, data: { message: 'No se pudo consultar pendientes' } },
    })

    await expect(listPendingProducts()).rejects.toMatchObject({
      status: 500,
      message: 'No se pudo consultar pendientes',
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
