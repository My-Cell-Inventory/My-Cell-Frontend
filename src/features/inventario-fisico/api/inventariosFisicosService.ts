import axios from 'axios'
import { http } from '../../../shared/services/http'
import { DanadosServiceError, type DamagedRecord } from '../../danados/types'
import { listDamagedRecords } from '../../danados/api/danadosService'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import {
  listProducts,
  ProductosServiceError,
  reconcileDemoStock,
} from '../../productos/api/productosService'
import type { ProductRecord } from '../../productos/types'
import {
  PhysicalInventoryServiceError,
  type PhysicalInventoryField,
  type PhysicalInventoryLine,
  type PhysicalInventoryRecord,
  type PhysicalInventoryRequest,
  type PhysicalInventoryResultType,
} from '../types'
import { summarizePhysicalCount } from '../utils/physicalInventoryCalculations'

const storageKey = 'mycell_demo_physical_inventories'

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

function getDemoInitialRecords(): PhysicalInventoryRecord[] {
  const today = currentDateInBogota()
  return [
    {
      id: 'physical-inventory-demo-centro',
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      date: dateDaysBefore(today, 168),
      shortageProducts: 3,
      surplusProducts: 1,
      missingValue: 21500,
      finalAmount: 21500,
      resultType: 'charge',
      damagedUnits: 0,
      damagedCost: 0,
      observation: 'Faltantes descontados en la siguiente liquidación.',
    },
    {
      id: 'physical-inventory-demo-unicentro',
      localId: 'demo-local-unicentro',
      localName: 'Local Unicentro',
      date: dateDaysBefore(today, 95),
      shortageProducts: 0,
      surplusProducts: 0,
      missingValue: 0,
      finalAmount: 180000,
      resultType: 'favor',
      damagedUnits: 0,
      damagedCost: 0,
      observation: 'Inventario completo: recibe porcentaje pactado.',
    },
  ]
}

function isPhysicalInventoryRecord(value: unknown): value is PhysicalInventoryRecord {
  if (!isRecord(value)) return false
  return typeof value.id === 'string'
    && typeof value.localId === 'string'
    && typeof value.localName === 'string'
    && typeof value.date === 'string'
    && Number.isInteger(value.shortageProducts)
    && Number.isInteger(value.surplusProducts)
    && typeof value.missingValue === 'number'
    && typeof value.finalAmount === 'number'
    && (value.resultType === 'charge' || value.resultType === 'favor')
    && Number.isInteger(value.damagedUnits)
    && typeof value.damagedCost === 'number'
    && typeof value.observation === 'string'
}

function readDemoRecords() {
  let stored: string | null
  try {
    stored = localStorage.getItem(storageKey)
  } catch {
    throw new PhysicalInventoryServiceError('No fue posible leer el historial de inventarios físicos.')
  }
  if (!stored) return getDemoInitialRecords()
  try {
    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isPhysicalInventoryRecord)) return parsed
  } catch {
    throw new PhysicalInventoryServiceError('El historial de inventarios físicos tiene un formato no válido.')
  }
  throw new PhysicalInventoryServiceError('El historial de inventarios físicos tiene un formato no válido.')
}

function writeDemoRecords(records: PhysicalInventoryRecord[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(records))
  } catch {
    throw new PhysicalInventoryServiceError('No fue posible guardar el historial de inventarios físicos.')
  }
}

function mapApiResultType(value: unknown): PhysicalInventoryResultType | undefined {
  if (typeof value !== 'string') return undefined
  const normalized = value.trim().toLocaleLowerCase()
  if (normalized === 'charge' || normalized === 'cargo' || normalized.includes('a cargo')) {
    return 'charge'
  }
  if (normalized === 'favor' || normalized === 'a_favor' || normalized.includes('a favor')) {
    return 'favor'
  }
  return undefined
}

function nonNegativeNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : undefined
}

function nonNegativeInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : undefined
}

