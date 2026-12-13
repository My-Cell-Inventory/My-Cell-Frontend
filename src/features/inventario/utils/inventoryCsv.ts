import type { ProductCategory, ProductRecord } from '../../productos/types'
import type { ManualEntryLine } from '../types'
import { normalizeManualProductName } from './manualEntryValidation'

export interface CsvLoadDraft {
  supplierName: string
  documentNumber: string
  documentDate: string
  lines: ManualEntryLine[]
  totalCost: number
}

export interface CsvLoadParseResult {
  draft?: CsvLoadDraft
  errors: string[]
}

type CsvColumn =
  | 'proveedor'
  | 'numero_documento'
  | 'fecha_documento'
  | 'descripcion'
  | 'cantidad'
  | 'costo_unitario'
  | 'categoria'

const requiredColumns: CsvColumn[] = [
  'proveedor',
  'numero_documento',
  'fecha_documento',
  'descripcion',
  'cantidad',
  'costo_unitario',
]

function readCsvRows(content: string): { rows: string[][]; error?: string } {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let insideQuotes = false
  const source = content.replace(/^\uFEFF/, '')

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]
    if (insideQuotes) {
      if (character === '"' && source[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (character === '"') {
        insideQuotes = false
      } else {
        field += character
      }
      continue
    }

    if (character === '"' && field.length === 0) {
      insideQuotes = true
    } else if (character === '"') {
      return { rows: [], error: 'El archivo contiene comillas en una posición inválida.' }
    } else if (character === ',') {
      row.push(field)
      field = ''
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && source[index + 1] === '\n') index += 1
      row.push(field)
      if (row.some((cell) => cell.trim())) rows.push(row)
      row = []
      field = ''
    } else {
      field += character
    }
  }

  if (insideQuotes) return { rows: [], error: 'El archivo termina con una comilla sin cerrar.' }
  row.push(field)
  if (row.some((cell) => cell.trim())) rows.push(row)
  return { rows }
}

function normalizeHeader(value: string) {
  return normalizeManualProductName(value).replace(/\s+/g, '_')
}

