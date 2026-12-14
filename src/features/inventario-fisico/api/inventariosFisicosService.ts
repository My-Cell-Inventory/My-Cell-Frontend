import axios from 'axios'
import { http } from '../../../shared/services/http'
import { DanadosServiceError, type DamagedRecord } from '../../danados/types'
import { listDamagedRecords } from '../../danados/api/danadosService'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { listLocals } from '../../locales/api/localesService'
import {
  listProducts,
  ProductosServiceError,
  reconcileDemoStock,
} from '../../productos/api/productosService'
import type { ProductRecord } from '../../productos/types'
import {
  PhysicalInventoryServiceError,
  type PhysicalInventoryField,
  type PhysicalInventoryCloseRequest,
  type PhysicalInventoryComparisonLine,
  type PhysicalInventoryCountRequest,
  type PhysicalInventoryLine,
  type PhysicalInventoryLossLine,
  type PhysicalInventoryManagerResult,
  type PhysicalInventoryReminder,
  type PhysicalInventoryRecord,
  type PhysicalInventoryRequest,
  type PhysicalInventoryResultType,
} from '../types'
import { summarizePhysicalCount } from '../utils/physicalInventoryCalculations'

const storageKey = 'mycell_demo_physical_inventories'
const draftsStorageKey = 'mycell_demo_physical_inventory_drafts'

interface DemoPhysicalInventoryDraft {
  id: string
  date: string
  request: PhysicalInventoryCountRequest
}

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

function dateDaysAfter(value: string, days: number) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

function daysBetween(from: string, to: string) {
  const [fromYear, fromMonth, fromDay] = from.split('-').map(Number)
  const [toYear, toMonth, toDay] = to.split('-').map(Number)
  const fromDate = Date.UTC(fromYear, fromMonth - 1, fromDay)
  const toDate = Date.UTC(toYear, toMonth - 1, toDay)
  return Math.round((toDate - fromDate) / 86_400_000)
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
    && (value.lossesByProduct === undefined || (
      Array.isArray(value.lossesByProduct)
      && value.lossesByProduct.every((line) => (
        isRecord(line)
        && typeof line.productId === 'string'
        && typeof line.productName === 'string'
        && Number.isInteger(line.quantity)
        && typeof line.unitCost === 'number'
        && Number.isFinite(line.unitCost)
        && typeof line.lossValue === 'number'
        && Number.isFinite(line.lossValue)
      ))
    ))
}

function isDemoPhysicalInventoryDraft(value: unknown): value is DemoPhysicalInventoryDraft {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.date !== 'string') return false
  const request = value.request
  if (!isRecord(request) || !Array.isArray(request.lines)) return false
  return typeof request.localId === 'string'
    && typeof request.localName === 'string'
    && Number.isInteger(request.damagedUnits)
    && typeof request.damagedCost === 'number'
    && Number.isFinite(request.damagedCost)
    && request.damagedCost >= 0
    && request.lines.every((line) => (
      isRecord(line)
      && typeof line.productId === 'string'
      && typeof line.productName === 'string'
      && Number.isInteger(line.systemStock)
      && Number.isInteger(line.countedQuantity)
      && typeof line.averageCost === 'number'
      && Number.isFinite(line.averageCost)
      && line.averageCost >= 0
    ))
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

function readDemoDrafts() {
  let stored: string | null
  try {
    stored = localStorage.getItem(draftsStorageKey)
  } catch {
    throw new PhysicalInventoryServiceError('No fue posible leer el conteo físico pendiente.')
  }
  if (!stored) return []
  try {
    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isDemoPhysicalInventoryDraft)) return parsed
  } catch {
    throw new PhysicalInventoryServiceError('El conteo físico pendiente tiene un formato no válido.')
  }
  throw new PhysicalInventoryServiceError('El conteo físico pendiente tiene un formato no válido.')
}

