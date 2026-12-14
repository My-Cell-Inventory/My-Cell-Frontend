import axios from 'axios'
import { http } from '../../../shared/services/http'
import { listSellers } from '../../locales/api/localesService'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import {
  adjustDemoStock,
  listProducts,
  ProductosServiceError,
} from '../../productos/api/productosService'
import type { ProductRecord } from '../../productos/types'
import type { SellerRecord } from '../../locales/types'
import type { DamagedField, DamagedRecord, DamagedRequest } from '../types'
import { DanadosServiceError } from '../types'

const storageKey = 'mycell_demo_damaged_records'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function currentDateInBogota() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: Intl.DateTimeFormatPartTypes) => (
    parts.find((value) => value.type === type)?.value ?? ''
  )
  return `${part('year')}-${part('month')}-${part('day')}`
}

function dateDaysBefore(value: string, days: number) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10)
}

function getDemoInitialRecords(): DamagedRecord[] {
  const locals: Record<string, { name: string; sellerId: string; sellerName: string }> = {
    'demo-local-centro': {
      name: 'Vidrio templado iPhone 13',
      sellerId: 'demo-seller-kevin',
      sellerName: 'Kevin Arango',
    },
    'demo-local-unicentro': {
      name: 'Funda Samsung A54 transparente',
      sellerId: 'demo-seller-mateo',
      sellerName: 'Mateo Díaz',
    },
  }
  const initialDate = dateDaysBefore(currentDateInBogota(), 2)
  return Object.entries(locals).map(([localId, local], index) => ({
    id: `damaged-demo-${index + 1}`,
    localId,
    productId: index === 0 ? 'demo-product-3' : 'demo-product-2',
    productName: local.name,
    sellerId: local.sellerId,
    sellerName: local.sellerName,
    quantity: 1,
    date: initialDate,
    observation: index === 0 ? 'Se quebró al instalarlo' : 'Rayada en exhibición',
  }))
}

function isDamagedRecord(value: unknown): value is DamagedRecord {
  if (!isRecord(value)) return false
  return typeof value.id === 'string'
    && typeof value.localId === 'string'
    && typeof value.productId === 'string'
    && typeof value.productName === 'string'
    && typeof value.sellerId === 'string'
    && typeof value.sellerName === 'string'
    && Number.isInteger(value.quantity)
    && typeof value.date === 'string'
    && typeof value.observation === 'string'
    && (value.unitCost === undefined
      || (typeof value.unitCost === 'number' && Number.isFinite(value.unitCost) && value.unitCost >= 0))
    && (value.lossValue === undefined
      || (typeof value.lossValue === 'number' && Number.isFinite(value.lossValue) && value.lossValue >= 0))
}

function readDemoRecords() {
  const saved = localStorage.getItem(storageKey)
  if (!saved) return getDemoInitialRecords()
  try {
    const parsed: unknown = JSON.parse(saved)
    if (Array.isArray(parsed) && parsed.every(isDamagedRecord)) return parsed
  } catch {
    throw new DanadosServiceError('No fue posible leer el informe de productos dañados.')
  }
  throw new DanadosServiceError('El informe de productos dañados tiene un formato no válido.')
}

