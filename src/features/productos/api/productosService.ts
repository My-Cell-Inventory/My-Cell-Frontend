import axios from 'axios'
import { http } from '../../../shared/services/http'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { calculateSuggestedPrice } from '../utils/suggestedPrice'
import type {
  PriceHistoryRecord,
  ProductCategory,
  CatalogProduct,
  ProductCost,
  ProductFormValues,
  DemoStockMovementMetadata,
  ProductRecord,
  ProductStatus,
} from '../types'

const productsStorageKey = 'mycell_demo_products'
const categoriesStorageKey = 'mycell_demo_product_categories'
const historyStorageKey = 'mycell_demo_price_history'
const demoDelayMs = 250

const initialCategories: ProductCategory[] = [
  { id: 'cat-fundas', name: 'Fundas', defaultMargin: 150, status: 'active' },
  { id: 'cat-protectores', name: 'Protectores', defaultMargin: 200, status: 'active' },
  { id: 'cat-cargadores', name: 'Cargadores', defaultMargin: 90, status: 'active' },
  { id: 'cat-cables', name: 'Cables', defaultMargin: 120, status: 'active' },
  { id: 'cat-audio', name: 'Audio', defaultMargin: 100, status: 'active' },
  { id: 'cat-accesorios', name: 'Accesorios', defaultMargin: 140, status: 'active' },
]

const initialProducts: ProductRecord[] = [
  { id: 'demo-product-1', name: 'Funda iPhone 14 negra', categoryId: 'cat-fundas', categoryName: 'Fundas', averageCost: 4500, margin: 167, salePrice: 12000, minimumStock: 10, warrantyDays: 30, stockTotal: 42, stockByLocal: { 'demo-local-centro': 24, 'demo-local-unicentro': 18 }, status: 'active', hasMovements: true },
  { id: 'demo-product-2', name: 'Funda Samsung A54 transparente', categoryId: 'cat-fundas', categoryName: 'Fundas', averageCost: 3800, margin: 161, salePrice: 9900, minimumStock: 10, warrantyDays: 30, stockTotal: 21, stockByLocal: { 'demo-local-centro': 6, 'demo-local-unicentro': 15 }, status: 'active', hasMovements: true },
  { id: 'demo-product-3', name: 'Vidrio templado iPhone 13', categoryId: 'cat-protectores', categoryName: 'Protectores', averageCost: 2500, margin: 220, salePrice: 8000, minimumStock: 15, warrantyDays: 15, stockTotal: 72, stockByLocal: { 'demo-local-centro': 40, 'demo-local-unicentro': 32 }, status: 'active', hasMovements: true },
  { id: 'demo-product-4', name: 'Vidrio templado Samsung A14', categoryId: 'cat-protectores', categoryName: 'Protectores', averageCost: 2200, margin: 218, salePrice: 7000, minimumStock: 15, warrantyDays: 15, stockTotal: 34, stockByLocal: { 'demo-local-centro': 9, 'demo-local-unicentro': 25 }, status: 'active', hasMovements: true },
  { id: 'demo-product-5', name: 'Cargador rápido 20W USB-C', categoryId: 'cat-cargadores', categoryName: 'Cargadores', averageCost: 18000, margin: 94, salePrice: 35000, minimumStock: 5, warrantyDays: 90, stockTotal: 15, stockByLocal: { 'demo-local-centro': 12, 'demo-local-unicentro': 3 }, status: 'active', hasMovements: true },
  { id: 'demo-product-6', name: 'Cable USB-C a Lightning 1 m', categoryId: 'cat-cables', categoryName: 'Cables', averageCost: 6500, margin: 131, salePrice: 15000, minimumStock: 8, warrantyDays: 60, stockTotal: 34, stockByLocal: { 'demo-local-centro': 20, 'demo-local-unicentro': 14 }, status: 'active', hasMovements: true },
  { id: 'demo-product-7', name: 'Audífonos Bluetooth TWS Pro', categoryId: 'cat-audio', categoryName: 'Audio', averageCost: 32000, margin: 103, salePrice: 65000, minimumStock: 4, warrantyDays: 180, stockTotal: 12, stockByLocal: { 'demo-local-centro': 7, 'demo-local-unicentro': 5 }, status: 'active', hasMovements: true },
  { id: 'demo-product-8', name: 'Power bank 10.000 mAh', categoryId: 'cat-cargadores', categoryName: 'Cargadores', averageCost: 38000, margin: null, salePrice: null, minimumStock: 3, warrantyDays: 180, stockTotal: 9, stockByLocal: { 'demo-local-centro': 5, 'demo-local-unicentro': 4 }, status: 'active', hasMovements: true },
]

export class ProductosServiceError extends Error {
  readonly status: number
  readonly fieldErrors: Partial<Record<'name' | 'categoryId' | 'margin' | 'salePrice' | 'minimumStock' | 'warrantyDays', string>>

