import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: true,
}))

import {
  listInventory,
  listProductKardex,
  registerInitialInventory,
  registerManualEntry,
} from './inventarioService'
import {
  adjustDemoStock,
  applyDemoStockExit,
  listProducts,
  reconcileDemoStock,
} from '../../productos/api/productosService'

describe('demo inventory movements', () => {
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

  it('records initial inventory as a kardex movement', async () => {
    await registerInitialInventory({
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      lines: [{
        productId: 'demo-product-1',
        productName: 'Funda iPhone 14 negra',
        categoryName: 'Fundas',
        quantity: 3,
        unitCost: 4500,
      }],
    })

    await expect(listProductKardex('demo-product-1')).resolves.toEqual([
      expect.objectContaining({
        type: 'Inventario inicial',
        quantity: 3,
        origin: 'Inventario inicial · Local Centro',
      }),
    ])
  })

  it('uses the selected local average cost when calculating inventory value', async () => {
    const products = await listProducts('all')
    localStorage.setItem('mycell_demo_products', JSON.stringify(products.map((product) => (
      product.id === 'demo-product-1'
        ? {
          ...product,
          averageCostByLocal: {
            ...product.averageCostByLocal,
            'demo-local-centro': 6000,
            'demo-local-unicentro': 4000,
          },
        }
        : product
    ))))

    await expect(listInventory('demo-local-centro')).resolves.toContainEqual(
      expect.objectContaining({
        productId: 'demo-product-1',
        stock: 24,
        averageCost: 6000,
        totalValue: 144000,
      }),
    )
  })

  it('includes sales, damage, and physical-count adjustments in the kardex', async () => {
    applyDemoStockExit('demo-local-centro', [{
      productId: 'demo-product-1',
      quantity: 1,
    }], {
      type: 'Venta',
      origin: 'Venta #1051',
    })
    adjustDemoStock('demo-local-centro', [{
      productId: 'demo-product-1',
      quantityDelta: -1,
    }], {
      type: 'Producto dañado',
      origin: 'Producto dañado · Kevin',
    })
    reconcileDemoStock('demo-local-centro', [{
      productId: 'demo-product-1',
      systemStock: 22,
      countedStock: 23,
    }])

    await expect(listProductKardex('demo-product-1')).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'Venta', quantity: -1, origin: 'Venta #1051' }),
        expect.objectContaining({ type: 'Producto dañado', quantity: -1 }),
        expect.objectContaining({
          type: 'Ajuste de inventario físico',
          quantity: 1,
          origin: 'Conteo físico',
        }),
      ]),
    )
  })

  it('keeps cancelled entries visible in kardex with a reversing movement', async () => {
    localStorage.setItem('mycell_demo_inventory_loads', JSON.stringify([{
      id: 'load-cancelled',
      supplierId: 'demo-supplier-green-tech',
      supplierName: 'Green Tech',
      documentNumber: 'REM-12',
      documentDate: '2026-12-10',
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      lines: [{
        productId: 'demo-product-1',
        productName: 'Funda iPhone 14 negra',
        categoryId: 'cat-fundas',
        categoryName: 'Fundas',
        quantity: 2,
        unitCost: 4000,
      }],
      totalCost: 8000,
      createdAt: '2026-12-10T10:00:00.000Z',
      status: 'cancelled',
      cancellationReason: 'Carga duplicada',
      cancelledAt: '2026-12-11T10:00:00.000Z',
    }]))

    await expect(listProductKardex('demo-product-1')).resolves.toEqual([
      expect.objectContaining({
        type: 'Anulación de entrada',
        quantity: -2,
        recordedAt: '2026-12-11T10:00:00.000Z',
        origin: 'Carga REM-12 · Green Tech · Carga duplicada',
      }),
      expect.objectContaining({
        type: 'Entrada',
        quantity: 2,
        recordedAt: '2026-12-10T10:00:00.000Z',
      }),
    ])
  })

  it('allows the same supplier document to be registered after its previous load was cancelled', async () => {
    localStorage.setItem('mycell_demo_inventory_loads', JSON.stringify([{
      id: 'load-cancelled',
      supplierId: 'demo-supplier-green-tech',
      supplierName: 'Green Tech',
      documentNumber: 'REM-12',
      documentDate: '2026-12-10',
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      lines: [],
      totalCost: 0,
      createdAt: '2026-12-10T10:00:00.000Z',
      status: 'cancelled',
    }]))

    await expect(registerManualEntry({
      supplierId: 'demo-supplier-green-tech',
      supplierName: 'Green Tech',
      documentNumber: 'REM-12',
      documentDate: '2026-12-11',
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      lines: [{
        productId: 'demo-product-1',
        categoryId: 'cat-fundas',
        productName: 'Funda iPhone 14 negra',
        categoryName: 'Fundas',
        quantity: 1,
        unitCost: 4500,
      }],
    })).resolves.toMatchObject({ documentNumber: 'REM-12', status: 'active' })
  })

  it('creates a new uncategorized product as pending when registering a load', async () => {
    await registerManualEntry({
      supplierId: 'demo-supplier-green-tech',
      supplierName: 'Green Tech',
      documentNumber: 'REM-NEW',
      documentDate: '2026-12-11',
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      lines: [{
        productId: '',
        categoryId: '',
        productName: 'Cargador USB-C recién llegado',
        categoryName: '',
        quantity: 2,
        unitCost: 8000,
      }],
    })

    await expect(listProducts('all')).resolves.toContainEqual(
      expect.objectContaining({
        name: 'Cargador USB-C recién llegado',
        categoryId: '',
        salePrice: null,
        stockByLocal: { 'demo-local-centro': 2, 'demo-local-unicentro': 0 },
        hasMovements: true,
      }),
    )
  })
})