function mapApiInventoryRecord(value: unknown): PhysicalInventoryRecord {
  if (!isRecord(value)) {
    throw new PhysicalInventoryServiceError('La respuesta del historial de inventarios no tiene un formato válido.')
  }
  const local = isRecord(value.local) ? value.local : {}
  const id = value.id_inventario_fisico ?? value.id
  const localId = value.id_local ?? value.local_id ?? local.id_local
  const localName = value.nombre_local ?? local.nombre
  const date = value.fecha ?? value.fecha_inventario
  const shortages = nonNegativeInteger(value.faltantes ?? value.productos_faltantes)
  const surpluses = nonNegativeInteger(value.sobrantes ?? value.productos_sobrantes)
  const missingValue = nonNegativeNumber(value.valor_faltante ?? value.valor_faltantes)
  const finalAmount = nonNegativeNumber(value.monto_final)
  const resultType = mapApiResultType(value.tipo_resultado)
  const damagedUnits = nonNegativeInteger(value.danados_periodo ?? 0)
  const damagedCost = nonNegativeNumber(value.valor_danados ?? 0)
  const observation = value.observacion

  if (
    (typeof id !== 'string' && typeof id !== 'number')
    || (typeof localId !== 'string' && typeof localId !== 'number')
    || typeof localName !== 'string'
    || typeof date !== 'string'
    || !Number.isFinite(Date.parse(date))
    || shortages === undefined
    || surpluses === undefined
    || missingValue === undefined
    || finalAmount === undefined
    || !resultType
    || damagedUnits === undefined
    || damagedCost === undefined
    || typeof observation !== 'string'
  ) {
    throw new PhysicalInventoryServiceError('El historial de inventarios tiene datos incompletos.')
  }

  return {
    id: String(id),
    localId: String(localId),
    localName,
    date: date.slice(0, 10),
    shortageProducts: shortages,
    surplusProducts: surpluses,
    missingValue,
    finalAmount,
    resultType,
    damagedUnits,
    damagedCost,
    observation,
  }
}

function mapApiError(
  error: unknown,
  fallback: string,
  request?: PhysicalInventoryRequest,
) {
  if (!axios.isAxiosError(error)) return new PhysicalInventoryServiceError(fallback)

  const status = error.response?.status ?? 500
  const data = isRecord(error.response?.data) ? error.response.data : {}
  if (status >= 500) {
    return new PhysicalInventoryServiceError(fallback, status)
  }

  const responseMessage = typeof data.detail === 'string'
    ? data.detail
    : typeof data.message === 'string'
      ? data.message
      : undefined
  if (status === 409) {
    return new PhysicalInventoryServiceError(
      responseMessage ?? 'Ya existe un inventario físico abierto para este local.',
      status,
    )
  }

  const fieldByApiName: Record<string, PhysicalInventoryField> = {
    id_local: 'localId',
    lineas: 'lines',
    monto_final: 'finalAmount',
    tipo_resultado: 'resultType',
    observacion: 'observation',
  }
  const fieldErrors: Partial<Record<PhysicalInventoryField, string>> = {}
  const countErrors: Record<string, string> = {}
  const errors = Array.isArray(data.errors) ? data.errors : []
  for (const value of errors) {
    if (!isRecord(value) || typeof value.msg !== 'string' || !Array.isArray(value.loc)) continue
    const location = value.loc.map(String)
    const lineIndex = location.indexOf('lineas') + 1
    const quantityIndex = location.indexOf('cantidad_contada')
    if (
      lineIndex > 0
      && quantityIndex > lineIndex
      && request
      && Number.isInteger(Number(location[lineIndex]))
    ) {
      const line = request.lines[Number(location[lineIndex])]
      if (line) countErrors[line.productId] = value.msg
      continue
    }
    const field = fieldByApiName[location[location.length - 1] ?? '']
    if (field) fieldErrors[field] = value.msg
  }

  return new PhysicalInventoryServiceError(
    Object.values(fieldErrors)[0] ?? responseMessage ?? 'Revisa los datos del inventario físico.',
    status,
    fieldErrors,
    countErrors,
  )
}