function mapApiDamagedRecord(value: unknown, fallbackLocalId: string): DamagedRecord {
  if (!isRecord(value)) {
    throw new DanadosServiceError('La respuesta del informe de daños tiene un formato no válido.')
  }
  const product = isRecord(value.producto) ? value.producto : {}
  const seller = isRecord(value.vendedor) ? value.vendedor : {}
  const id = value.id_danado ?? value.id ?? value.id_danado_producto
  const productId = value.id_producto ?? product.id_producto
  const sellerId = value.id_vendedor ?? seller.id_vendedor
  const productName = value.nombre_producto ?? product.nombre ?? value.producto
  const sellerName = value.nombre_vendedor ?? seller.nombre ?? value.vendedor
  const localId = value.id_local ?? value.local_id ?? fallbackLocalId
  const quantity = value.cantidad
  const date = value.fecha_dano ?? value.fecha
  const rawObservation = value.observacion ?? value.descripcion
  const observation = typeof rawObservation === 'string' ? rawObservation : ''
  const rawUnitCost = value.costo_unitario ?? value.costo_producto
  const rawLossValue = value.valor_perdida ?? value.perdida
  const unitCost = rawUnitCost === undefined
    ? undefined
    : typeof rawUnitCost === 'number' && Number.isFinite(rawUnitCost) && rawUnitCost >= 0
      ? rawUnitCost
      : Number.NaN
  const lossValue = rawLossValue === undefined
    ? unitCost === undefined ? undefined : unitCost * (typeof quantity === 'number' ? quantity : 0)
    : typeof rawLossValue === 'number' && Number.isFinite(rawLossValue) && rawLossValue >= 0
      ? rawLossValue
      : Number.NaN
  if (
    (typeof id !== 'string' && typeof id !== 'number')
    || (typeof productId !== 'string' && typeof productId !== 'number')
    || (typeof sellerId !== 'string' && typeof sellerId !== 'number')
    || typeof productName !== 'string'
    || typeof sellerName !== 'string'
    || (typeof localId !== 'string' && typeof localId !== 'number')
    || typeof quantity !== 'number'
    || !Number.isInteger(quantity)
    || quantity < 1
    || typeof date !== 'string'
    || Number.isNaN(Date.parse(date))
    || typeof observation !== 'string'
    || (unitCost !== undefined && !Number.isFinite(unitCost))
    || (lossValue !== undefined && !Number.isFinite(lossValue))
  ) {
    throw new DanadosServiceError('La respuesta del informe de daños tiene datos incompletos.')
  }
  return {
    id: String(id),
    localId: String(localId),
    productId: String(productId),
    productName,
    sellerId: String(sellerId),
    sellerName,
    quantity,
    date: date.slice(0, 10),
    observation,
    ...(unitCost !== undefined ? { unitCost } : {}),
    ...(lossValue !== undefined ? { lossValue } : {}),
  }
}

function mapApiError(error: unknown, fallback: string): DanadosServiceError {
  if (!axios.isAxiosError(error)) return new DanadosServiceError(fallback)
  const status = error.response?.status ?? 500
  const data = isRecord(error.response?.data) ? error.response.data : {}
  if (status === 422) {
    return new DanadosServiceError('No se pudo registrar el daño.', status)
  }
  const fieldByApiName: Record<string, DamagedField> = {
    id_local: 'localId',
    id_producto: 'productId',
    id_vendedor: 'sellerId',
    cantidad: 'quantity',
    fecha_dano: 'date',
    observacion: 'observation',
  }
  const fieldErrors: Partial<Record<DamagedField, string>> = {}
  const errors = Array.isArray(data.errors) ? data.errors : []
  for (const value of errors) {
    if (!isRecord(value) || typeof value.msg !== 'string' || !Array.isArray(value.loc)) continue
    const field = fieldByApiName[String(value.loc[value.loc.length - 1])]
    if (field) fieldErrors[field] = value.msg
  }
  if (status >= 500) {
    return new DanadosServiceError(fallback, status)
  }
  const responseMessage = typeof data.detail === 'string'
    ? data.detail
    : typeof data.message === 'string'
      ? data.message
      : 'Revisa los datos del daño.'
  return new DanadosServiceError(
    Object.values(fieldErrors)[0] ?? responseMessage,
    status,
    fieldErrors,
  )
}

function validateRequest(request: DamagedRequest) {
  const fieldErrors: Partial<Record<DamagedField, string>> = {}
  if (!request.localId) fieldErrors.localId = 'Selecciona un local.'
  if (!request.productId) fieldErrors.productId = 'Selecciona un producto.'
  if (!request.sellerId) fieldErrors.sellerId = 'Selecciona el vendedor responsable.'
  if (!Number.isInteger(request.quantity) || request.quantity <= 0) {
    fieldErrors.quantity = 'La cantidad debe ser un número entero mayor a 0.'
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(request.date) || Number.isNaN(Date.parse(`${request.date}T12:00:00`))) {
    fieldErrors.date = 'Ingresa una fecha válida.'
  }
  if (Object.keys(fieldErrors).length) {
    throw new DanadosServiceError('Revisa los datos del producto dañado.', 400, fieldErrors)
  }
}

function makeRecord(
  request: DamagedRequest,
  id = `damaged-${Date.now()}`,
  unitCost = request.unitCost,
): DamagedRecord {
  const lossValue = typeof unitCost === 'number' && Number.isFinite(unitCost) && unitCost >= 0
    ? unitCost * request.quantity
    : undefined
  return {
    id,
    localId: request.localId,
    productId: request.productId,
    productName: request.productName,
    sellerId: request.sellerId,
    sellerName: request.sellerName,
    quantity: request.quantity,
    date: request.date,
    observation: request.observation.trim(),
    ...(lossValue !== undefined && Number.isFinite(lossValue)
      ? { unitCost, lossValue }
      : {}),
  }
}