function writeDemoDrafts(drafts: DemoPhysicalInventoryDraft[]) {
  try {
    localStorage.setItem(draftsStorageKey, JSON.stringify(drafts))
  } catch {
    throw new PhysicalInventoryServiceError('No fue posible guardar el conteo físico pendiente.')
  }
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
  const finalAmount = nonNegativeNumber(value.monto_resultante ?? value.monto_final)
  const resultType = mapApiResultType(value.sentido ?? value.tipo_resultado)
  const damagedUnits = nonNegativeInteger(value.danados_periodo ?? 0)
  const damagedCost = nonNegativeNumber(value.valor_danados ?? 0)
  const observation = value.observacion
  const rawLosses = value.faltantes_detalle ?? value.detalle_faltantes
  const lossesByProduct = rawLosses === undefined
    ? undefined
    : Array.isArray(rawLosses)
      ? rawLosses.map((entry): PhysicalInventoryLossLine => {
        if (!isRecord(entry)) {
          throw new PhysicalInventoryServiceError('El detalle de faltantes tiene un formato no válido.')
        }
        const productId = entry.id_producto ?? entry.productId
        const productName = entry.nombre_producto ?? entry.productName
        const quantity = nonNegativeInteger(entry.cantidad ?? entry.quantity)
        const unitCost = nonNegativeNumber(entry.costo_unitario ?? entry.unitCost)
        const lossValue = nonNegativeNumber(entry.valor_faltante ?? entry.lossValue)
        if (
          (typeof productId !== 'string' && typeof productId !== 'number')
          || typeof productName !== 'string'
          || quantity === undefined
          || unitCost === undefined
          || lossValue === undefined
        ) {
          throw new PhysicalInventoryServiceError('El detalle de faltantes tiene datos incompletos.')
        }
        return {
          productId: String(productId),
          productName,
          quantity,
          unitCost,
          lossValue,
        }
      })
      : (() => {
        throw new PhysicalInventoryServiceError('El detalle de faltantes tiene un formato no válido.')
      })()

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
    ...(lossesByProduct ? { lossesByProduct } : {}),
  }
}