function validateRequest(request: PhysicalInventoryRequest) {
  const fieldErrors: Partial<Record<PhysicalInventoryField, string>> = {}
  const countErrors: Record<string, string> = {}
  if (!request.localId) fieldErrors.localId = 'Selecciona un local.'
  if (!request.lines.length) fieldErrors.lines = 'No hay productos para contar.'
  request.lines.forEach((line) => {
    if (
      !line.productId
      || !Number.isInteger(line.systemStock)
      || line.systemStock < 0
      || !Number.isFinite(line.averageCost)
      || line.averageCost < 0
      || line.countedQuantity === null
      || !Number.isInteger(line.countedQuantity)
      || line.countedQuantity < 0
    ) {
      countErrors[line.productId || 'unknown'] = 'Ingresa una cantidad entera igual o mayor a 0.'
    }
  })
  if (request.lines.some((line, index) => (
    request.lines.findIndex((candidate) => candidate.productId === line.productId) !== index
  ))) {
    fieldErrors.lines = 'El conteo contiene productos repetidos.'
  }
  if (!Number.isInteger(request.finalAmount) || request.finalAmount < 0) {
    fieldErrors.finalAmount = 'Ingresa un monto entero igual o mayor a 0.'
  }
  if (request.resultType !== 'charge' && request.resultType !== 'favor') {
    fieldErrors.resultType = 'Selecciona el tipo de resultado.'
  }
  if (request.observation.length > 500) {
    fieldErrors.observation = 'La observación no puede superar 500 caracteres.'
  }
  if (
    !Number.isInteger(request.damagedUnits)
    || request.damagedUnits < 0
    || !Number.isFinite(request.damagedCost)
    || request.damagedCost < 0
  ) {
    throw new PhysicalInventoryServiceError('El resumen de productos dañados no es válido.', 400)
  }
  if (Object.keys(fieldErrors).length || Object.keys(countErrors).length) {
    throw new PhysicalInventoryServiceError(
      Object.values(fieldErrors)[0] ?? 'Revisa las cantidades del conteo.',
      400,
      fieldErrors,
      countErrors,
    )
  }
}

function createRecord(
  request: PhysicalInventoryRequest,
  id: string,
  date = currentDateInBogota(),
): PhysicalInventoryRecord {
  const totals = summarizePhysicalCount(request.lines)
  return {
    id,
    localId: request.localId,
    localName: request.localName,
    date,
    shortageProducts: totals.shortageProducts,
    surplusProducts: totals.surplusProducts,
    missingValue: totals.missingValue,
    finalAmount: request.finalAmount,
    resultType: request.resultType,
    damagedUnits: request.damagedUnits,
    damagedCost: request.damagedCost,
    observation: request.observation.trim(),
  }
}

function countableProducts(products: ProductRecord[], localId: string) {
  return products.filter((product) => (
    product.status === 'active'
    && ((product.stockByLocal?.[localId] ?? 0) > 0 || product.salePrice !== null)
  ))
}

function validateDemoCount(
  request: PhysicalInventoryRequest,
  products: ProductRecord[],
) {
  const eligible = countableProducts(products, request.localId)
  const linesByProduct = new Map(request.lines.map((line) => [line.productId, line]))
  if (
    eligible.length !== request.lines.length
    || eligible.some((product) => !linesByProduct.has(product.id))
  ) {
    throw new PhysicalInventoryServiceError(
      'Cuenta todos los productos antes de cerrar el inventario.',
      400,
      { lines: 'Cuenta todos los productos antes de cerrar el inventario.' },
    )
  }

  for (const product of eligible) {
    const line = linesByProduct.get(product.id)
    const currentStock = product.stockByLocal?.[request.localId] ?? 0
    if (line && line.systemStock !== currentStock) {
      throw new PhysicalInventoryServiceError(
        'El stock cambió desde que iniciaste el conteo. Actualiza el conteo e intenta de nuevo.',
        409,
      )
    }
  }
}

async function createDemoInventory(request: PhysicalInventoryRequest) {
  let products: ProductRecord[]
  try {
    products = await listProducts(request.localId)
  } catch (error) {
    if (error instanceof ProductosServiceError) {
      throw new PhysicalInventoryServiceError(error.message, error.status)
    }
    throw new PhysicalInventoryServiceError('No fue posible cargar el stock para verificar el conteo.')
  }
  validateDemoCount(request, products)

  const previousRecords = readDemoRecords()
  const record = createRecord(
    request,
    `physical-inventory-${request.localId}-${Date.now()}`,
  )
  writeDemoRecords([record, ...previousRecords])
  try {
    reconcileDemoStock(request.localId, request.lines.map((line) => ({
      productId: line.productId,
      systemStock: line.systemStock,
      countedStock: getCountedStock(line),
    })))
  } catch (error) {
    writeDemoRecords(previousRecords)
    if (error instanceof ProductosServiceError) {
      throw new PhysicalInventoryServiceError(error.message, error.status)
    }
    throw new PhysicalInventoryServiceError(
      error instanceof Error ? error.message : 'No fue posible actualizar el stock del inventario.',
    )
  }
  return record
}

