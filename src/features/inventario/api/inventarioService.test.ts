import { beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
  post: vi.fn(),
}))

const productService = vi.hoisted(() => ({
  applyDemoStockEntry: vi.fn(),
  createProduct: vi.fn(),
  listProducts: vi.fn(),
  reverseDemoStockEntry: vi.fn(),
}))

vi.mock('../../../shared/services/http', () => ({
  http: request,
}))

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

vi.mock('../../productos/api/productosService', () => ({
  ...productService,
}))

import {
  confirmCsvLoad,
  cancelManualLoad,
  InventarioServiceError,
  downloadLoadTemplate,
  listInventory,
  listManualLoads,
  listProductKardex,
  listSuppliers,
  registerInitialInventory,
  registerManualEntry,
  uploadCsvPreview,
} from './inventarioService'

const manualEntry = {
  supplierId: 'supplier-8',
  supplierName: 'Distribuidora Móvil Plus',
  documentNumber: 'REM-2318',
  documentDate: '2026-12-11',
  localId: 'local-2',
  localName: 'Local Centro',
  lines: [{
    productId: 'product-4',
    categoryId: 'category-2',
    productName: 'Funda iPhone',
    categoryName: 'Fundas',
    quantity: 3,
    unitCost: 4500,
  }],
}

describe('manual inventory entry API', () => {
  beforeEach(() => {
    request.get.mockReset()
    request.patch.mockReset()
    request.post.mockReset()
    productService.applyDemoStockEntry.mockReset()
    productService.createProduct.mockReset()
    productService.listProducts.mockReset()
    productService.reverseDemoStockEntry.mockReset()
  })

  it('loads active suppliers using their API ids', async () => {
    request.get.mockResolvedValueOnce({
      data: {
        proveedores: [
          { id_proveedor: 8, nombre: 'Distribuidora Móvil Plus', activo: true },
          { id_proveedor: 9, nombre: 'Proveedor inactivo', activo: false },
        ],
      },
    })

    await expect(listSuppliers()).resolves.toEqual([
      { id: '8', name: 'Distribuidora Móvil Plus' },
    ])
    expect(request.get).toHaveBeenCalledWith('/proveedores')
  })

  it('loads inventory rows and totals for the selected local', async () => {
    request.get.mockResolvedValueOnce({
      data: [{
        id_producto: 41,
        nombre: 'Funda iPhone',
        stock: 3,
        costo_promedio: 4500,
        valor_total: 13500,
      }],
    })

    await expect(listInventory('local-2')).resolves.toEqual([{
      productId: '41',
      name: 'Funda iPhone',
      stock: 3,
      averageCost: 4500,
      totalValue: 13500,
    }])
    expect(request.get).toHaveBeenCalledWith('/inventario', {
      params: { local: 'local-2' },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('rejects invalid inventory responses and missing local selection', async () => {
    await expect(listInventory('all')).rejects.toMatchObject({ status: 400 })
    expect(request.get).not.toHaveBeenCalled()

    request.get.mockResolvedValueOnce({ data: [{ id_producto: 41, nombre: 'Funda' }] })
    await expect(listInventory('local-2')).rejects.toMatchObject({ status: 500 })
  })

  it('loads and maps a product kardex', async () => {
    request.get.mockResolvedValueOnce({
      data: [{
        tipo: 'Entrada',
        cantidad: 3,
        registrado_en: '2026-12-11T10:30:00Z',
        origen: 'Carga REM-2318',
      }],
    })

    await expect(listProductKardex('product-4')).resolves.toEqual([{
      type: 'Entrada',
      quantity: 3,
      recordedAt: '2026-12-11T10:30:00Z',
      origin: 'Carga REM-2318',
    }])
    expect(request.get).toHaveBeenCalledWith(
      '/inventario/product-4/kardex',
      { mycellSkipGlobalErrorToast: true },
    )
  })

  it('surfaces kardex API errors and rejects malformed responses', async () => {
    request.get.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500, data: { message: 'Servicio no disponible' } },
    })
    await expect(listProductKardex('product-4')).rejects.toMatchObject({
      status: 500,
      message: 'Servicio no disponible',
    })

    request.get.mockResolvedValueOnce({ data: [{ tipo: 'Entrada' }] })
    await expect(listProductKardex('product-4')).rejects.toMatchObject({ status: 500 })
  })

  it('cancels a carga with its required reason', async () => {
    request.patch.mockResolvedValueOnce({ data: { ok: true } })

    await expect(cancelManualLoad({
      ...manualEntry,
      id: 'load-12',
      totalCost: 13500,
      createdAt: '2026-12-11',
    }, '  Error de registro  ')).resolves.toMatchObject({
      id: 'load-12',
      status: 'cancelled',
      cancellationReason: 'Error de registro',
    })
    expect(request.patch).toHaveBeenCalledWith(
      '/cargas/load-12/anular',
      { motivo: 'Error de registro' },
      { mycellSkipGlobalErrorToast: true },
    )
  })

  it('requires a reason before sending a carga cancellation', async () => {
    await expect(cancelManualLoad({
      ...manualEntry,
      id: 'load-12',
      totalCost: 13500,
      createdAt: '2026-12-11',
    }, '  ')).rejects.toMatchObject({
      status: 400,
      message: 'Escribe el motivo de anulación.',
    })
    expect(request.patch).not.toHaveBeenCalled()
  })

  it.each([
    [400, 'No se puede anular: algún producto quedaría con stock negativo'],
    [409, 'La carga ya no está activa'],
    [500, 'No fue posible anular la carga. Intenta de nuevo.'],
  ])('maps cancellation HTTP %i to the expected error', async (status, message) => {
    request.patch.mockRejectedValueOnce({
      isAxiosError: true,
      response: {
        status,
        data: status === 400
          ? { code: 'stock_negative', message: 'Algunos productos quedarían con stock negativo.' }
          : status === 409
            ? { message: 'La carga ya no está activa' }
            : {},
      },
    })

    await expect(cancelManualLoad({
      ...manualEntry,
      id: 'load-12',
      totalCost: 13500,
      createdAt: '2026-12-11',
    }, 'Error de registro')).rejects.toMatchObject({ status, message })
  })

  it('registers initial inventory with the carga body type and local lines', async () => {
    request.post.mockResolvedValueOnce({ data: { id_carga: 88 } })
    const initialRequest = {
      localId: 'local-2',
      localName: 'Local Centro',
      lines: [{
        productId: 'product-4',
        productName: 'Funda iPhone',
        categoryName: 'Fundas',
        quantity: 20,
        unitCost: 4000,
      }],
    }

    await expect(registerInitialInventory(initialRequest)).resolves.toMatchObject({
      id: '88',
      localId: 'local-2',
      totalCost: 80000,
    })
    expect(request.post).toHaveBeenCalledWith('/cargas', {
      tipo: 'inventario_inicial',
      id_local: 'local-2',
      lineas: [{
        id_producto: 'product-4',
        cantidad: 20,
        costo_unitario: 4000,
      }],
    }, { mycellSkipGlobalErrorToast: true })
  })

  it('does not send empty product ids for new CSV products in confirmation', async () => {
    request.post.mockResolvedValueOnce({ data: { id_carga: 78 } })
    const mixedEntry = {
      ...manualEntry,
      lines: [
        ...manualEntry.lines,
        {
          productId: '',
          categoryId: 'category-new',
          productName: 'Audífono nuevo',
          categoryName: 'Audio',
          quantity: 2,
          unitCost: 3000,
        },
      ],
    }

    await expect(confirmCsvLoad(mixedEntry, 'preview-token-mixed')).resolves.toMatchObject({
      id: '78',
    })
    expect(request.post).toHaveBeenCalledWith('/cargas/confirm', {
      id_local: 'local-2',
      file_token: 'preview-token-mixed',
      lineas: [{
        id_producto: 'product-4',
        cantidad: 3,
        costo_unitario: 4500,
      }],
    }, { mycellSkipGlobalErrorToast: true })
  })

  it('maps duplicate initial inventory to the required message', async () => {
    request.post.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 409 },
    })

    await expect(registerInitialInventory({
      localId: 'local-2',
      localName: 'Local Centro',
      lines: [{
        productId: 'product-4',
        productName: 'Funda iPhone',
        categoryName: 'Fundas',
        quantity: 20,
        unitCost: 4000,
      }],
    })).rejects.toMatchObject({
      status: 409,
      message: 'Este local ya tiene inventario inicial.',
    })
  })

  it('downloads the load template as a CSV blob', async () => {
    const blob = new Blob(['proveedor,descripcion'], { type: 'text/csv' })
    request.get.mockResolvedValueOnce({ data: blob })

    await expect(downloadLoadTemplate()).resolves.toBe(blob)
    expect(request.get).toHaveBeenCalledWith('/cargas/plantilla', {
      responseType: 'blob',
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('reports template download failures for retry UI', async () => {
    request.get.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500 },
    })

    await expect(downloadLoadTemplate()).rejects.toMatchObject({
      status: 500,
      message: 'No se pudo descargar la plantilla',
    })
  })

  it('uploads the CSV and destination local to the preview endpoint', async () => {
    const file = new File(['descripcion,cantidad'], 'carga.csv', { type: 'text/csv' })
    const onProgress = vi.fn()
    request.post.mockResolvedValueOnce({
      data: {
        productos_nuevos: [{ nombre: 'Producto nuevo' }],
        productos_existentes: [{ nombre: 'Funda iPhone' }],
        errores: [],
        total: 225000,
        file_token: 'preview-token-2',
      },
    })

    await expect(uploadCsvPreview(file, 'local-2', onProgress)).resolves.toEqual({
      newProductCount: 1,
      existingProductCount: 1,
      errors: [],
      total: 225000,
      fileToken: 'preview-token-2',
    })

    expect(request.post).toHaveBeenCalledWith(
      '/cargas/preview',
      expect.any(FormData),
      expect.objectContaining({
        headers: { 'Content-Type': 'multipart/form-data' },
        mycellSkipGlobalErrorToast: true,
        onUploadProgress: expect.any(Function),
      }),
    )
    const formData = request.post.mock.calls[0]?.[1] as FormData
    expect(formData.get('file')).toMatchObject({
      name: file.name,
      size: file.size,
      type: file.type,
    })
    expect(formData.get('id_local')).toBe('local-2')
  })

  it('rejects a CSV preview that has no confirmation token', async () => {
    request.post.mockResolvedValueOnce({
      data: {
        productos_nuevos: [],
        productos_existentes: [{ nombre: 'Funda iPhone' }],
        errores: [],
        total: 13500,
      },
    })

    await expect(uploadCsvPreview(new File(['data'], 'carga.csv'), 'local-2')).rejects.toMatchObject({
      status: 500,
      message: 'La vista previa no generó un token para confirmar la carga. Vuelve a validar el archivo.',
    })
  })

  it.each([
    [400, 'El archivo no tiene el formato esperado'],
    [413, 'El archivo excede el tamaño permitido'],
    [500, 'No fue posible validar el archivo CSV. Intenta de nuevo.'],
  ])('maps CSV preview HTTP %i to the expected error', async (status, message) => {
    request.post.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status },
    })

    await expect(
      uploadCsvPreview(new File(['data'], 'carga.csv'), 'local-2'),
    ).rejects.toMatchObject<Partial<InventarioServiceError>>({ status, message })
  })

  it('confirms a preview with the documented body and returns 201 load data', async () => {
    request.post.mockResolvedValueOnce({ data: { id_carga: 77 } })

    await expect(confirmCsvLoad(manualEntry, 'preview-token-123')).resolves.toMatchObject({
      id: '77',
      localId: 'local-2',
      totalCost: 13500,
    })
    expect(request.post).toHaveBeenCalledWith('/cargas/confirm', {
      id_local: 'local-2',
      file_token: 'preview-token-123',
      lineas: [{
        id_producto: 'product-4',
        cantidad: 3,
        costo_unitario: 4500,
      }],
    }, { mycellSkipGlobalErrorToast: true })
  })

  it.each([
    [400, 'Corrige los errores resaltados en las filas antes de confirmar.'],
    [409, 'Esta carga ya fue registrada.'],
    [500, 'No fue posible registrar la carga.'],
  ])('maps confirm CSV HTTP %i', async (status, message) => {
    request.post.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status },
    })

    await expect(confirmCsvLoad(manualEntry, 'preview-token')).rejects.toMatchObject({
      status,
      message,
    })
  })

  it('preserves a cancellation 400 message when it is not a stock negative error', async () => {
    request.patch.mockRejectedValueOnce({
      isAxiosError: true,
      response: {
        status: 400,
        data: { code: 'invalid_reason', message: 'El motivo de anulación no es válido.' },
      },
    })

    await expect(cancelManualLoad({
      ...manualEntry,
      id: 'load-12',
      totalCost: 13500,
      createdAt: '2026-12-11',
    }, 'Error')).rejects.toMatchObject({
      status: 400,
      message: 'El motivo de anulación no es válido.',
    })
  })

  it('rejects CSV uploads without a destination local', async () => {
    await expect(
      uploadCsvPreview(new File(['data'], 'carga.csv'), ''),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Selecciona el local de destino.',
    })
    expect(request.post).not.toHaveBeenCalled()
  })

  it('sends the documented carga body and maps the created record', async () => {
    request.get.mockResolvedValueOnce({ data: { cargas: [] } })
    request.post.mockResolvedValueOnce({ data: { id_carga: 27 } })

    await expect(registerManualEntry(manualEntry)).resolves.toMatchObject({
      id: '27',
      supplierName: 'Distribuidora Móvil Plus',
      totalCost: 13500,
    })
    expect(request.post).toHaveBeenCalledWith('/cargas', {
      id_proveedor: 'supplier-8',
      numero_documento: 'REM-2318',
      fecha_documento: '2026-12-11',
      id_local: 'local-2',
      lineas: [{
        id_producto: 'product-4',
        cantidad: 3,
        costo_unitario: 4500,
      }],
    }, { mycellSkipGlobalErrorToast: true })
  })

  it('sends a new supplier name with the carga so the operation can create both atomically', async () => {
    request.get
      .mockResolvedValueOnce({ data: { proveedores: [] } })
      .mockResolvedValueOnce({ data: { cargas: [] } })
    request.post.mockResolvedValueOnce({ data: { id_carga: 29 } })

    await expect(registerManualEntry({
      ...manualEntry,
      supplierId: '',
      supplierName: '  Proveedor Nuevo ',
    })).resolves.toMatchObject({
      supplierId: '',
      supplierName: 'Proveedor Nuevo',
      id: '29',
    })

    expect(request.post).toHaveBeenCalledTimes(1)
    expect(request.post).toHaveBeenCalledWith('/cargas', expect.objectContaining({
      nombre_proveedor: 'Proveedor Nuevo',
    }), { mycellSkipGlobalErrorToast: true })
  })

  it('reuses a registered supplier when its typed name matches ignoring accents and case', async () => {
    request.get
      .mockResolvedValueOnce({
        data: { proveedores: [{ id_proveedor: 8, nombre: 'Distribuidora Móvil Plus', activo: true }] },
      })
      .mockResolvedValueOnce({ data: { cargas: [] } })
    request.post.mockResolvedValueOnce({ data: { id_carga: 30 } })

    await expect(registerManualEntry({
      ...manualEntry,
      supplierId: '',
      supplierName: '  distribuidora movil plus ',
    })).resolves.toMatchObject({
      supplierId: '8',
      supplierName: 'Distribuidora Móvil Plus',
    })

    expect(request.post).toHaveBeenCalledTimes(1)
    expect(request.post).toHaveBeenCalledWith('/cargas', expect.objectContaining({
      id_proveedor: '8',
    }), { mycellSkipGlobalErrorToast: true })
  })

  it('sends new product data in the same carga operation', async () => {
    request.get.mockResolvedValueOnce({ data: { cargas: [] } })
    request.post.mockResolvedValueOnce({ data: { id_carga: 28 } })
    const newProductEntry = {
      ...manualEntry,
      lines: [{
        ...manualEntry.lines[0],
        productId: '',
        productName: 'Funda iPhone 15 azul',
      }],
    }

    await registerManualEntry(newProductEntry)

    expect(request.post).toHaveBeenCalledWith('/cargas', expect.objectContaining({
      lineas: [{
        nombre_producto: 'Funda iPhone 15 azul',
        id_categoria: 'category-2',
        cantidad: 3,
        costo_unitario: 4500,
      }],
    }), { mycellSkipGlobalErrorToast: true })
    expect(productService.createProduct).not.toHaveBeenCalled()
  })

  it('loads persistent load history and maps its detail lines', async () => {
    request.get.mockResolvedValueOnce({
      data: {
        cargas: [{
          id_carga: 32,
          proveedor: { id_proveedor: 8, nombre: 'Green Tech' },
          numero_documento: 'REM-42',
          fecha_documento: '2026-12-10',
          fecha_registro: '2026-12-11T12:00:00.000Z',
          local: { id_local: 2, nombre: 'Local Centro' },
          lineas: [{
            id_producto: 9,
            nombre_producto: 'Funda nueva',
            categoria: 'Fundas',
            cantidad: 3,
            costo_unitario: 4500,
          }],
          total: 13500,
          estado: 'Activa',
        }],
      },
    })

    await expect(listManualLoads()).resolves.toMatchObject([{
      id: '32',
      supplierName: 'Green Tech',
      localId: '2',
      localName: 'Local Centro',
      totalCost: 13500,
      lines: [{
        productId: '9',
        productName: 'Funda nueva',
        categoryName: 'Fundas',
      }],
    }])
    expect(request.get).toHaveBeenCalledWith('/cargas', {
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('maps the listed-load API contract when it omits line details and local ids', async () => {
    request.get.mockResolvedValueOnce({
      data: [{
        id_carga: 33,
        proveedor: 'Proveedor Uno',
        numero_documento: 'FAC-33',
        fecha: '2026-12-10',
        local: 'Local Centro',
        total: 25000,
        estado: 'Anulada',
      }],
    })

    await expect(listManualLoads()).resolves.toMatchObject([{
      id: '33',
      supplierName: 'Proveedor Uno',
      documentNumber: 'FAC-33',
      documentDate: '2026-12-10',
      localId: 'Local Centro',
      localName: 'Local Centro',
      totalCost: 25000,
      status: 'cancelled',
      lines: [],
    }])
    expect(request.get).toHaveBeenCalledWith('/cargas', {
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('surfaces load-list API failures for the retry empty state', async () => {
    request.get.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500, data: { message: 'No disponible' } },
    })

    await expect(listManualLoads()).rejects.toMatchObject({
      status: 500,
      message: 'No disponible',
    })
  })

  it('blocks duplicate loads before creating any new product', async () => {
    request.get.mockResolvedValueOnce({
      data: {
        cargas: [{
          id_carga: 26,
          id_proveedor: 'supplier-8',
          proveedor: 'Distribuidora Móvil Plus',
          numero_documento: 'rem-2318',
          fecha_documento: '2026-12-10',
          id_local: 'local-2',
          local: 'Local Centro',
          lineas: [],
          total: 0,
          estado: 'Activa',
        }],
      },
    })
    const newProductEntry = {
      ...manualEntry,
      lines: [{ ...manualEntry.lines[0], productId: '' }],
    }

    await expect(registerManualEntry(newProductEntry)).rejects.toMatchObject({
      status: 409,
      message: 'Ya existe una carga con este documento para el proveedor.',
    })
    expect(productService.createProduct).not.toHaveBeenCalled()
    expect(request.post).not.toHaveBeenCalled()
  })

  it('does not block a load without a document number on blank-number duplicates', async () => {
    request.get.mockResolvedValueOnce({
      data: {
        cargas: [{
          id_carga: 31,
          id_proveedor: 'supplier-8',
          proveedor: 'Distribuidora Móvil Plus',
          numero_documento: null,
          fecha_documento: '2026-12-10',
          id_local: 'local-2',
          local: 'Local Centro',
          lineas: [],
          total: 0,
          estado: 'Activa',
        }],
      },
    })
    request.post.mockResolvedValueOnce({ data: { id_carga: 32 } })

    await expect(registerManualEntry({
      ...manualEntry,
      documentNumber: '',
    })).resolves.toMatchObject({ id: '32', documentNumber: '' })
  })

  it('maps duplicate documents to the inline duplicate error', async () => {
    request.get.mockResolvedValueOnce({ data: { cargas: [] } })
    request.post.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 409, data: { message: 'Duplicado' } },
    })

    await expect(registerManualEntry(manualEntry)).rejects.toMatchObject<Partial<InventarioServiceError>>({
      status: 409,
      message: 'Ya existe una carga con este documento para el proveedor.',
      fieldErrors: {
        documentNumber: 'Ya existe una carga con este documento para el proveedor.',
      },
    })
  })

  it('maps API validation errors for individual lines', async () => {
    request.get.mockResolvedValueOnce({ data: { cargas: [] } })
    request.post.mockRejectedValueOnce({
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          detail: [{
            loc: ['body', 'lineas', 0, 'cantidad'],
            msg: 'Debe ser mayor a cero',
          }],
        },
      },
    })

    await expect(registerManualEntry(manualEntry)).rejects.toMatchObject({
      status: 400,
      lineErrors: { 0: { quantity: 'Debe ser mayor a cero' } },
    })
  })
})
