import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createCategory,
  createProduct,
  applyDemoStockEntry,
  applyDemoStockExit,
  returnDemoStockExit,
  deleteProduct,
  deleteCategory,
  getProductCost,
  listCategories,
  listPendingProducts,
  listPriceHistory,
  listProducts,
  ProductosServiceError,
  reverseDemoStockEntry,
  updateCategory,
  updateCategoryStatus,
  updateProduct,
  updateProductStatus,
} from './productosService'

describe('productos service', () => {
  beforeEach(() => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, String(value)),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    })
    vi.stubGlobal('window', {
      setTimeout: (callback: () => void) => {
        callback()
        return 0
      },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lists the seeded catalog and categories', async () => {
    const [products, categories] = await Promise.all([listProducts(), listCategories()])
    expect(products.length).toBeGreaterThan(0)
    expect(categories.length).toBeGreaterThan(0)
  })

  it('lists only active products without a sale price as pending', async () => {
    await expect(listPendingProducts()).resolves.toMatchObject([
      { id: 'demo-product-8', status: 'active', salePrice: null },
    ])
  })

  it('loads the cost for a product and selected local', async () => {
    await expect(getProductCost('demo-product-1', 'demo-local-centro')).resolves.toEqual({
      averageCost: 4500,
      margin: 167,
      suggestedPrice: 12015,
    })
  })

  it('keeps per-local stock and identifies the low-stock example from the prototype', async () => {
    const products = await listProducts()
    const first = products.find((product) => product.id === 'demo-product-1')
    const lowStock = products.find((product) => product.id === 'demo-product-5')

    expect(first?.stockByLocal?.['demo-local-unicentro']).toBe(18)
    expect(lowStock?.stockByLocal?.['demo-local-unicentro']).toBe(3)
    expect(lowStock?.minimumStock).toBe(5)
  })

  it('adds demo load quantities to local stock and recalculates average cost', async () => {
    const product = (await listProducts()).find((item) => item.id === 'demo-product-1')
    if (!product) throw new Error('Expected seeded product')

    applyDemoStockEntry('demo-local-centro', [{
      productId: product.id,
      quantity: 5,
      unitCost: 5000,
    }])

    const updated = (await listProducts()).find((item) => item.id === product.id)
    expect(updated).toMatchObject({
      stockTotal: 47,
      stockByLocal: {
        'demo-local-centro': 29,
        'demo-local-unicentro': 18,
      },
      averageCost: 4553,
      hasMovements: true,
    })

  })

  it('calculates and returns the average cost independently for each local', async () => {
    applyDemoStockEntry('demo-local-centro', [{
      productId: 'demo-product-1',
      quantity: 5,
      unitCost: 5000,
    }])
    applyDemoStockEntry('demo-local-unicentro', [{
      productId: 'demo-product-1',
      quantity: 2,
      unitCost: 7000,
    }])

    await expect(getProductCost('demo-product-1', 'demo-local-centro')).resolves.toMatchObject({
      averageCost: 4586,
    })
    await expect(getProductCost('demo-product-1', 'demo-local-unicentro')).resolves.toMatchObject({
      averageCost: 4750,
    })

    const [centroProducts, unicentroProducts] = await Promise.all([
      listProducts('demo-local-centro'),
      listProducts('demo-local-unicentro'),
    ])
    expect(centroProducts.find((product) => product.id === 'demo-product-1')?.averageCost).toBe(4586)
    expect(unicentroProducts.find((product) => product.id === 'demo-product-1')?.averageCost).toBe(4750)
  })

  it('restores a local average cost when a demo load is reversed', async () => {
    applyDemoStockEntry('demo-local-centro', [{
      productId: 'demo-product-1',
      quantity: 5,
      unitCost: 5000,
    }])
    reverseDemoStockEntry('demo-local-centro', [{
      productId: 'demo-product-1',
      quantity: 5,
      unitCost: 5000,
    }])

    await expect(getProductCost('demo-product-1', 'demo-local-centro')).resolves.toMatchObject({
      averageCost: 4500,
    })
    await expect(getProductCost('demo-product-1', 'demo-local-unicentro')).resolves.toMatchObject({
      averageCost: 4500,
    })
  })

  it('subtracts demo sale quantities from the selected local without changing average cost', async () => {
    applyDemoStockExit('demo-local-centro', [{
      productId: 'demo-product-1',
      quantity: 2,
    }])

    const updated = (await listProducts()).find((product) => product.id === 'demo-product-1')
    expect(updated).toMatchObject({
      stockTotal: 40,
      stockByLocal: {
        'demo-local-centro': 22,
        'demo-local-unicentro': 18,
      },
      averageCost: 4500,
      hasMovements: true,
    })
  })

  it('returns cancelled demo sale quantities to the original local', async () => {
    applyDemoStockExit('demo-local-centro', [{
      productId: 'demo-product-1',
      quantity: 2,
    }])

    returnDemoStockExit('demo-local-centro', [{
      productId: 'demo-product-1',
      quantity: 2,
    }])

    const restored = (await listProducts()).find((product) => product.id === 'demo-product-1')
    expect(restored).toMatchObject({
      stockTotal: 42,
      stockByLocal: {
        'demo-local-centro': 24,
        'demo-local-unicentro': 18,
      },
      averageCost: 4500,
    })
  })

  it('rejects a demo sale that exceeds local stock without changing inventory', async () => {
    expect(() => applyDemoStockExit('demo-local-centro', [{
      productId: 'demo-product-1',
      quantity: 25,
    }])).toThrow('No se pudo completar la venta')

    const unchanged = (await listProducts()).find((product) => product.id === 'demo-product-1')
    expect(unchanged?.stockByLocal?.['demo-local-centro']).toBe(24)
  })

  it('reverses a demo carga and rejects a reversal that would make stock negative', async () => {
    applyDemoStockEntry('demo-local-centro', [{
      productId: 'demo-product-1',
      quantity: 5,
      unitCost: 5000,
    }])
    reverseDemoStockEntry('demo-local-centro', [{
      productId: 'demo-product-1',
      quantity: 5,
      unitCost: 5000,
    }])
    const afterReversal = (await listProducts()).find((item) => item.id === 'demo-product-1')
    expect(afterReversal?.stockByLocal?.['demo-local-centro']).toBe(24)
    expect(afterReversal?.stockTotal).toBe(42)
    expect(afterReversal?.averageCost).toBe(4500)

    expect(() => reverseDemoStockEntry('demo-local-centro', [{
      productId: 'demo-product-1',
      quantity: 25,
      unitCost: 4500,
    }])).toThrow('No se puede anular: algún producto quedaría con stock negativo')
    const afterRejectedReversal = (await listProducts()).find((item) => item.id === 'demo-product-1')
    expect(afterRejectedReversal?.stockByLocal?.['demo-local-centro']).toBe(24)
  })

  it('restores seeded per-local stock for products saved before local stock was added', async () => {
    const products = await listProducts()
    const legacyProducts = products.map((product) => {
      const legacyProduct = { ...product }
      delete legacyProduct.stockByLocal
      return legacyProduct
    })
    localStorage.setItem('mycell_demo_products', JSON.stringify(legacyProducts))

    const migratedProducts = await listProducts()
    expect(migratedProducts.find((product) => product.id === 'demo-product-1')?.stockByLocal).toEqual({
      'demo-local-centro': 24,
      'demo-local-unicentro': 18,
    })
  })

  it('returns price and margin changes for the selected product only', async () => {
    const products = await listProducts()
    const product = products.find((item) => item.id === 'demo-product-1')
    if (!product) throw new Error('Expected seeded product')
    localStorage.setItem('mycell_user', JSON.stringify({ name: 'Dueño de prueba' }))

    await updateProduct(product, {
      name: product.name,
      categoryId: product.categoryId,
      margin: (product.margin ?? 0) + 1,
      salePrice: (product.salePrice ?? 0) + 100,
      minimumStock: product.minimumStock,
      warrantyDays: product.warrantyDays,
    })

    const records = await listPriceHistory(product.id)
    expect(records).toHaveLength(2)
    expect(records.map((record) => record.field).sort()).toEqual(['Margen', 'Precio'])
    expect(records.every((record) => record.productId === product.id)).toBe(true)
    expect(records.every((record) => record.userName === 'Dueño de prueba')).toBe(true)
    await expect(listPriceHistory('demo-product-2')).resolves.toEqual([])
  })

  it('keeps showing saved demo history entries without a product id', async () => {
    const products = await listProducts()
    const product = products.find((item) => item.id === 'demo-product-1')
    if (!product) throw new Error('Expected seeded product')
    localStorage.setItem('mycell_demo_price_history', JSON.stringify([{
      id: 'legacy-price-change',
      date: '2026-12-10T12:00:00.000Z',
      userName: 'Marcela Ospina',
      productName: product.name,
      field: 'Precio',
      before: 10000,
      after: 12000,
    }]))

    await expect(listPriceHistory(product.id)).resolves.toMatchObject([
      { id: 'legacy-price-change', field: 'Precio', before: 10000, after: 12000 },
    ])
  })

  it('returns not found when a product has no registered cost', async () => {
    await expect(getProductCost('unknown-product', 'demo-local-centro')).rejects.toMatchObject({
      status: 404,
    })
  })

  it('creates, renames, and deletes an unused category', async () => {
    const created = await createCategory('  Accesorios   premium ', 125)
    expect(created).toMatchObject({
      name: 'Accesorios premium',
      defaultMargin: 125,
      status: 'active',
    })

    const updated = await updateCategory(created.id, {
      name: 'Accesorios de lujo',
      defaultMargin: 150,
    })
    expect(updated).toMatchObject({
      name: 'Accesorios de lujo',
      defaultMargin: 150,
    })

    await deleteCategory(updated.id, 0)
    await expect(listCategories()).resolves.not.toContainEqual(
      expect.objectContaining({ id: created.id }),
    )
  })

  it('does not allow deleting a category that contains products', async () => {
    await expect(deleteCategory('cat-fundas', 2)).rejects.toMatchObject({
      status: 409,
      message: 'No puedes eliminar esta categoría porque tiene productos asignados. Reasígnalos primero.',
    })
  })

  it('rejects duplicate category names', async () => {
    await expect(createCategory(' fundas ', 100)).rejects.toMatchObject({
      status: 409,
      fieldErrors: { name: 'Ya existe una categoría con ese nombre.' },
    })
  })

  it('deactivates categories and prevents assigning them to new products', async () => {
    const category = await createCategory('Repuestos', 110)
    const inactive = await updateCategoryStatus(category, 'inactive')
    expect(inactive.status).toBe('inactive')

    await expect(createProduct({
      name: 'Pantalla de prueba',
      categoryId: category.id,
      margin: 110,
      salePrice: null,
      minimumStock: 1,
      warrantyDays: 0,
    })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { categoryId: 'Selecciona una categoría activa.' },
    })
  })

  it('creates a product as pending when it has no sale price', async () => {
    const created = await createProduct({
      name: 'Producto pendiente',
      categoryId: 'cat-fundas',
      margin: 150,
      salePrice: null,
      minimumStock: 5,
      warrantyDays: 30,
    })

    expect(created).toMatchObject({
      name: 'Producto pendiente',
      categoryName: 'Fundas',
      salePrice: null,
      status: 'active',
      stockTotal: 0,
    })
  })

  it('rejects fractional stock thresholds and warranty durations', async () => {
    await expect(createProduct({
      name: 'Producto con valores fraccionarios',
      categoryId: 'cat-fundas',
      margin: 100,
      salePrice: null,
      minimumStock: 1.5,
      warrantyDays: 2.5,
    })).rejects.toMatchObject({
      status: 400,
      fieldErrors: {
        minimumStock: 'Ingresa un número entero igual o mayor a cero.',
        warrantyDays: 'Ingresa un número entero igual o mayor a cero.',
      },
    })
  })

  it('rejects duplicate names ignoring accents and extra spaces', async () => {
    await expect(createProduct({
      name: '  Funda   iPhone 14 negra ',
      categoryId: 'cat-fundas',
      margin: 167,
      salePrice: 12000,
      minimumStock: 10,
      warrantyDays: 30,
    })).rejects.toBeInstanceOf(ProductosServiceError)

    await expect(createProduct({
      name: '  Funda   iPhone 14 negra ',
      categoryId: 'cat-fundas',
      margin: 167,
      salePrice: 12000,
      minimumStock: 10,
      warrantyDays: 30,
    })).rejects.toMatchObject({
      status: 409,
      fieldErrors: {
        name: 'Ya existe un producto con ese nombre.',
      },
    })
  })

  it('edits and deactivates a product', async () => {
    const products = await listProducts()
    const product = products.find((item) => item.id === 'demo-product-1')
    if (!product) throw new Error('Expected seeded product')

    const updated = await updateProduct(product, {
      name: 'Funda iPhone 14 azul',
      categoryId: 'cat-fundas',
      margin: 180,
      salePrice: 13000,
      minimumStock: 12,
      warrantyDays: 45,
    })
    expect(updated).toMatchObject({
      name: 'Funda iPhone 14 azul',
      margin: 180,
      salePrice: 13000,
      minimumStock: 12,
      warrantyDays: 45,
    })

    const inactive = await updateProductStatus(updated, 'inactive')
    expect(inactive.status).toBe('inactive')
  })

  it('deletes products without movements and blocks products with movements', async () => {
    const created = await createProduct({
      name: 'Producto sin movimientos',
      categoryId: 'cat-fundas',
      margin: 100,
      salePrice: null,
      minimumStock: 0,
      warrantyDays: 0,
    })

    await expect(deleteProduct(created)).resolves.toBeUndefined()
    await expect(listProducts()).resolves.not.toContainEqual(
      expect.objectContaining({ id: created.id }),
    )

    const products = await listProducts()
    const productWithMovements = products.find((product) => product.hasMovements)
    if (!productWithMovements) throw new Error('Expected seeded product with movements')

    await expect(deleteProduct(productWithMovements)).rejects.toMatchObject({
      status: 409,
      message: 'El producto tiene movimientos.',
    })
  })
})