function getCountedStock(line: PhysicalInventoryLine) {
  if (line.countedQuantity === null) {
    throw new PhysicalInventoryServiceError(
      'Cuenta todos los productos antes de cerrar el inventario.',
      400,
      { lines: 'Cuenta todos los productos antes de cerrar el inventario.' },
    )
  }
  return line.countedQuantity
}

function mapDamagedPeriod(
  damagedRecords: DamagedRecord[],
  products: ProductRecord[],
): { units: number; cost: number } {
  const costByProduct = new Map(products.map((product) => [product.id, product.averageCost]))
  return damagedRecords.reduce((summary, record) => ({
    units: summary.units + record.quantity,
    cost: summary.cost + record.quantity * (costByProduct.get(record.productId) ?? 0),
  }), { units: 0, cost: 0 })
}

export async function listPhysicalInventoryRecords(
  localId?: string,
): Promise<PhysicalInventoryRecord[]> {
  if (isDemoAuthEnabled) {
    return readDemoRecords()
      .filter((record) => !localId || record.localId === localId)
      .sort((left, right) => right.date.localeCompare(left.date))
  }

  try {
    const { data } = await http.get<unknown>('/inventarios-fisicos', {
      params: localId ? { local: localId } : undefined,
      mycellSkipGlobalErrorToast: true,
    })
    const records = Array.isArray(data)
      ? data
      : isRecord(data) && Array.isArray(data.inventarios)
        ? data.inventarios
        : undefined
    if (!records) {
      throw new PhysicalInventoryServiceError('La respuesta del historial de inventarios no tiene un formato válido.')
    }
    return records.map(mapApiInventoryRecord)
      .sort((left, right) => right.date.localeCompare(left.date))
  } catch (error) {
    if (error instanceof PhysicalInventoryServiceError) throw error
    throw mapApiError(error, 'No fue posible cargar el historial de inventarios físicos.')
  }
}

export async function createPhysicalInventory(
  request: PhysicalInventoryRequest,
): Promise<PhysicalInventoryRecord> {
  validateRequest(request)
  if (isDemoAuthEnabled) return createDemoInventory(request)

  try {
    const { data } = await http.post<unknown>('/inventarios-fisicos', {
      id_local: request.localId,
      lineas: request.lines.map((line) => ({
        id_producto: line.productId,
        cantidad_contada: getCountedStock(line),
      })),
      monto_final: request.finalAmount,
      tipo_resultado: request.resultType,
      observacion: request.observation.trim(),
    }, { mycellSkipGlobalErrorToast: true })
    const id = isRecord(data) && (
      typeof data.id_inventario_fisico === 'string'
      || typeof data.id_inventario_fisico === 'number'
    )
      ? String(data.id_inventario_fisico)
      : `physical-inventory-${request.localId}-${Date.now()}`
    return createRecord(request, id)
  } catch (error) {
    if (error instanceof PhysicalInventoryServiceError) throw error
    throw mapApiError(
      error,
      'No fue posible guardar el inventario físico. Intenta de nuevo.',
      request,
    )
  }
}

export async function loadPhysicalInventoryCountData(
  localId: string,
  lastInventoryDate: string | undefined,
): Promise<{ products: ProductRecord[]; damagedUnits: number; damagedCost: number }> {
  try {
    const [products, damagedRecords] = await Promise.all([
      listProducts(localId),
      listDamagedRecords(localId, lastInventoryDate ?? '', currentDateInBogota()),
    ])
    const period = mapDamagedPeriod(damagedRecords, products)
    return {
      products: countableProducts(products, localId),
      damagedUnits: period.units,
      damagedCost: period.cost,
    }
  } catch (error) {
    if (
      error instanceof ProductosServiceError
      || error instanceof DanadosServiceError
    ) {
      throw new PhysicalInventoryServiceError(error.message, error.status)
    }
    throw new PhysicalInventoryServiceError('No fue posible cargar los datos del conteo físico.')
  }
}
