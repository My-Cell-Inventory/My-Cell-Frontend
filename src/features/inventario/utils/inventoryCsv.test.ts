import { describe, expect, it } from 'vitest'
import type { ProductCategory, ProductRecord } from '../../productos/types'
import { parseInventoryLoadCsv } from './inventoryCsv'

const categories: ProductCategory[] = [
  { id: 'cat-fundas', name: 'Fundas', defaultMargin: 120, status: 'active' },
  { id: 'cat-protectores', name: 'Protectores', defaultMargin: 150, status: 'active' },
]

const products: ProductRecord[] = [{
  id: 'product-1',
  name: 'Funda iPhone 14 negra',
  categoryId: 'cat-fundas',
  categoryName: 'Fundas',
  averageCost: 4500,
  margin: 100,
  salePrice: 9000,
  minimumStock: 5,
  warrantyDays: 30,
  stockTotal: 10,
  status: 'active',
  hasMovements: true,
}]

describe('parseInventoryLoadCsv', () => {
  it('parses the supplied CSV format and reuses an existing product', () => {
    const csv = [
      'proveedor,numero_documento,fecha_documento,descripcion,cantidad,costo_unitario,categoria',
      'ProvX,REM-001,2026-11-26,Funda iPhone 14 negra,50,4500,Fundas',
    ].join('\r\n')

    expect(parseInventoryLoadCsv(csv, products, categories)).toMatchObject({
      errors: [],
      draft: {
        supplierName: 'ProvX',
        documentNumber: 'REM-001',
        documentDate: '2026-11-26',
        totalCost: 225000,
        lines: [{
          productId: 'product-1',
          productName: 'Funda iPhone 14 negra',
          categoryId: 'cat-fundas',
          quantity: 50,
          unitCost: 4500,
        }],
      },
    })
  })

  it('supports quoted commas and localized dates', () => {
    const csv = [
      'proveedor,numero_documento,fecha_documento,descripcion,cantidad,costo_unitario,categoría',
      'Distribuidor,REM-2,26/11/2026,"Protector, vidrio premium",2,1200,Protectores',
    ].join('\n')

    expect(parseInventoryLoadCsv(csv, products, categories)).toMatchObject({
      errors: [],
      draft: {
        documentDate: '2026-11-26',
        lines: [{ productName: 'Protector, vidrio premium', categoryId: 'cat-protectores' }],
      },
    })
  })

  it('allows a missing document number for later duplicate-warning review', () => {
    const csv = [
      'proveedor,numero_documento,fecha_documento,descripcion,cantidad,costo_unitario,categoria',
      'ProvX,,2026-11-26,Funda iPhone 14 negra,2,4500,',
    ].join('\n')

    expect(parseInventoryLoadCsv(csv, products, categories)).toMatchObject({
      errors: [],
      draft: {
        documentNumber: '',
        documentDate: '2026-11-26',
        lines: [{ productId: 'product-1', categoryId: 'cat-fundas' }],
      },
    })
  })

  it('accepts a new product without the optional category column', () => {
    const csv = [
      'proveedor,numero_documento,fecha_documento,descripcion,cantidad,costo_unitario',
      'ProvX,REM-1,2026-11-26,Cargador USB-C,2,4500',
    ].join('\n')

    expect(parseInventoryLoadCsv(csv, products, categories)).toMatchObject({
      errors: [],
      draft: {
        lines: [{
          productId: '',
          productName: 'Cargador USB-C',
          categoryId: '',
          categoryName: '',
        }],
      },
    })
  })

  it('rejects repeated product descriptions regardless of case and accents', () => {
    const csv = [
      'proveedor,numero_documento,fecha_documento,descripcion,cantidad,costo_unitario,categoria',
      'ProvX,REM-1,2026-11-26,Funda iPhone 14 negra,2,4500,Fundas',
      'ProvX,REM-1,2026-11-26,FÚNDA iPhone 14 negra,1,4500,Fundas',
    ].join('\n')

    expect(parseInventoryLoadCsv(csv, products, categories).errors).toContain(
      'Fila 3: la descripción está repetida en otra fila.',
    )
  })

  it('rejects inconsistent document metadata and invalid quantities', () => {
    const csv = [
      'proveedor,numero_documento,fecha_documento,descripcion,cantidad,costo_unitario,categoria',
      'ProvX,REM-1,2026-11-26,Funda iPhone 14 negra,0,4500,Fundas',
      'Otro proveedor,REM-2,2026-11-27,Funda iPhone 14 negra,1,4500,Fundas',
    ].join('\n')

    const result = parseInventoryLoadCsv(csv, products, categories)
    expect(result.draft).toBeUndefined()
    expect(result.errors).toContain('Fila 2: la cantidad debe ser un entero mayor que cero.')
    expect(result.errors).toContain('Fila 3: todas las filas deben pertenecer al mismo proveedor; todas las filas deben tener la misma fecha de documento; todas las filas deben tener el mismo número de documento; la descripción está repetida en otra fila.')
  })

  it('rejects unclosed quotes and missing required headers', () => {
    expect(parseInventoryLoadCsv('proveedor,descripcion\nProvX,"Funda', products, categories).errors).toEqual([
      'El archivo termina con una comilla sin cerrar.',
    ])
    expect(parseInventoryLoadCsv('proveedor,descripcion\nProvX,Funda', products, categories).errors).toEqual([
      'Faltan columnas requeridas: numero_documento, fecha_documento, cantidad, costo_unitario.',
    ])
  })
})
