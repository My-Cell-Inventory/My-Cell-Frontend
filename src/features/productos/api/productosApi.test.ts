import { beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => ({
  get: vi.fn(),
  delete: vi.fn(),
}))

vi.mock('../../../shared/services/http', () => ({
  http: request,
}))

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

import {
  deleteProduct,
  ProductosServiceError,
  listCatalog,
  listPendingProducts,
  listPriceHistory,
} from './productosService'

describe('product API queries', () => {
  beforeEach(() => {
    request.get.mockReset()
    request.delete.mockReset()
  })

  it('requests and maps the selected product history', async () => {
    request.get.mockResolvedValueOnce({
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
    expect(request.get).toHaveBeenCalledWith('/productos/producto%201/historial-precios')
  })

  it('surfaces server errors so the screen can offer a retry', async () => {
    request.get.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500, data: { message: 'Error del servidor' } },
    })

    await expect(listPriceHistory('producto-1')).rejects.toMatchObject({
      status: 500,
      message: 'Error del servidor',
    })
  })

  it('loads the manager catalog for the assigned local and only maps name and sale price', async () => {
    request.get.mockResolvedValueOnce({
      data: [{
        id_producto: 41,
        nombre: 'Funda iPhone',
        precio_venta: 12000,
        costo_promedio: 4500,
        margen: 167,
        stock_total: 24,
      }],
    })

    await expect(listCatalog('local-7')).resolves.toEqual([{
      id: '41',
      name: 'Funda iPhone',
      salePrice: 12000,
    }])
    expect(request.get).toHaveBeenCalledWith('/catalogo', {
      params: { local: 'local-7' },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('maps forbidden manager catalog access to the required message', async () => {
    request.get.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 403, data: { message: 'Acceso denegado' } },
    })

    await expect(listCatalog('local-7')).rejects.toMatchObject({
      status: 403,
      message: 'No tienes permiso',
    })
  })

  it('surfaces catalog server failures for the screen retry action', async () => {
    request.get.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500, data: { message: 'Servicio no disponible' } },
    })

    await expect(listCatalog('local-7')).rejects.toMatchObject({
      status: 500,
      message: 'Servicio no disponible',
    })
  })

  it('requests pending products for the selected local', async () => {
    request.get.mockResolvedValueOnce({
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
    expect(request.get).toHaveBeenCalledWith('/productos', {
      params: { pendientes: true, local: 'local-7' },
    })
  })

  it('surfaces pending-list server errors', async () => {
    request.get.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500, data: { message: 'No se pudo consultar pendientes' } },
    })

    await expect(listPendingProducts()).rejects.toMatchObject({
      status: 500,
      message: 'No se pudo consultar pendientes',
    })
  })

  it('rejects malformed history responses', async () => {
    request.get.mockResolvedValueOnce({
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

  it('deletes a product through its encoded API resource id', async () => {
    request.delete.mockResolvedValueOnce({ status: 200 })

    await expect(deleteProduct({
      id: 'product 1',
      name: 'Producto 1',
      categoryId: 'category-1',
      categoryName: 'Accesorios',
      averageCost: 0,
      margin: null,
      salePrice: null,
      minimumStock: 0,
      warrantyDays: 0,
      stockTotal: 0,
      status: 'active',
      hasMovements: false,
    })).resolves.toBeUndefined()

    expect(request.delete).toHaveBeenCalledWith('/productos/product%201', {
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('preserves the API conflict when the product has movements', async () => {
    request.delete.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 409, data: { message: 'El producto tiene movimientos' } },
    })

    await expect(deleteProduct({
      id: 'product-1',
      name: 'Producto 1',
      categoryId: 'category-1',
      categoryName: 'Accesorios',
      averageCost: 0,
      margin: null,
      salePrice: null,
      minimumStock: 0,
      warrantyDays: 0,
      stockTotal: 0,
      status: 'active',
      hasMovements: true,
    })).rejects.toMatchObject({
      status: 409,
      message: 'El producto tiene movimientos',
    })
  })
})