function parseDocumentDate(value: string) {
  const trimmed = value.trim()
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  const localized = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed)
  const year = iso ? Number(iso[1]) : localized ? Number(localized[3]) : 0
  const month = iso ? Number(iso[2]) : localized ? Number(localized[2]) : 0
  const day = iso ? Number(iso[3]) : localized ? Number(localized[1]) : 0
  if (!year || !month || !day) return undefined

  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    return undefined
  }
  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`
}

export function parseInventoryLoadCsv(
  content: string,
  products: ProductRecord[],
  categories: ProductCategory[],
): CsvLoadParseResult {
  const parsedRows = readCsvRows(content)
  if (parsedRows.error) return { errors: [parsedRows.error] }
  const [header, ...rows] = parsedRows.rows
  if (!header || rows.length === 0) {
    return { errors: ['El archivo debe incluir encabezados y al menos una línea de producto.'] }
  }

  const normalizedHeaders = header.map(normalizeHeader)
  const columnIndexes = new Map<CsvColumn, number>()
  const knownColumns: CsvColumn[] = [...requiredColumns, 'categoria']
  normalizedHeaders.forEach((value, index) => {
    const column = knownColumns.find((candidate) => candidate === value)
    if (!column) return
    if (columnIndexes.has(column)) {
      columnIndexes.set(column, -1)
    } else {
      columnIndexes.set(column, index)
    }
  })

  const duplicateHeaders = [...columnIndexes.entries()]
    .filter(([, index]) => index === -1)
    .map(([column]) => column)
  if (duplicateHeaders.length) {
    return { errors: [`Hay encabezados repetidos: ${duplicateHeaders.join(', ')}.`] }
  }

  const missingColumns = requiredColumns.filter((column) => !columnIndexes.has(column))
  if (missingColumns.length) {
    return { errors: [`Faltan columnas requeridas: ${missingColumns.join(', ')}.`] }
  }

  const getCell = (cells: string[], column: CsvColumn) => {
    const index = columnIndexes.get(column)
    return index === undefined ? '' : (cells[index] ?? '').trim()
  }
  const errors: string[] = []
  const seenProducts = new Set<string>()
  const lines: ManualEntryLine[] = []
  let supplierName = ''
  let documentNumber = ''
  let documentDate = ''
  let hasDocumentNumber = false

  rows.forEach((cells, rowIndex) => {
    const rowNumber = rowIndex + 2
    const extraValues = cells.slice(header.length).filter((value) => value.trim())
    if (extraValues.length) {
      errors.push(`Fila ${rowNumber}: hay más valores que columnas en el encabezado.`)
      return
    }

    const rowSupplier = getCell(cells, 'proveedor')
    const rowDocumentNumber = getCell(cells, 'numero_documento')
    const rowDate = parseDocumentDate(getCell(cells, 'fecha_documento'))
    const productName = getCell(cells, 'descripcion').replace(/\s+/g, ' ')
    const quantityText = getCell(cells, 'cantidad')
    const unitCostText = getCell(cells, 'costo_unitario')
    const categoryName = getCell(cells, 'categoria')
    const quantity = Number(quantityText)
    const unitCost = Number(unitCostText)
    const rowErrors: string[] = []

    if (!rowSupplier) rowErrors.push('escribe el proveedor')
    if (!rowDate) rowErrors.push('la fecha del documento no es válida (usa AAAA-MM-DD)')
    if (!productName) rowErrors.push('escribe la descripción del producto')
    if (!quantityText || !Number.isInteger(quantity) || quantity <= 0) {
      rowErrors.push('la cantidad debe ser un entero mayor que cero')
    }
    if (!unitCostText || !Number.isFinite(unitCost) || unitCost <= 0) {
      rowErrors.push('el costo unitario debe ser mayor que cero')
    }

    if (rowSupplier && supplierName && normalizeManualProductName(rowSupplier) !== normalizeManualProductName(supplierName)) {
      rowErrors.push('todas las filas deben pertenecer al mismo proveedor')
    }
    if (!supplierName && rowSupplier) supplierName = rowSupplier
    if (rowDate && documentDate && rowDate !== documentDate) {
      rowErrors.push('todas las filas deben tener la misma fecha de documento')
    }
    if (!documentDate && rowDate) documentDate = rowDate
    if (hasDocumentNumber && rowDocumentNumber !== documentNumber) {
      rowErrors.push('todas las filas deben tener el mismo número de documento')
    }
    if (!hasDocumentNumber) {
      documentNumber = rowDocumentNumber
      hasDocumentNumber = true
    }

    const normalizedProductName = normalizeManualProductName(productName)
    if (normalizedProductName && seenProducts.has(normalizedProductName)) {
      rowErrors.push('la descripción está repetida en otra fila')
    }
    if (normalizedProductName) seenProducts.add(normalizedProductName)

    const existingProduct = products.find((product) => (
      normalizeManualProductName(product.name) === normalizedProductName
    ))
    if (existingProduct?.status === 'inactive') {
      rowErrors.push('el producto está inactivo; reactívalo antes de cargarlo')
    }

    const selectedCategory = categoryName
      ? categories.find((category) => (
        normalizeManualProductName(category.name) === normalizeManualProductName(categoryName)
      ))
      : undefined
    if (categoryName && !selectedCategory) {
      rowErrors.push(`no existe una categoría activa llamada "${categoryName}"`)
    } else if (selectedCategory?.status === 'inactive' && selectedCategory.id !== existingProduct?.categoryId) {
      rowErrors.push(`la categoría "${categoryName}" está inactiva`)
    }

    if (existingProduct && selectedCategory && selectedCategory.id !== existingProduct.categoryId) {
      rowErrors.push(`el producto existente pertenece a la categoría "${existingProduct.categoryName}"`)
    }
    if (!existingProduct && !categoryName) {
      rowErrors.push('indica una categoría para el producto nuevo')
    }

    if (rowErrors.length) {
      errors.push(`Fila ${rowNumber}: ${rowErrors.join('; ')}.`)
      return
    }

    const categoryId = existingProduct?.categoryId ?? selectedCategory?.id ?? ''
    const resolvedCategoryName = existingProduct?.categoryName ?? selectedCategory?.name ?? ''
    lines.push({
      productId: existingProduct?.id ?? '',
      productName: existingProduct?.name ?? productName,
      categoryId,
      categoryName: resolvedCategoryName,
      quantity,
      unitCost,
    })
  })

  if (!supplierName) errors.push('Indica el proveedor en el archivo.')
  if (!documentDate) errors.push('Indica una fecha válida en el archivo.')
  if (errors.length || lines.length !== rows.length) return { errors }

  return {
    draft: {
      supplierName,
      documentNumber,
      documentDate,
      lines,
      totalCost: lines.reduce((total, line) => total + line.quantity * line.unitCost, 0),
    },
    errors: [],
  }
}