export async function listDamagedRecords(
  localId: string,
  from = '',
  to = '',
): Promise<DamagedRecord[]> {
  if (!localId) throw new DanadosServiceError('Selecciona un local para consultar los daños.', 400)
  if (isDemoAuthEnabled) {
    return readDemoRecords()
      .filter((record) => record.localId === localId)
      .filter((record) => (!from || record.date >= from) && (!to || record.date <= to))
      .sort((left, right) => right.date.localeCompare(left.date))
  }
  try {
    const { data } = await http.get<unknown>('/danados', {
      params: { local: localId, ...(from ? { desde: from } : {}), ...(to ? { hasta: to } : {}) },
      mycellSkipGlobalErrorToast: true,
    })
    const records = Array.isArray(data)
      ? data
      : isRecord(data) && Array.isArray(data.danados)
        ? data.danados
        : undefined
    if (!records) {
      throw new DanadosServiceError('La respuesta del informe de daños tiene un formato no válido.')
    }
    return records.map((record) => mapApiDamagedRecord(record, localId))
      .sort((left, right) => right.date.localeCompare(left.date))
  } catch (error) {
    if (error instanceof DanadosServiceError) throw error
    throw mapApiError(error, 'No fue posible cargar el informe de daños.')
  }
}

function findProduct(products: ProductRecord[], productId: string) {
  return products.find((product) => product.id === productId)
}

function findSeller(sellers: SellerRecord[], sellerId: string) {
  return sellers.find((seller) => seller.id === sellerId)
}

export async function registerDamagedProduct(request: DamagedRequest): Promise<DamagedRecord> {
  validateRequest(request)
  if (isDemoAuthEnabled) {
    const [products, sellers] = await Promise.all([
      listProducts(request.localId),
      listSellers(request.localId),
    ])
    const product = findProduct(products, request.productId)
    const seller = findSeller(sellers, request.sellerId)
    const availableStock = product?.stockByLocal?.[request.localId] ?? 0
    if (!product || product.status !== 'active') {
      throw new DanadosServiceError('Selecciona un producto activo.', 400, {
        productId: 'Selecciona un producto activo.',
      })
    }
    if (!seller || seller.status !== 'active' || seller.localId !== request.localId) {
      throw new DanadosServiceError('Selecciona un vendedor activo de este local.', 400, {
        sellerId: 'Selecciona un vendedor activo de este local.',
      })
    }
    if (request.quantity > availableStock) {
      throw new DanadosServiceError('No se pudo registrar el daño.', 422)
    }
    const record = makeRecord(
      request,
      `damaged-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      product.averageCostByLocal?.[request.localId] ?? product.averageCost,
    )
    const previousRecords = readDemoRecords()
    try {
      localStorage.setItem(storageKey, JSON.stringify([record, ...previousRecords]))
      adjustDemoStock(request.localId, [{
        productId: request.productId,
        quantityDelta: -request.quantity,
      }], {
        type: 'Producto dañado',
        origin: `Producto dañado · ${request.sellerName}`,
        recordedAt: `${request.date}T12:00:00-05:00`,
      })
    } catch (error) {
      localStorage.setItem(storageKey, JSON.stringify(previousRecords))
      if (error instanceof DanadosServiceError) throw error
      if (error instanceof ProductosServiceError) {
        throw new DanadosServiceError(
          error.status === 422 ? 'No se pudo registrar el daño.' : error.message,
          error.status,
        )
      }
      if (axios.isAxiosError(error)) throw mapApiError(error, 'No fue posible registrar el daño.')
      throw new DanadosServiceError(
        error instanceof Error ? error.message : 'No fue posible registrar el daño.',
        500,
      )
    }
    return record
  }

  try {
    await http.post<unknown>('/danados', {
      id_local: request.localId,
      id_producto: request.productId,
      id_vendedor: request.sellerId,
      cantidad: request.quantity,
      fecha_dano: request.date,
      observacion: request.observation.trim(),
    }, { mycellSkipGlobalErrorToast: true })
    return makeRecord(request)
  } catch (error) {
    if (error instanceof DanadosServiceError) throw error
    throw mapApiError(error, 'No fue posible registrar el daño. Intenta de nuevo.')
  }
}