function mapApiError(
  error: unknown,
  fallback: string,
  request?: PhysicalInventoryCountRequest,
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
    monto_resultante: 'finalAmount',
    tipo_resultado: 'resultType',
    sentido: 'resultType',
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

function validateCountRequest(request: PhysicalInventoryCountRequest) {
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

function validateCloseRequest(request: PhysicalInventoryCloseRequest) {
  const fieldErrors: Partial<Record<PhysicalInventoryField, string>> = {}
  if (!Number.isInteger(request.finalAmount) || request.finalAmount < 0) {
    fieldErrors.finalAmount = 'Ingresa un monto entero igual o mayor a 0.'
  }
  if (request.resultType !== 'charge' && request.resultType !== 'favor') {
    fieldErrors.resultType = 'Selecciona el tipo de resultado.'
  }
  if (!request.observation.trim()) {
    fieldErrors.observation = 'Registra una observación para cerrar el inventario.'
  }
  if (request.observation.length > 500) {
    fieldErrors.observation = 'La observación no puede superar 500 caracteres.'
  }
  if (Object.keys(fieldErrors).length) {
    throw new PhysicalInventoryServiceError(
      Object.values(fieldErrors)[0] ?? 'Revisa los datos del cierre.',
      400,
      fieldErrors,
    )
  }
}

function createRecord(
  request: PhysicalInventoryRequest,
  id: string,
  date = currentDateInBogota(),
): PhysicalInventoryRecord {
  const totals = summarizePhysicalCount(request.lines)
  const lossesByProduct = request.lines.flatMap((line): PhysicalInventoryLossLine[] => {
    const quantity = Math.max(0, line.systemStock - (line.countedQuantity ?? 0))
    if (quantity === 0) return []
    return [{
      productId: line.productId,
      productName: line.productName,
      quantity,
      unitCost: line.averageCost,
      lossValue: quantity * line.averageCost,
    }]
  })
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
    lossesByProduct,
  }
}

function countableProducts(products: ProductRecord[], localId: string) {
  return products.filter((product) => (
    product.status === 'active'
    && ((product.stockByLocal?.[localId] ?? 0) > 0 || product.salePrice !== null)
  ))
}

function validateDemoCount(
  request: PhysicalInventoryCountRequest,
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

async function loadDemoProducts(localId: string) {
  let products: ProductRecord[]
  try {
    products = await listProducts(localId)
  } catch (error) {
    if (error instanceof ProductosServiceError) {
      throw new PhysicalInventoryServiceError(error.message, error.status)
    }
    throw new PhysicalInventoryServiceError('No fue posible cargar el stock para verificar el conteo.')
  }
  return products
}

async function createDemoInventory(request: PhysicalInventoryCountRequest) {
  const drafts = readDemoDrafts()
  if (drafts.some((draft) => draft.request.localId === request.localId)) {
    throw new PhysicalInventoryServiceError(
      'Ya existe un inventario físico pendiente para este local.',
      409,
    )
  }
  const products = await loadDemoProducts(request.localId)
  validateDemoCount(request, products)
  const draft: DemoPhysicalInventoryDraft = {
    id: `physical-inventory-${request.localId}-${Date.now()}`,
    date: currentDateInBogota(),
    request,
  }
  writeDemoDrafts([draft, ...drafts])
  return draft.id
}

async function closeDemoInventory(
  inventoryId: string,
  closeRequest: PhysicalInventoryCloseRequest,
) {
  const drafts = readDemoDrafts()
  const draft = drafts.find((item) => item.id === inventoryId)
  if (!draft) {
    throw new PhysicalInventoryServiceError('No se encontró un inventario pendiente para cerrar.', 404)
  }
  validateCloseRequest(closeRequest)
  const products = await loadDemoProducts(draft.request.localId)
  validateDemoCount(draft.request, products)
  const request: PhysicalInventoryRequest = {
    ...draft.request,
    ...closeRequest,
  }
  const previousRecords = readDemoRecords()
  const record = createRecord(request, draft.id, draft.date)
  writeDemoRecords([record, ...previousRecords])
  try {
    writeDemoDrafts(drafts.filter((item) => item.id !== inventoryId))
    reconcileDemoStock(request.localId, request.lines.map((line) => ({
      productId: line.productId,
      systemStock: line.systemStock,
      countedStock: getCountedStock(line),
    })), {
      type: 'Ajuste de inventario físico',
      origin: `Inventario físico · ${request.localName}`,
      recordedAt: `${draft.date}T12:00:00-05:00`,
    })
  } catch (error) {
    writeDemoRecords(previousRecords)
    writeDemoDrafts(drafts)
    if (error instanceof ProductosServiceError) {
      throw new PhysicalInventoryServiceError(error.message, error.status)
    }
    if (error instanceof PhysicalInventoryServiceError) throw error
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
  localId: string,
): { units: number; cost: number } {
  const costByProduct = new Map(products.map((product) => [
    product.id,
    product.averageCostByLocal?.[localId] ?? product.averageCost,
  ]))
  return damagedRecords.reduce((summary, record) => {
    const lossValue = record.lossValue
      ?? record.quantity * (record.unitCost ?? costByProduct.get(record.productId) ?? 0)
    return {
      units: summary.units + record.quantity,
      cost: summary.cost + lossValue,
    }
  }, { units: 0, cost: 0 })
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

function mapApiManagerResult(value: unknown): PhysicalInventoryManagerResult | null {
  if (value === null || (Array.isArray(value) && value.length === 0)) return null
  if (!isRecord(value)) {
    throw new PhysicalInventoryServiceError('El resultado del inventario no tiene un formato válido.')
  }

  const finalAmount = nonNegativeNumber(value.monto_resultante ?? value.monto_final)
  const resultType = mapApiResultType(value.sentido ?? value.tipo_resultado)
  const observation = value.observacion
  const rawDate = value.fecha ?? value.fecha_inventario
  const date = typeof rawDate === 'string' && Number.isFinite(Date.parse(rawDate))
    ? rawDate.slice(0, 10)
    : undefined
  const rawShortages = value.productos_faltantes ?? value.faltantes
  const rawSurpluses = value.productos_sobrantes ?? value.sobrantes
  const shortageProducts = rawShortages === undefined ? undefined : nonNegativeNumber(rawShortages)
  const surplusProducts = rawSurpluses === undefined ? undefined : nonNegativeNumber(rawSurpluses)

  if (
    finalAmount === undefined
    || !resultType
    || (observation !== undefined && typeof observation !== 'string')
    || (rawShortages !== undefined && (!Number.isInteger(shortageProducts) || shortageProducts === undefined))
    || (rawSurpluses !== undefined && (!Number.isInteger(surplusProducts) || surplusProducts === undefined))
  ) {
    throw new PhysicalInventoryServiceError('El resultado del inventario tiene datos incompletos.')
  }

  return {
    ...(date ? { date } : {}),
    finalAmount,
    resultType,
    observation: typeof observation === 'string' ? observation : '',
    ...(shortageProducts !== undefined ? { shortageProducts } : {}),
    ...(surplusProducts !== undefined ? { surplusProducts } : {}),
  }
}

function mapApiComparisonLine(value: unknown, index: number): PhysicalInventoryComparisonLine {
  if (!isRecord(value)) {
    throw new PhysicalInventoryServiceError('Una línea de resultados no tiene un formato válido.')
  }
  const product = isRecord(value.producto) ? value.producto : {}
  const productName = typeof value.producto === 'string'
    ? value.producto.trim()
    : typeof product.nombre === 'string'
      ? product.nombre.trim()
      : typeof product.name === 'string'
        ? product.name.trim()
        : ''
  const rawProductId = value.id_producto ?? product.id_producto ?? product.id ?? productName
  const systemStock = nonNegativeInteger(value.stock_sistema)
  const countedQuantity = nonNegativeInteger(value.cantidad_contada)
  const difference = value.diferencia

  if (
    !productName
    || (typeof rawProductId !== 'string' && typeof rawProductId !== 'number')
    || systemStock === undefined
    || countedQuantity === undefined
    || typeof difference !== 'number'
    || !Number.isInteger(difference)
  ) {
    throw new PhysicalInventoryServiceError(`La comparación del producto ${index + 1} tiene datos incompletos.`)
  }

  return {
    productId: String(rawProductId),
    productName,
    systemStock,
    countedQuantity,
    difference,
  }
}

function mapApiComparisonResults(value: unknown): PhysicalInventoryComparisonLine[] {
  const rows = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.resultados)
      ? value.resultados
      : undefined
  if (!rows) {
    throw new PhysicalInventoryServiceError('La respuesta de resultados del inventario no tiene un formato válido.')
  }
  return rows.map(mapApiComparisonLine)
}

function mapApiInventoryReminder(value: unknown): PhysicalInventoryReminder {
  if (!isRecord(value)) {
    throw new PhysicalInventoryServiceError('Un recordatorio de inventario no tiene un formato válido.')
  }

  const local = isRecord(value.local) ? value.local : {}
  const localName = typeof value.local === 'string'
    ? value.local.trim()
    : typeof value.nombre_local === 'string'
      ? value.nombre_local.trim()
      : typeof local.nombre === 'string'
        ? local.nombre.trim()
        : typeof local.name === 'string'
          ? local.name.trim()
          : ''
  const rawLocalId = value.id_local ?? value.local_id ?? local.id
  const nextInventoryDate = value.proximo_inventario
  const daysRemaining = value.dias_restantes

  if (
    !localName
    || typeof nextInventoryDate !== 'string'
    || !Number.isFinite(Date.parse(nextInventoryDate))
    || typeof daysRemaining !== 'number'
    || !Number.isInteger(daysRemaining)
  ) {
    throw new PhysicalInventoryServiceError('El recordatorio de inventario tiene datos incompletos.')
  }

  return {
    localId: typeof rawLocalId === 'string' || typeof rawLocalId === 'number'
      ? String(rawLocalId)
      : localName,
    localName,
    nextInventoryDate: nextInventoryDate.slice(0, 10),
    daysRemaining,
  }
}

export async function listUpcomingPhysicalInventoryReminders(): Promise<PhysicalInventoryReminder[]> {
  if (isDemoAuthEnabled) {
    const [records, locals] = await Promise.all([
      listPhysicalInventoryRecords(),
      listLocals(),
    ])
    const latestByLocal = new Map<string, PhysicalInventoryRecord>()
    for (const record of records) {
      const current = latestByLocal.get(record.localId)
      if (!current || record.date > current.date) latestByLocal.set(record.localId, record)
    }

    const today = currentDateInBogota()
    return locals
      .filter((local) => local.status === 'active')
      .map((local) => {
        const latestRecord = latestByLocal.get(local.id)
        const nextInventoryDate = latestRecord
          ? dateDaysAfter(latestRecord.date, 180)
          : today
        return {
          localId: local.id,
          localName: local.name,
          nextInventoryDate,
          daysRemaining: daysBetween(today, nextInventoryDate),
        }
      })
      .sort((left, right) => left.daysRemaining - right.daysRemaining)
  }

  try {
    const { data } = await http.get<unknown>('/inventarios-fisicos/proximos', {
      mycellSkipGlobalErrorToast: true,
    })
    if (!Array.isArray(data)) {
      throw new PhysicalInventoryServiceError('La respuesta de próximos inventarios no tiene un formato válido.')
    }
    return data
      .map(mapApiInventoryReminder)
      .sort((left, right) => left.daysRemaining - right.daysRemaining)
  } catch (error) {
    if (error instanceof PhysicalInventoryServiceError) throw error
    throw mapApiError(error, 'No fue posible cargar los próximos inventarios.')
  }
}

export async function getManagerPhysicalInventoryResult(
  localId: string,
): Promise<PhysicalInventoryManagerResult | null> {
  if (!localId) {
    throw new PhysicalInventoryServiceError('No tienes un local asignado para consultar el resultado.', 403)
  }

  if (isDemoAuthEnabled) {
    const records = await listPhysicalInventoryRecords(localId)
    const record = records[0]
    return record
      ? {
          date: record.date,
          finalAmount: record.finalAmount,
          resultType: record.resultType,
          observation: record.observation,
          shortageProducts: record.shortageProducts,
          surplusProducts: record.surplusProducts,
        }
      : null
  }

  try {
    const { data } = await http.get<unknown>('/inventarios-fisicos/resultado', {
      params: { local: localId },
      mycellSkipGlobalErrorToast: true,
    })
    return mapApiManagerResult(data)
  } catch (error) {
    if (error instanceof PhysicalInventoryServiceError) throw error
    if (axios.isAxiosError(error) && error.response?.status === 404) return null
    throw mapApiError(error, 'No fue posible cargar el resultado del inventario físico.')
  }
}

export async function getPhysicalInventoryResults(
  inventoryId: string,
): Promise<PhysicalInventoryComparisonLine[]> {
  if (!inventoryId) {
    throw new PhysicalInventoryServiceError('No se indicó el inventario físico que se debe consultar.', 400)
  }

  if (isDemoAuthEnabled) {
    const draft = readDemoDrafts().find((item) => item.id === inventoryId)
    if (!draft) {
      throw new PhysicalInventoryServiceError('No se encontró el conteo físico pendiente.', 404)
    }
    return draft.request.lines.map((line) => ({
      productId: line.productId,
      productName: line.productName,
      systemStock: line.systemStock,
      countedQuantity: getCountedStock(line),
      difference: getCountedStock(line) - line.systemStock,
    }))
  }

  try {
    const { data } = await http.get<unknown>(
      `/inventarios-fisicos/${encodeURIComponent(inventoryId)}/resultados`,
      { mycellSkipGlobalErrorToast: true },
    )
    return mapApiComparisonResults(data)
  } catch (error) {
    if (error instanceof PhysicalInventoryServiceError) throw error
    throw mapApiError(error, 'No fue posible cargar los resultados del inventario físico.')
  }
}

export async function createPhysicalInventory(
  request: PhysicalInventoryCountRequest,
): Promise<string> {
  validateCountRequest(request)
  if (isDemoAuthEnabled) return createDemoInventory(request)

  try {
    const { data } = await http.post<unknown>('/inventarios-fisicos', {
      id_local: request.localId,
      lineas: request.lines.map((line) => ({
        id_producto: line.productId,
        cantidad_contada: getCountedStock(line),
      })),
    }, { mycellSkipGlobalErrorToast: true })
    const rawId = isRecord(data) ? data.id_inventario_fisico ?? data.id : undefined
    if (typeof rawId !== 'string' && typeof rawId !== 'number') {
      throw new PhysicalInventoryServiceError(
        'El conteo se guardó, pero la respuesta no incluyó el identificador del inventario.',
        502,
      )
    }
    return String(rawId)
  } catch (error) {
    if (error instanceof PhysicalInventoryServiceError) throw error
    throw mapApiError(
      error, 'No fue posible guardar el conteo del inventario físico. Intenta de nuevo.',
      request,
    )
  }
}

export async function closePhysicalInventory(
  inventoryId: string,
  request: PhysicalInventoryCloseRequest,
): Promise<void> {
  if (!inventoryId) {
    throw new PhysicalInventoryServiceError('No se indicó el inventario físico que se debe cerrar.', 400)
  }
  validateCloseRequest(request)
  if (isDemoAuthEnabled) {
    await closeDemoInventory(inventoryId, request)
    return
  }

  try {
    await http.patch<unknown>(
      `/inventarios-fisicos/${encodeURIComponent(inventoryId)}/cerrar`,
      {
        monto_resultante: request.finalAmount,
        sentido: request.resultType === 'charge' ? 'cargo' : 'favor',
        observacion: request.observation.trim(),
      },
      { mycellSkipGlobalErrorToast: true },
    )
  } catch (error) {
    if (error instanceof PhysicalInventoryServiceError) throw error
    throw mapApiError(error, 'No fue posible cerrar el inventario físico. Intenta de nuevo.')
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
    const period = mapDamagedPeriod(damagedRecords, products, localId)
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