  constructor(
    message: string,
    status: number,
    fieldErrors: Partial<Record<'name' | 'categoryId' | 'margin' | 'salePrice' | 'minimumStock' | 'warrantyDays', string>> = {},
  ) {
    super(message)
    this.name = 'ProductosServiceError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

function waitForDemo() {
  return new Promise<void>((resolve) => window.setTimeout(resolve, demoDelayMs))
}

function readJson<T>(key: string, fallback: T[], isValid: (value: unknown) => value is T): T[] {
  try {
    const stored = localStorage.getItem(key)
    if (!stored) return fallback
    const parsed: unknown = JSON.parse(stored)
    return Array.isArray(parsed) && parsed.every(isValid) ? parsed : fallback
  } catch {
    return fallback
  }
}

function isCategory(value: unknown): value is ProductCategory {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<ProductCategory>
  return typeof item.id === 'string'
    && typeof item.name === 'string'
    && typeof item.defaultMargin === 'number'
    && (item.status === undefined || item.status === 'active' || item.status === 'inactive')
}

function isProduct(value: unknown): value is ProductRecord {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<ProductRecord>
  return typeof item.id === 'string'
    && typeof item.name === 'string'
    && typeof item.categoryId === 'string'
    && typeof item.categoryName === 'string'
    && typeof item.averageCost === 'number'
    && (item.averageCostByLocal === undefined || (
      Boolean(item.averageCostByLocal)
      && Object.values(item.averageCostByLocal).every((cost) => (
        typeof cost === 'number' && Number.isFinite(cost) && cost >= 0
      ))
    ))
    && (item.margin === null || typeof item.margin === 'number')
    && (item.salePrice === null || typeof item.salePrice === 'number')
    && typeof item.minimumStock === 'number'
    && typeof item.warrantyDays === 'number'
    && typeof item.stockTotal === 'number'
    && (item.stockByLocal === undefined || (
      Boolean(item.stockByLocal)
      && Object.values(item.stockByLocal).every((stock) => typeof stock === 'number')
    ))
    && (item.status === 'active' || item.status === 'inactive')
    && typeof item.hasMovements === 'boolean'
}

function isHistory(value: unknown): value is PriceHistoryRecord {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<PriceHistoryRecord>
  return typeof item.id === 'string'
    && (item.productId === undefined || typeof item.productId === 'string')
    && typeof item.date === 'string'
    && typeof item.userName === 'string'
    && typeof item.productName === 'string'
    && (item.field === 'Precio' || item.field === 'Margen')
    && (item.before === null || typeof item.before === 'string' || (typeof item.before === 'number' && Number.isFinite(item.before)))
    && (item.after === null || typeof item.after === 'string' || (typeof item.after === 'number' && Number.isFinite(item.after)))
}

function readProducts() {
  return readJson(productsStorageKey, initialProducts, isProduct).map((product) => {
    const seededProduct = initialProducts.find((seed) => seed.id === product.id)
    const stockByLocal = product.stockByLocal ?? seededProduct?.stockByLocal
    const averageCostByLocal = product.averageCostByLocal
      ?? Object.fromEntries(Object.keys(stockByLocal ?? {}).map((localId) => (
        [localId, product.averageCost]
      )))
    return {
      ...product,
      ...(stockByLocal ? { stockByLocal } : {}),
      averageCostByLocal,
    }
  })
}

function readCategories() {
  return readJson(categoriesStorageKey, initialCategories, isCategory)
    .map((category) => ({ ...category, status: category.status ?? 'active' }))
}

function readHistory() {
  return readJson(historyStorageKey, [], isHistory)
}

function writeProducts(products: ProductRecord[]) {
  localStorage.setItem(productsStorageKey, JSON.stringify(products))
}

export function getProductAverageCost(product: ProductRecord, localId?: string) {
  return localId && localId !== 'all'
    ? product.averageCostByLocal?.[localId] ?? product.averageCost
    : product.averageCost
}

function addDemoStockMovement(
  product: ProductRecord,
  localId: string,
  quantity: number,
  metadata: DemoStockMovementMetadata,
): ProductRecord['demoStockMovements'] {
  if (quantity === 0) return product.demoStockMovements
  const movement = {
    id: `demo-movement-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    localId,
    type: metadata.type,
    quantity,
    recordedAt: metadata.recordedAt ?? new Date().toISOString(),
    origin: metadata.origin,
  }
  return [...(product.demoStockMovements ?? []), movement]
}

export function applyDemoStockEntry(
  localId: string,
  lines: Array<{ productId: string; quantity: number; unitCost: number }>,
) {
  const products = readProducts()
  const updatedProducts = [...products]

  lines.forEach((line) => {
    if (!localId || !Number.isInteger(line.quantity) || line.quantity <= 0
      || !Number.isFinite(line.unitCost) || line.unitCost <= 0) {
      throw new ProductosServiceError('La cantidad y el costo de entrada no son válidos.', 400)
    }
    const index = updatedProducts.findIndex((product) => product.id === line.productId)
    if (index < 0) {
      throw new ProductosServiceError('Uno de los productos ya no está disponible.', 400)
    }

    const product = updatedProducts[index]
    const currentLocalStock = product.stockByLocal?.[localId] ?? 0
    const currentLocalAverageCost = getProductAverageCost(product, localId)
    const nextStockByLocal = {
      ...product.stockByLocal,
      [localId]: currentLocalStock + line.quantity,
    }
    const nextStockTotal = product.stockTotal + line.quantity
    const averageCost = nextStockTotal > 0
      ? Math.round((product.averageCost * product.stockTotal + line.unitCost * line.quantity) / nextStockTotal)
      : line.unitCost
    const averageCostByLocal = {
      ...product.averageCostByLocal,
      [localId]: currentLocalStock + line.quantity > 0
        ? Math.round(
          (currentLocalAverageCost * currentLocalStock + line.unitCost * line.quantity)
          / (currentLocalStock + line.quantity),
        )
        : line.unitCost,
    }
    updatedProducts[index] = {
      ...product,
      averageCost,
      averageCostByLocal,
      stockTotal: nextStockTotal,
      stockByLocal: nextStockByLocal,
      hasMovements: true,
    }
  })

  writeProducts(updatedProducts)
}

export function applyDemoStockExit(
  localId: string,
  lines: Array<{ productId: string; quantity: number }>,
  metadata: DemoStockMovementMetadata = { type: 'Venta', origin: 'Venta' },
) {
  const products = readProducts()
  const quantitiesByProduct = new Map<string, number>()

  lines.forEach((line) => {
    quantitiesByProduct.set(
      line.productId,
      (quantitiesByProduct.get(line.productId) ?? 0) + line.quantity,
    )
  })

  for (const [productId, quantity] of quantitiesByProduct) {
    const product = products.find((candidate) => candidate.id === productId)
    if (
      !product
      || product.status !== 'active'
      || product.salePrice === null
      || (product.stockByLocal?.[localId] ?? 0) < quantity
      || product.stockTotal < quantity
    ) {
      throw new ProductosServiceError('No se pudo completar la venta', 422)
    }
  }

  writeProducts(products.map((product) => {
    const quantity = quantitiesByProduct.get(product.id)
    if (!quantity) return product
    const localStock = product.stockByLocal?.[localId] ?? 0
    return {
      ...product,
      stockTotal: product.stockTotal - quantity,
      stockByLocal: {
        ...product.stockByLocal,
        [localId]: localStock - quantity,
      },
      demoStockMovements: addDemoStockMovement(product, localId, -quantity, metadata),
      hasMovements: true,
    }
  }))
}

export function returnDemoStockExit(
  localId: string,
  lines: Array<{ productId: string; quantity: number }>,
  metadata: DemoStockMovementMetadata = {
    type: 'Devolución por venta anulada',
    origin: 'Venta anulada',
  },
) {
  const products = readProducts()
  const quantitiesByProduct = new Map<string, number>()

  lines.forEach((line) => {
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      throw new ProductosServiceError('No se puede devolver una cantidad de stock no válida.', 400)
    }
    quantitiesByProduct.set(
      line.productId,
      (quantitiesByProduct.get(line.productId) ?? 0) + line.quantity,
    )
  })

  for (const productId of quantitiesByProduct.keys()) {
    if (!products.some((product) => product.id === productId)) {
      throw new ProductosServiceError('Uno de los productos ya no está disponible.', 400)
    }
  }

  writeProducts(products.map((product) => {
    const quantity = quantitiesByProduct.get(product.id)
    if (!quantity) return product
    const localStock = product.stockByLocal?.[localId] ?? 0
    return {
      ...product,
      stockTotal: product.stockTotal + quantity,
      stockByLocal: {
        ...product.stockByLocal,
        [localId]: localStock + quantity,
      },
      demoStockMovements: addDemoStockMovement(product, localId, quantity, metadata),
      hasMovements: true,
    }
  }))
}

export function adjustDemoStock(
  localId: string,
  adjustments: Array<{ productId: string; quantityDelta: number }>,
  metadata: DemoStockMovementMetadata = { type: 'Ajuste de inventario', origin: 'Ajuste' },
) {
  const products = readProducts()
  const deltaByProduct = new Map<string, number>()

  adjustments.forEach(({ productId, quantityDelta }) => {
    if (!Number.isInteger(quantityDelta)) {
      throw new ProductosServiceError('La cantidad del ajuste de stock no es válida.', 400)
    }
    deltaByProduct.set(productId, (deltaByProduct.get(productId) ?? 0) + quantityDelta)
  })

  for (const [productId, delta] of deltaByProduct) {
    const product = products.find((candidate) => candidate.id === productId)
    const localStock = product?.stockByLocal?.[localId] ?? 0
    if (!product || !localId) {
      throw new ProductosServiceError('No fue posible actualizar el stock del producto.', 400)
    }
    if (delta < 0 && (
      product.status !== 'active'
      || product.salePrice === null
      || localStock + delta < 0
      || product.stockTotal + delta < 0
    )) {
      throw new ProductosServiceError('No hay unidades disponibles en este local.', 422)
    }
  }

  writeProducts(products.map((product) => {
    const delta = deltaByProduct.get(product.id)
    if (!delta) return product
    const localStock = product.stockByLocal?.[localId] ?? 0
    return {
      ...product,
      stockTotal: product.stockTotal + delta,
      stockByLocal: {
        ...product.stockByLocal,
        [localId]: localStock + delta,
      },
      demoStockMovements: addDemoStockMovement(product, localId, delta, metadata),
      hasMovements: true,
    }
  }))
}

export function reconcileDemoStock(
  localId: string,
  counts: Array<{ productId: string; systemStock: number; countedStock: number }>,
  metadata: DemoStockMovementMetadata = {
    type: 'Ajuste de inventario físico',
    origin: 'Conteo físico',
  },
) {
  const products = readProducts()
  const countByProduct = new Map<string, { systemStock: number; countedStock: number }>()

  counts.forEach(({ productId, systemStock, countedStock }) => {
    if (
      !productId
      || countByProduct.has(productId)
      || !Number.isInteger(systemStock)
      || systemStock < 0
      || !Number.isInteger(countedStock)
      || countedStock < 0
    ) {
      throw new ProductosServiceError('Las cantidades del conteo físico no son válidas.', 400)
    }
    countByProduct.set(productId, { systemStock, countedStock })
  })

  for (const [productId, count] of countByProduct) {
    const product = products.find((candidate) => candidate.id === productId)
    const localStock = product?.stockByLocal?.[localId] ?? 0
    if (!product || !localId || product.status !== 'active') {
      throw new ProductosServiceError('Uno de los productos ya no está disponible.', 409)
    }
    if (localStock !== count.systemStock) {
      throw new ProductosServiceError(
        'El stock cambió desde que iniciaste el conteo. Actualiza el conteo e intenta de nuevo.',
        409,
      )
    }
    if (product.stockTotal - localStock + count.countedStock < 0) {
      throw new ProductosServiceError('El stock total del producto no puede ser negativo.', 409)
    }
  }

  writeProducts(products.map((product) => {
    const count = countByProduct.get(product.id)
    if (!count) return product
    const quantityDelta = count.countedStock - count.systemStock
    return {
      ...product,
      stockTotal: product.stockTotal + quantityDelta,
      stockByLocal: {
        ...product.stockByLocal,
        [localId]: count.countedStock,
      },
      demoStockMovements: addDemoStockMovement(product, localId, quantityDelta, metadata),
      hasMovements: true,
    }
  }))
}

export function reverseDemoStockEntry(
  localId: string,
  lines: Array<{ productId: string; quantity: number; unitCost: number }>,
) {
  const products = readProducts()
  const reversalsByProduct = new Map<string, { quantity: number; value: number }>()
  lines.forEach((line) => {
    const current = reversalsByProduct.get(line.productId) ?? { quantity: 0, value: 0 }
    reversalsByProduct.set(
      line.productId,
      {
        quantity: current.quantity + line.quantity,
        value: current.value + line.quantity * line.unitCost,
      },
    )
  })

  for (const [productId, reversal] of reversalsByProduct) {
    const product = products.find((candidate) => candidate.id === productId)
    if (!product) {
      throw new ProductosServiceError('Uno de los productos ya no está disponible.', 400)
    }
    if (
      (product.stockByLocal?.[localId] ?? 0) < reversal.quantity
      || product.stockTotal < reversal.quantity
    ) {
      throw new ProductosServiceError(
        'No se puede anular: algún producto quedaría con stock negativo',
        400,
      )
    }
  }

  writeProducts(products.map((product) => {
    const reversal = reversalsByProduct.get(product.id)
    if (!reversal) return product
    const localStock = product.stockByLocal?.[localId] ?? 0
    const nextLocalStock = localStock - reversal.quantity
    const localAverageCost = getProductAverageCost(product, localId)
    const nextStockTotal = product.stockTotal - reversal.quantity
    const nextAverageCost = nextStockTotal > 0
      ? Math.max(0, Math.round(
        (product.averageCost * product.stockTotal - reversal.value) / nextStockTotal,
      ))
      : 0
    return {
      ...product,
      stockTotal: nextStockTotal,
      averageCost: nextAverageCost,
      averageCostByLocal: {
        ...product.averageCostByLocal,
        [localId]: nextLocalStock > 0
          ? Math.max(0, Math.round(
            (localAverageCost * localStock - reversal.value) / nextLocalStock,
          ))
          : 0,
      },
      stockByLocal: {
        ...product.stockByLocal,
        [localId]: localStock - reversal.quantity,
      },
    }
  }))
}

function writeHistory(history: PriceHistoryRecord[]) {
  localStorage.setItem(historyStorageKey, JSON.stringify(history))
}

function normalizeName(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase()
}

function getApiError(
  error: unknown,
  fallback: string,
  duplicateNameMessage = 'Ya existe un producto con ese nombre.',
): ProductosServiceError {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 500
    const data = error.response?.data as { message?: unknown; detail?: unknown; errors?: unknown } | undefined
    const message = typeof data?.message === 'string'
      ? data.message
      : typeof data?.detail === 'string'
        ? data.detail
        : fallback
    const fields: ProductosServiceError['fieldErrors'] = {}
    const rawErrors = data?.errors
    if (rawErrors && typeof rawErrors === 'object') {
      const fieldMap: Record<string, keyof typeof fields> = {
        nombre: 'name',
        name: 'name',
        margen_defecto: 'margin',
        default_margin: 'margin',
        id_categoria: 'categoryId',
        categoria: 'categoryId',
        margen: 'margin',
        precio_venta: 'salePrice',
        stock_minimo: 'minimumStock',
        dias_garantia: 'warrantyDays',
      }
      Object.entries(rawErrors).forEach(([field, value]) => {
        const key = fieldMap[field]
        const detail = Array.isArray(value) ? value[0] : value
        if (key && typeof detail === 'string') fields[key] = detail
      })
    }
    if (status === 409 && !fields.name) {
      fields.name = duplicateNameMessage
    }
    return new ProductosServiceError(message, status, fields)
  }
  return new ProductosServiceError(fallback, 500)
}

interface ApiCategory {
  id_categoria: string | number
  nombre: string
  margen_defecto?: number
  activo?: boolean
}

interface ApiProduct {
  id_producto: string | number
  nombre: string
  id_categoria?: string | number
  categoria?: string | { id_categoria?: string | number; nombre?: string }
  costo_promedio?: number
  margen?: number | null
  precio_venta?: number | null
  stock_minimo?: number
  dias_garantia?: number
  stock_total?: number
  stock_por_local?: Record<string, number>
  costo_promedio_por_local?: Record<string, number>
  activo: boolean
  tiene_movimientos?: boolean
}

interface ApiProductCost {
  costo_promedio: number
  margen: number | null
  precio_sugerido: number | null
}

interface ApiPriceHistoryRecord {
  campo: string
  valor_anterior: string | number | null
  valor_nuevo: string | number | null
  cambiado_por: string
  cambiado_en: string
}

function mapCategory(category: ApiCategory): ProductCategory {
  return {
    id: String(category.id_categoria),
    name: category.nombre,
    defaultMargin: category.margen_defecto ?? 100,
    status: category.activo === false ? 'inactive' : 'active',
  }
}

function mapProduct(product: ApiProduct, localId?: string): ProductRecord {
  const category = typeof product.categoria === 'object'
    ? product.categoria
    : undefined
  const categoryId = product.id_categoria ?? category?.id_categoria
  const categoryName = typeof product.categoria === 'string'
    ? product.categoria
    : category?.nombre ?? ''
  let stockByLocal = product.stock_por_local ? { ...product.stock_por_local } : undefined
  let averageCostByLocal = product.costo_promedio_por_local
    ? { ...product.costo_promedio_por_local }
    : undefined
  if (localId && product.stock_total !== undefined) {
    stockByLocal ??= {}
    stockByLocal[localId] = product.stock_total
  }
  if (localId && localId !== 'all' && product.costo_promedio !== undefined) {
    averageCostByLocal ??= {}
    averageCostByLocal[localId] ??= product.costo_promedio
  }
  const averageCost = localId && localId !== 'all'
    ? averageCostByLocal?.[localId] ?? product.costo_promedio ?? 0
    : product.costo_promedio ?? 0
  return {
    id: String(product.id_producto),
    name: product.nombre,
    categoryId: categoryId === undefined ? '' : String(categoryId),
    categoryName,
    averageCost,
    averageCostByLocal,
    margin: product.margen ?? null,
    salePrice: product.precio_venta ?? null,
    minimumStock: product.stock_minimo ?? 0,
    warrantyDays: product.dias_garantia ?? 0,
    stockTotal: product.stock_total ?? Object.values(stockByLocal ?? {}).reduce((total, stock) => total + stock, 0),
    stockByLocal,
    status: product.activo ? 'active' : 'inactive',
    hasMovements: product.tiene_movimientos ?? true,
  }
}

export async function listProducts(localId = 'all'): Promise<ProductRecord[]> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const products = readProducts()
    return localId === 'all'
      ? products
      : products.map((product) => ({
        ...product,
        averageCost: getProductAverageCost(product, localId),
      }))
  }
  try {
    const { data } = await http.get<ApiProduct[]>('/productos', {
      params: localId !== 'all' ? { local: localId } : undefined,
    })
    if (!Array.isArray(data)) throw new ProductosServiceError('La respuesta de productos no tiene un formato válido.', 500)
    return data.map((product) => mapProduct(product, localId === 'all' ? undefined : localId))
  } catch (error) {
    if (error instanceof ProductosServiceError) throw error
    throw getApiError(error, 'No fue posible cargar los productos.')
  }
}

export async function listCatalog(localId: string): Promise<CatalogProduct[]> {
  if (!localId) {
    throw new ProductosServiceError('No tienes un local asignado.', 400)
  }
  if (isDemoAuthEnabled) {
    await waitForDemo()
    return readProducts()
      .flatMap((product) => {
        const stock = product.stockByLocal?.[localId] ?? product.stockTotal
        if (product.status !== 'active' || product.salePrice === null || stock <= 0) return []
        return [{
          id: product.id,
          name: product.name,
          salePrice: product.salePrice,
          warrantyDays: product.warrantyDays,
        }]
      })
  }

  try {
    const { data } = await http.get<unknown>('/catalogo', {
      params: { local: localId },
      mycellSkipGlobalErrorToast: true,
    })
    if (!Array.isArray(data)) {
      throw new ProductosServiceError('La respuesta del catálogo tiene un formato inválido.', 500)
    }

    return data.flatMap((value) => {
      if (!value || typeof value !== 'object') {
        throw new ProductosServiceError('La respuesta del catálogo tiene un formato inválido.', 500)
      }
      const product = value as {
        id_producto?: unknown
        nombre?: unknown
        precio_venta?: unknown
        dias_garantia?: unknown
        activo?: unknown
      }
      if (
        product.precio_venta === null
        || product.precio_venta === undefined
        || product.activo === false
      ) return []
      if (
        (typeof product.id_producto !== 'string' && typeof product.id_producto !== 'number')
        || typeof product.nombre !== 'string'
        || typeof product.precio_venta !== 'number'
        || !Number.isFinite(product.precio_venta)
      ) {
        throw new ProductosServiceError('La respuesta del catálogo tiene un formato inválido.', 500)
      }
      return [{
        id: String(product.id_producto),
        name: product.nombre,
        salePrice: product.precio_venta,
        ...(typeof product.dias_garantia === 'number'
          && Number.isFinite(product.dias_garantia)
          ? { warrantyDays: product.dias_garantia }
          : {}),
      }]
    })
  } catch (error) {
    if (error instanceof ProductosServiceError) throw error
    const serviceError = getApiError(error, 'No fue posible cargar el catálogo.')
    if (serviceError.status === 403) {
      throw new ProductosServiceError('No tienes permiso', 403)
    }
    throw serviceError
  }
}

export async function listPendingProducts(localId = 'all'): Promise<ProductRecord[]> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    return readProducts()
      .filter((product) => product.status === 'active' && product.salePrice === null)
      .map((product) => localId === 'all'
        ? product
        : { ...product, averageCost: getProductAverageCost(product, localId) })
  }
  try {
    const { data } = await http.get<ApiProduct[]>('/productos', {
      params: {
        pendientes: true,
        ...(localId !== 'all' ? { local: localId } : {}),
      },
    })
    if (!Array.isArray(data)) {
      throw new ProductosServiceError('La respuesta de productos pendientes no tiene un formato válido.', 500)
    }
    return data
      .map((product) => mapProduct(product, localId === 'all' ? undefined : localId))
      .filter((product) => product.status === 'active' && product.salePrice === null)
  } catch (error) {
    if (error instanceof ProductosServiceError) throw error
    throw getApiError(error, 'No fue posible cargar los productos pendientes.')
  }
}

export async function getProductCost(productId: string, localId: string): Promise<ProductCost> {
  if (!productId || !localId || localId === 'all') {
    throw new ProductosServiceError('Selecciona un local para consultar el costo.', 400)
  }
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const product = readProducts().find((item) => item.id === productId)
    if (!product) throw new ProductosServiceError('No se encontró el producto.', 404)
    const averageCost = getProductAverageCost(product, localId)
    if (averageCost <= 0) {
      throw new ProductosServiceError('Sin costo registrado aún', 404)
    }
    return {
      averageCost,
      margin: product.margin,
      suggestedPrice: calculateSuggestedPrice(averageCost, product.margin),
    }
  }
  try {
    const { data } = await http.get<ApiProductCost>(
      `/productos/${encodeURIComponent(productId)}/costo`,
      { params: { local: localId } },
    )
    if (
      !Number.isFinite(data?.costo_promedio)
      || data.costo_promedio < 0
      || (data.margen !== null && !Number.isFinite(data.margen))
    ) {
      throw new ProductosServiceError('La respuesta del costo promedio no tiene un formato válido.', 500)
    }
    return {
      averageCost: data.costo_promedio,
      margin: data.margen,
      suggestedPrice: calculateSuggestedPrice(data.costo_promedio, data.margen),
    }
  } catch (error) {
    if (error instanceof ProductosServiceError) throw error
    throw getApiError(error, 'No fue posible consultar el costo promedio.')
  }
}

export async function listCategories(): Promise<ProductCategory[]> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    return readCategories()
  }
  try {
    const { data } = await http.get<ApiCategory[]>('/categorias')
    if (!Array.isArray(data)) throw new ProductosServiceError('La respuesta de categorías no tiene un formato válido.', 500)
    return data.map(mapCategory)
  } catch (error) {
    if (error instanceof ProductosServiceError) throw error
    throw getApiError(error, 'No fue posible cargar las categorías.')
  }
}

function validateCategory(name: string, defaultMargin: number) {
  const normalizedName = name.trim().replace(/\s+/g, ' ')
  if (!normalizedName) {
    throw new ProductosServiceError('Escribe el nombre de la categoría.', 400, { name: 'Escribe el nombre de la categoría.' })
  }
  if (!Number.isFinite(defaultMargin) || defaultMargin < 0) {
    throw new ProductosServiceError(
      'El margen debe ser un número igual o mayor a cero.',
      400,
      { margin: 'Ingresa un margen válido igual o mayor a cero.' },
    )
  }
  return normalizedName
}

export async function createCategory(name: string, defaultMargin: number): Promise<ProductCategory> {
  const normalizedName = validateCategory(name, defaultMargin)
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const categories = readCategories()
    if (categories.some((category) => normalizeName(category.name) === normalizeName(normalizedName))) {
      throw new ProductosServiceError('Ya existe una categoría con ese nombre.', 409, { name: 'Ya existe una categoría con ese nombre.' })
    }
    const created: ProductCategory = {
      id: `demo-category-${Date.now()}`,
      name: normalizedName,
      defaultMargin,
      status: 'active',
    }
    localStorage.setItem(categoriesStorageKey, JSON.stringify([...categories, created]))
    return created
  }
  try {
    const { data } = await http.post<ApiCategory>('/categorias', {
      nombre: normalizedName,
      margen_defecto: defaultMargin,
    })
    return mapCategory(data)
  } catch (error) {
    throw getApiError(error, 'No fue posible crear la categoría.', 'Ya existe una categoría con ese nombre.')
  }
}

export async function updateCategory(
  categoryId: string,
  values: { name: string; defaultMargin: number },
): Promise<ProductCategory> {
  const normalizedName = validateCategory(values.name, values.defaultMargin)
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const categories = readCategories()
    const current = categories.find((category) => category.id === categoryId)
    if (!current) throw new ProductosServiceError('No se encontró la categoría.', 404)
    if (categories.some((category) => (
      category.id !== categoryId && normalizeName(category.name) === normalizeName(normalizedName)
    ))) {
      throw new ProductosServiceError('Ya existe una categoría con ese nombre.', 409, { name: 'Ya existe una categoría con ese nombre.' })
    }
    const updated = { ...current, name: normalizedName, defaultMargin: values.defaultMargin }
    localStorage.setItem(categoriesStorageKey, JSON.stringify(
      categories.map((category) => category.id === categoryId ? updated : category),
    ))
    const products = readProducts().map((product) => (
      product.categoryId === categoryId
        ? { ...product, categoryName: normalizedName }
        : product
    ))
    writeProducts(products)
    return updated
  }
  try {
    const { data } = await http.put<ApiCategory>(`/categorias/${encodeURIComponent(categoryId)}`, {
      nombre: normalizedName,
      margen_defecto: values.defaultMargin,
    })
    return mapCategory(data)
  } catch (error) {
    throw getApiError(error, 'No fue posible actualizar la categoría.', 'Ya existe una categoría con ese nombre.')
  }
}

export async function updateCategoryStatus(
  category: ProductCategory,
  status: ProductCategory['status'],
): Promise<ProductCategory> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const categories = readCategories()
    const updated = { ...category, status }
    localStorage.setItem(categoriesStorageKey, JSON.stringify(
      categories.map((candidate) => candidate.id === category.id ? updated : candidate),
    ))
    return updated
  }
  try {
    const { data } = await http.patch<ApiCategory>(
      `/categorias/${encodeURIComponent(category.id)}/estado`,
      { activo: status === 'active' },
    )
    return mapCategory(data)
  } catch (error) {
    throw getApiError(error, 'No fue posible actualizar el estado de la categoría.')
  }
}

export async function deleteCategory(categoryId: string, assignedProductCount: number): Promise<void> {
  if (assignedProductCount > 0) {
    throw new ProductosServiceError(
      'No puedes eliminar esta categoría porque tiene productos asignados. Reasígnalos primero.',
      409,
    )
  }
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const products = readProducts()
    if (products.some((product) => product.categoryId === categoryId)) {
      throw new ProductosServiceError(
        'No puedes eliminar esta categoría porque tiene productos asignados. Reasígnalos primero.',
        409,
      )
    }
    const categories = readCategories()
    if (!categories.some((category) => category.id === categoryId)) {
      throw new ProductosServiceError('No se encontró la categoría.', 404)
    }
    localStorage.setItem(categoriesStorageKey, JSON.stringify(
      categories.filter((category) => category.id !== categoryId),
    ))
    return
  }
  try {
    await http.delete(`/categorias/${encodeURIComponent(categoryId)}`)
  } catch (error) {
    const apiError = getApiError(
      error,
      'No fue posible eliminar la categoría.',
      'No puedes eliminar esta categoría porque tiene productos asignados. Reasígnalos primero.',
    )
    if (apiError.status === 409) {
      throw new ProductosServiceError(
        'No puedes eliminar esta categoría porque tiene productos asignados. Reasígnalos primero.',
        409,
      )
    }
    throw apiError
  }
}

function mapPriceHistoryRecord(value: unknown, productId: string, index: number): PriceHistoryRecord {
  if (!value || typeof value !== 'object') {
    throw new ProductosServiceError('La respuesta del historial no tiene un formato válido.', 500)
  }
  const record = value as Partial<ApiPriceHistoryRecord>
  const fieldName = typeof record.campo === 'string'
    ? record.campo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
    : ''
  const field = fieldName.includes('margen')
    ? 'Margen'
    : fieldName.includes('precio')
      ? 'Precio'
      : undefined
  const isHistoryValue = (item: unknown): item is string | number | null => (
    item === null
    || typeof item === 'string'
    || (typeof item === 'number' && Number.isFinite(item))
  )
  if (
    !field
    || !isHistoryValue(record.valor_anterior)
    || !isHistoryValue(record.valor_nuevo)
    || typeof record.cambiado_por !== 'string'
    || !record.cambiado_por.trim()
    || typeof record.cambiado_en !== 'string'
    || !Number.isFinite(Date.parse(record.cambiado_en))
  ) {
    throw new ProductosServiceError('La respuesta del historial no tiene un formato válido.', 500)
  }
  return {
    id: `${productId}-${record.cambiado_en}-${index}`,
    productId,
    date: record.cambiado_en,
    userName: record.cambiado_por,
    productName: '',
    field,
    before: record.valor_anterior,
    after: record.valor_nuevo,
  }
}

export async function listPriceHistory(productId: string): Promise<PriceHistoryRecord[]> {
  if (!productId) {
    throw new ProductosServiceError('Selecciona un producto para consultar el historial.', 400)
  }
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const product = readProducts().find((item) => item.id === productId)
    if (!product) throw new ProductosServiceError('No se encontró el producto.', 404)
    return readHistory().filter((record) => (
      record.productId === productId
      || (!record.productId && record.productName === product.name)
    ))
  }
  try {
    const { data } = await http.get<unknown>(
      `/productos/${encodeURIComponent(productId)}/historial-precios`,
    )
    if (!Array.isArray(data)) {
      throw new ProductosServiceError('La respuesta del historial no tiene un formato válido.', 500)
    }
    return data.map((record, index) => mapPriceHistoryRecord(record, productId, index))
  } catch (error) {
    if (error instanceof ProductosServiceError) throw error
    if (axios.isAxiosError(error) && error.response?.status === 404) return []
    throw getApiError(error, 'No fue posible cargar el historial de precios.')
  }
}

function validateDemoProduct(values: ProductFormValues, products: ProductRecord[], exceptId?: string) {
  const name = values.name.trim()
  if (!name) throw new ProductosServiceError('Escribe el nombre del producto.', 400, { name: 'Escribe el nombre del producto.' })
  if (products.some((product) => product.id !== exceptId && normalizeName(product.name) === normalizeName(name))) {
    throw new ProductosServiceError(
      'Ya existe un producto con ese nombre.',
      409,
      { name: 'Ya existe un producto con ese nombre.' },
    )
  }
  if (values.minimumStock < 0) {
    throw new ProductosServiceError('El stock mínimo no puede ser negativo.', 400, { minimumStock: 'Ingresa 0 o un valor mayor.' })
  }
  if (values.warrantyDays < 0) {
    throw new ProductosServiceError('La garantía no puede ser negativa.', 400, { warrantyDays: 'Ingresa 0 o un valor mayor.' })
  }
  if (values.salePrice !== null && values.salePrice <= 0) {
    throw new ProductosServiceError('El precio de venta debe ser mayor a cero.', 400, { salePrice: 'Ingresa un precio mayor a cero.' })
  }
  if (values.margin !== null && values.margin < 0) {
    throw new ProductosServiceError('El margen no puede ser negativo.', 400, { margin: 'Ingresa 0 o un valor mayor.' })
  }
  return name
}

function validateProductValues(values: ProductFormValues, allowUncategorizedPending = false) {
  const name = values.name.trim()
  const fieldErrors: ProductosServiceError['fieldErrors'] = {}
  if (!name) fieldErrors.name = 'Escribe el nombre del producto.'
  if (!values.categoryId && !allowUncategorizedPending) {
    fieldErrors.categoryId = 'Selecciona una categoría.'
  }
  if (!Number.isInteger(values.minimumStock) || values.minimumStock < 0) {
    fieldErrors.minimumStock = 'Ingresa un número entero igual o mayor a cero.'
  }
  if (!Number.isInteger(values.warrantyDays) || values.warrantyDays < 0) {
    fieldErrors.warrantyDays = 'Ingresa un número entero igual o mayor a cero.'
  }
  if (values.margin !== null && (!Number.isFinite(values.margin) || values.margin < 0)) {
    fieldErrors.margin = 'Ingresa un margen válido igual o mayor a cero.'
  }
  if (values.salePrice !== null && (!Number.isFinite(values.salePrice) || values.salePrice <= 0)) {
    fieldErrors.salePrice = 'Ingresa un precio mayor a cero.'
  }
  if (Object.keys(fieldErrors).length > 0) {
    throw new ProductosServiceError('Revisa los campos del producto.', 400, fieldErrors)
  }
  return name
}

function validateDemoCategoryAssignment(
  categoryId: string,
  categories: ProductCategory[],
  existingCategoryId?: string,
) {
  if (!categoryId) return
  const category = categories.find((item) => item.id === categoryId)
  if (!category || (category.status === 'inactive' && categoryId !== existingCategoryId)) {
    throw new ProductosServiceError(
      'Selecciona una categoría activa.',
      400,
      { categoryId: 'Selecciona una categoría activa.' },
    )
  }
}

function addHistory(
  history: PriceHistoryRecord[],
  productId: string,
  productName: string,
  field: 'Precio' | 'Margen',
  before: string | number | null,
  after: string | number | null,
) {
  const actorName = (() => {
    try {
      const stored = localStorage.getItem('mycell_user')
      if (!stored) return 'Usuario MY CELL'
      const session = JSON.parse(stored) as { name?: string }
      return session.name ?? 'Usuario MY CELL'
    } catch {
      return 'Usuario MY CELL'
    }
  })()
  const record: PriceHistoryRecord = {
    id: `price-history-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productId,
    date: new Date().toISOString(),
    userName: actorName,
    productName,
    field,
    before,
    after,
  }
  return [record, ...history]
}

export async function createProduct(
  values: ProductFormValues,
  options: { skipGlobalErrorToast?: boolean; allowUncategorizedPending?: boolean } = {},
): Promise<ProductRecord> {
  const name = validateProductValues(values, options.allowUncategorizedPending)
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const products = readProducts()
    validateDemoProduct(values, products)
    const categories = readCategories()
    validateDemoCategoryAssignment(values.categoryId, categories)
    const category = categories.find((item) => item.id === values.categoryId)
    const created: ProductRecord = {
      id: `demo-product-${Date.now()}`,
      name,
      categoryId: values.categoryId,
      categoryName: category?.name ?? '',
      averageCost: 0,
      margin: values.margin,
      salePrice: values.salePrice,
      minimumStock: values.minimumStock,
      warrantyDays: values.warrantyDays,
      stockTotal: 0,
      stockByLocal: { 'demo-local-centro': 0, 'demo-local-unicentro': 0 },
      status: 'active',
      hasMovements: false,
    }
    writeProducts([...products, created])
    const history = readHistory()
    let nextHistory = history
    if (values.salePrice !== null) {
      nextHistory = addHistory(nextHistory, created.id, name, 'Precio', null, values.salePrice)
    }
    if (values.margin !== null) {
      nextHistory = addHistory(nextHistory, created.id, name, 'Margen', null, `${values.margin} %`)
    }
    writeHistory(nextHistory)
    return created
  }

  try {
    const { data } = await http.post<ApiProduct>(
      '/productos',
      {
        nombre: name,
        id_categoria: values.categoryId || null,
        margen: values.margin,
        precio_venta: values.salePrice,
        stock_minimo: values.minimumStock,
        dias_garantia: values.warrantyDays,
      },
      options.skipGlobalErrorToast ? { mycellSkipGlobalErrorToast: true } : undefined,
    )
    return mapProduct(data)
  } catch (error) {
    throw getApiError(error, 'No fue posible guardar el producto.')
  }
}

export async function updateProduct(product: ProductRecord, values: ProductFormValues): Promise<ProductRecord> {
  const name = validateProductValues(values)
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const products = readProducts()
    validateDemoProduct(values, products, product.id)
    const categories = readCategories()
    validateDemoCategoryAssignment(values.categoryId, categories, product.categoryId)
    const category = categories.find((item) => item.id === values.categoryId)
    const updated: ProductRecord = {
      ...product,
      name,
      categoryId: values.categoryId,
      categoryName: category?.name ?? '',
      margin: values.margin,
      salePrice: values.salePrice,
      minimumStock: values.minimumStock,
      warrantyDays: values.warrantyDays,
    }
    writeProducts(products.map((candidate) => candidate.id === product.id ? updated : candidate))
    let nextHistory = readHistory()
    if (product.salePrice !== values.salePrice) {
      nextHistory = addHistory(nextHistory, product.id, name, 'Precio', product.salePrice, values.salePrice)
    }
    if (product.margin !== values.margin) {
      nextHistory = addHistory(
        nextHistory,
        product.id,
        name,
        'Margen',
        product.margin === null ? null : `${product.margin} %`,
        values.margin === null ? null : `${values.margin} %`,
      )
    }
    writeHistory(nextHistory)
    return updated
  }

  try {
    const { data } = await http.put<ApiProduct>(`/productos/${encodeURIComponent(product.id)}`, {
      nombre: name,
      id_categoria: values.categoryId || null,
      margen: values.margin,
      precio_venta: values.salePrice,
      stock_minimo: values.minimumStock,
      dias_garantia: values.warrantyDays,
    })
    return mapProduct(data)
  } catch (error) {
    throw getApiError(error, 'No fue posible actualizar el producto.')
  }
}

export async function updateProductStatus(product: ProductRecord, status: ProductStatus): Promise<ProductRecord> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const products = readProducts()
    const updated = { ...product, status }
    writeProducts(products.map((candidate) => candidate.id === product.id ? updated : candidate))
    return updated
  }
  try {
    const { data } = await http.patch<ApiProduct>(
      `/productos/${encodeURIComponent(product.id)}/estado`,
      { activo: status === 'active' },
    )
    return mapProduct(data)
  } catch (error) {
    throw getApiError(error, 'No fue posible actualizar el estado del producto.')
  }
}

export async function deleteProduct(product: ProductRecord): Promise<void> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const products = readProducts()
    const currentProduct = products.find((candidate) => candidate.id === product.id)
    if (!currentProduct) throw new ProductosServiceError('No se encontró el producto.', 404)
    if (currentProduct.hasMovements) {
      throw new ProductosServiceError('El producto tiene movimientos.', 409)
    }
    writeProducts(products.filter((candidate) => candidate.id !== product.id))
    return
  }

  try {
    await http.delete(`/productos/${encodeURIComponent(product.id)}`, {
      mycellSkipGlobalErrorToast: true,
    })
  } catch (error) {
    throw getApiError(error, 'No fue posible eliminar el producto.')
  }
}

