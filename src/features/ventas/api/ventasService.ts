import axios from 'axios'
import { http } from '../../../shared/services/http'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import {
  applyDemoStockExit,
  getProductAverageCost,
  listProducts,
  ProductosServiceError,
  returnDemoStockExit,
} from '../../productos/api/productosService'
import type {
  CashSummary,
  DailySalesResult,
  SaleDisplayMetadata,
  PaymentMethodRecord,
  SaleField,
  SaleRecord,
  SaleRecordLine,
  SaleRequest,
  SaleResult,
} from '../types'

const salesStorageKey = 'mycell_demo_sales'
const demoDelayMs = 250

const demoPaymentMethods: PaymentMethodRecord[] = [
  { id: 'demo-payment-cash', name: 'Efectivo' },
  { id: 'demo-payment-transfer', name: 'Transferencia' },
]

interface ApiPaymentMethod {
  id_medio_pago: string | number
  nombre: string
}

interface ApiSaleResponse {
  numero_venta: string | number
  total: number
}

interface DemoSaleRecord {
  number: string
  total: number
  localId?: string
  localName?: string
  paymentMethodName?: string
  sellerName?: string | null
  createdAt?: string
  lines?: SaleRecordLine[]
  status?: string
  cancellationReason?: string
}

type ApiRecord = Record<string, unknown>

export class VentasServiceError extends Error {
  readonly status: number
  readonly fieldErrors: Partial<Record<SaleField, string>>

  constructor(
    message: string,
    status: number,
    fieldErrors: Partial<Record<SaleField, string>> = {},
  ) {
    super(message)
    this.name = 'VentasServiceError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

function waitForDemo() {
  return new Promise<void>((resolve) => window.setTimeout(resolve, demoDelayMs))
}

function normalizeText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase()
}

function isRecord(value: unknown): value is ApiRecord {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function firstValue(record: ApiRecord, ...keys: string[]): unknown {
  return keys.map((key) => record[key]).find((value) => value !== undefined && value !== null)
}

function stringValue(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function numberValue(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

function displayName(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (!isRecord(value)) return undefined
  return stringValue(firstValue(value, 'nombre', 'name', 'nombre_completo'))
}

function mapApiSaleLine(value: unknown): SaleRecordLine {
  if (typeof value === 'string') {
    return {
      productName: value,
      quantity: 1,
    }
  }
  if (!isRecord(value)) {
    throw new VentasServiceError('Una venta tiene productos con un formato no válido.', 500)
  }
  const product = firstValue(value, 'producto', 'product')
  const warranty = firstValue(value, 'garantia', 'warranty')
  const productRecord = isRecord(product) ? product : {}
  const warrantyRecord = isRecord(warranty) ? warranty : {}
  const name = stringValue(firstValue(
    value,
    'nombre_producto',
    'producto_nombre',
    'nombre',
    'productName',
  )) ?? displayName(product)
  const quantity = numberValue(firstValue(value, 'cantidad', 'quantity')) ?? 1
  if (!name || !Number.isFinite(quantity) || quantity < 1) {
    throw new VentasServiceError('Una venta tiene productos con datos incompletos.', 500)
  }

  const warrantyDays = numberValue(firstValue(
    value,
    'dias_garantia',
    'garantia_dias',
    'warrantyDays',
  )) ?? numberValue(firstValue(warrantyRecord, 'dias', 'dias_garantia', 'days'))
    ?? numberValue(firstValue(productRecord, 'dias_garantia', 'warrantyDays'))
  const unitPrice = numberValue(firstValue(
    value,
    'precio_unitario',
    'precio_venta',
    'unitPrice',
  )) ?? numberValue(firstValue(productRecord, 'precio_venta', 'salePrice'))
  const unitCostAtSale = numberValue(firstValue(
    value,
    'costo_unitario',
    'costo_en_venta',
    'unitCostAtSale',
  )) ?? numberValue(firstValue(productRecord, 'costo_unitario', 'averageCost'))
  const claimedQuantity = numberValue(firstValue(
    value,
    'unidades_reclamadas',
    'claimedQuantity',
    'claimed_units',
  ))
  const hasBeenClaimed = firstValue(value, 'reclamado', 'claimed') === true
  const warrantyExpiresAt = stringValue(firstValue(
    value,
    'fecha_vencimiento_garantia',
    'fecha_vencimiento',
    'vencimiento_garantia',
    'warrantyExpiresAt',
  )) ?? stringValue(firstValue(warrantyRecord, 'vence_en', 'fecha_vencimiento', 'expiresAt'))
  const warrantyCurrentValue = firstValue(
    value,
    'garantia_vigente',
    'warrantyCurrent',
  ) ?? firstValue(warrantyRecord, 'vigente', 'current')
  const warrantyCurrent = typeof warrantyCurrentValue === 'boolean'
    ? warrantyCurrentValue
    : undefined
  const productId = stringValue(firstValue(
    value,
    'id_producto',
    'producto_id',
    'productId',
  )) ?? stringValue(firstValue(productRecord, 'id_producto', 'id', 'productId'))

  return {
    ...(productId ? { productId } : {}),
    productName: name,
    quantity,
    ...(unitPrice !== undefined ? { unitPrice } : {}),
    ...(unitCostAtSale !== undefined ? { unitCostAtSale } : {}),
    ...((claimedQuantity !== undefined || hasBeenClaimed)
      ? { claimedQuantity: claimedQuantity ?? quantity }
      : {}),
    ...(warrantyDays !== undefined ? { warrantyDays } : {}),
    ...(warrantyExpiresAt ? { warrantyExpiresAt } : {}),
    ...(warrantyCurrent !== undefined ? { warrantyCurrent } : {}),
  }
}

function mapApiSale(
  value: unknown,
  fallbackLocalId = '',
  fallbackLocalName = '',
): SaleRecord {
  if (!isRecord(value)) {
    throw new VentasServiceError('Una venta tiene un formato no válido.', 500)
  }

  const saleNumber = stringValue(firstValue(value, 'numero_venta', 'numero', 'saleNumber'))
  const total = numberValue(firstValue(value, 'total', 'total_venta')) ?? 0
  if (!saleNumber || total < 0) {
    throw new VentasServiceError('Una venta tiene datos incompletos.', 500)
  }

  const topLevelProduct = firstValue(value, 'producto', 'product')
  const linesValue = firstValue(value, 'lineas', 'productos', 'items', 'lines', 'detalles')
    ?? (topLevelProduct !== undefined
      ? [isRecord(topLevelProduct)
        ? {
          ...topLevelProduct,
          garantia_vigente: firstValue(value, 'garantia_vigente', 'warrantyCurrent'),
          unidades_reclamadas: firstValue(value, 'unidades_reclamadas', 'claimedQuantity'),
        }
        : {
          nombre: topLevelProduct,
          garantia_vigente: firstValue(value, 'garantia_vigente', 'warrantyCurrent'),
          unidades_reclamadas: firstValue(value, 'unidades_reclamadas', 'claimedQuantity'),
        }]
      : undefined)
  if (linesValue !== undefined && !Array.isArray(linesValue)) {
    throw new VentasServiceError('Los productos de una venta tienen un formato no válido.', 500)
  }
  const lines = Array.isArray(linesValue) ? linesValue.map(mapApiSaleLine) : []
  const localValue = firstValue(value, 'local', 'store')
  const localRecord = isRecord(localValue) ? localValue : {}
  const soldDate = stringValue(firstValue(
    value,
    'fecha_venta',
    'fecha',
    'registrado_en',
    'creado_en',
    'soldAt',
  )) ?? ''
  const soldTime = stringValue(firstValue(value, 'hora', 'hora_venta'))
  const soldAt = soldDate && soldTime && !soldDate.includes('T')
    ? `${soldDate}T${soldTime}-05:00`
    : soldDate
  const saleId = stringValue(firstValue(value, 'id_venta', 'id', 'saleId')) ?? saleNumber
  const localId = stringValue(firstValue(value, 'id_local', 'local_id'))
    ?? stringValue(firstValue(localRecord, 'id_local', 'id'))
    ?? fallbackLocalId
  const localName = displayName(localValue)
    ?? stringValue(firstValue(value, 'nombre_local', 'local_nombre'))
    ?? fallbackLocalName
  const sellerName = displayName(firstValue(value, 'vendedor', 'seller'))
    ?? stringValue(firstValue(value, 'nombre_vendedor', 'vendedor_nombre'))
    ?? null
  const paymentMethodName = displayName(firstValue(
    value,
    'medio_pago',
    'metodo_pago',
    'forma_pago',
    'paymentMethod',
  )) ?? stringValue(firstValue(value, 'nombre_medio_pago', 'medio_pago_nombre')) ?? '—'
  const profit = numberValue(firstValue(value, 'ganancia', 'utilidad', 'profit'))
  const cancellationReason = stringValue(firstValue(
    value,
    'motivo_anulacion',
    'motivo',
    'cancellationReason',
  ))

  return {
    id: saleId,
    saleNumber,
    soldAt,
    localId,
    localName,
    lines,
    sellerName,
    paymentMethodName,
    total,
    ...(profit !== undefined ? { profit } : {}),
    status: stringValue(firstValue(value, 'estado', 'status')) ?? 'Activa',
    ...(cancellationReason ? { cancellationReason } : {}),
  }
}

function mapCashSummary(value: unknown): CashSummary {
  if (!isRecord(value)) {
    throw new VentasServiceError('El resumen de caja tiene un formato no válido.', 500)
  }
  const income = numberValue(firstValue(value, 'ingresos', 'income'))
  const expenses = numberValue(firstValue(value, 'egresos', 'expenses'))
  const balance = numberValue(firstValue(value, 'saldo', 'balance'))
  if (income === undefined || expenses === undefined || balance === undefined) {
    throw new VentasServiceError('El resumen de caja tiene datos incompletos.', 500)
  }
  return { income, expenses, balance }
}

function getTodayDate() {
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

function dateOnly(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => (
    parts.find((value) => value.type === type)?.value ?? ''
  )
  return `${part('year')}-${part('month')}-${part('day')}`
}

function addDays(value: string, days: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

function getAfterSalesDemoSale(saleNumber: string, localId: string, localName: string) {
  if (localId !== 'demo-local-centro') return undefined

  const today = getTodayDate()
  const demoSales: Record<string, DemoSaleRecord> = {
    '1048': {
      number: '1048',
      total: 40000,
      localId,
      localName,
      paymentMethodName: 'Efectivo',
      sellerName: 'Kevin Arango',
      createdAt: `${today}T14:58:00-05:00`,
      lines: [
        {
          productId: 'demo-product-1',
          productName: 'Funda iPhone 14 negra',
          quantity: 2,
          unitPrice: 12000,
          warrantyDays: 30,
        },
        {
          productId: 'demo-product-3',
          productName: 'Vidrio templado iPhone 13',
          quantity: 2,
          unitPrice: 8000,
          warrantyDays: 15,
        },
      ],
    },
    '1012': {
      number: '1012',
      total: 73000,
      localId,
      localName,
      paymentMethodName: 'Efectivo',
      sellerName: 'Laura Gómez',
      createdAt: `${addDays(today, -20)}T16:40:00-05:00`,
      lines: [
        {
          productId: 'demo-product-7',
          productName: 'Audífonos Bluetooth TWS Pro',
          quantity: 1,
          unitPrice: 65000,
          warrantyDays: 180,
        },
        {
          productId: 'demo-product-3',
          productName: 'Vidrio templado iPhone 13',
          quantity: 1,
          unitPrice: 8000,
          warrantyDays: 15,
        },
      ],
    },
    '987': {
      number: '987',
      total: 12000,
      localId,
      localName,
      paymentMethodName: 'Efectivo',
      sellerName: 'Kevin Arango',
      createdAt: `${addDays(today, -60)}T11:30:00-05:00`,
      lines: [{
        productId: 'demo-product-1',
        productName: 'Funda iPhone 14 negra',
        quantity: 1,
        unitPrice: 12000,
        warrantyDays: 30,
      }],
    },
  }
  const sale = demoSales[saleNumber]
  return sale ? mapDemoSale(sale, localId, localName) : undefined
}

function mapDemoSale(
  sale: DemoSaleRecord,
  fallbackLocalId = '',
  fallbackLocalName = '',
): SaleRecord {
  return {
    id: sale.number,
    saleNumber: sale.number,
    soldAt: sale.createdAt ?? '',
    localId: sale.localId ?? fallbackLocalId,
    localName: sale.localName ?? fallbackLocalName,
    lines: sale.lines ?? [],
    sellerName: sale.sellerName ?? null,
    paymentMethodName: sale.paymentMethodName ?? '—',
    total: sale.total,
    status: sale.status ?? 'Activa',
    ...(sale.cancellationReason ? { cancellationReason: sale.cancellationReason } : {}),
  }
}

function isCancelledSale(status: string) {
  const normalized = normalizeText(status)
  return normalized.includes('anul') || normalized.includes('cancel')
}

function parsePaymentMethod(value: ApiPaymentMethod): PaymentMethodRecord | null {
  if (
    (typeof value.id_medio_pago !== 'number' && typeof value.id_medio_pago !== 'string')
    || typeof value.nombre !== 'string'
  ) {
    throw new VentasServiceError('La respuesta de medios de pago no tiene un formato válido.', 500)
  }

  const normalizedName = normalizeText(value.nombre)
  if (normalizedName === 'efectivo') {
    return { id: String(value.id_medio_pago), name: 'Efectivo' }
  }
  if (normalizedName.startsWith('transferencia')) {
    return { id: String(value.id_medio_pago), name: 'Transferencia' }
  }
  return null
}

export async function listPaymentMethods(): Promise<PaymentMethodRecord[]> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    return demoPaymentMethods
  }

  try {
    const { data } = await http.get<unknown>('/medios-pago', {
      mycellSkipGlobalErrorToast: true,
    })
    if (!Array.isArray(data)) {
      throw new VentasServiceError('La respuesta de medios de pago no tiene un formato válido.', 500)
    }

    const methods = data
      .map((value) => {
        if (!value || typeof value !== 'object') {
          throw new VentasServiceError('La respuesta de medios de pago no tiene un formato válido.', 500)
        }
        return parsePaymentMethod(value as ApiPaymentMethod)
      })
      .filter((method): method is PaymentMethodRecord => method !== null)
    const cash = methods.find((method) => method.name === 'Efectivo')
    const transfer = methods.find((method) => method.name === 'Transferencia')
    if (!cash || !transfer) {
      throw new VentasServiceError('No fue posible cargar Efectivo y Transferencia.', 500)
    }
    return [cash, transfer]
  } catch (error) {
    if (error instanceof VentasServiceError) throw error
    throw getApiError(error, 'No fue posible cargar las formas de pago.')
  }
}

function mapApiField(field: string): SaleField | undefined {
  const normalized = field.toLocaleLowerCase()
  if (['id_local', 'local_id', 'local'].includes(normalized)) return 'localId'
  if (['id_medio_pago', 'medio_pago', 'payment_method_id'].includes(normalized)) {
    return 'paymentMethodId'
  }
  if (['id_vendedor', 'vendedor', 'seller_id'].includes(normalized)) return 'sellerId'
  if (['lineas', 'lines', 'id_producto', 'cantidad'].includes(normalized)) return 'lines'
  if (['motivo', 'motivo_anulacion', 'reason', 'cancellation_reason'].includes(normalized)) {
    return 'cancellationReason'
  }
  return undefined
}

function extractFieldErrors(data: unknown): Partial<Record<SaleField, string>> {
  if (!data || typeof data !== 'object') return {}
  const response = data as { errors?: unknown; detail?: unknown }
  const errors = response.errors ?? (
    response.detail && typeof response.detail === 'object' ? response.detail : undefined
  )
  const fields: Partial<Record<SaleField, string>> = {}

  if (Array.isArray(errors)) {
    errors.forEach((value) => {
      if (!value || typeof value !== 'object') return
      const item = value as { loc?: unknown; msg?: unknown; message?: unknown }
      const location = Array.isArray(item.loc) ? item.loc.at(-1) : item.loc
      const field = typeof location === 'string' ? mapApiField(location) : undefined
      const message = item.msg ?? item.message
      if (field && typeof message === 'string') fields[field] = message
    })
  } else if (errors && typeof errors === 'object') {
    Object.entries(errors).forEach(([name, value]) => {
      const field = mapApiField(name)
      const message = Array.isArray(value) ? value[0] : value
      if (field && typeof message === 'string') fields[field] = message
    })
  }

  return fields
}

function getApiError(error: unknown, fallback: string) {
  if (!axios.isAxiosError(error)) return new VentasServiceError(fallback, 500)
  const status = error.response?.status ?? 0
  const fields = extractFieldErrors(error.response?.data)
  const data = error.response?.data as { message?: unknown; detail?: unknown } | undefined
  const responseMessage = data?.message ?? data?.detail

  if (status === 422) {
    return new VentasServiceError('No se pudo completar la venta', status)
  }
  return new VentasServiceError(
    status === 400 && typeof responseMessage === 'string'
      ? responseMessage
      : fallback,
    status || 500,
    status === 400 ? fields : {},
  )
}

function getCancellationApiError(error: unknown) {
  const fallback = 'No fue posible anular la venta. Intenta de nuevo.'
  if (!axios.isAxiosError(error)) return new VentasServiceError(fallback, 500)
  const status = error.response?.status ?? 0
  const data = error.response?.data as { message?: unknown; detail?: unknown } | undefined
  const fields = extractFieldErrors(error.response?.data)
  if (status === 409) {
    return new VentasServiceError('La venta ya fue anulada.', status)
  }
  const responseMessage = data?.message ?? data?.detail
  return new VentasServiceError(
    status === 400 && typeof responseMessage === 'string'
      ? responseMessage
      : status === 400
        ? 'Revisa el motivo de la anulación.'
        : fallback,
    status || 500,
    status === 400 ? fields : {},
  )
}

function readDemoSales(): DemoSaleRecord[] {
  try {
    const raw = localStorage.getItem(salesStorageKey)
    if (!raw) return []
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return value.flatMap((entry) => {
      if (!isRecord(entry)) return []
      const number = stringValue(entry.number)
      const total = numberValue(entry.total)
      if (!number || total === undefined) return []
      const lines = Array.isArray(entry.lines)
        ? entry.lines.flatMap((line): SaleRecordLine[] => {
          if (!isRecord(line)) return []
          const productName = stringValue(line.productName)
          const quantity = numberValue(line.quantity)
          if (!productName || quantity === undefined || quantity < 1) return []
          const unitPrice = numberValue(line.unitPrice)
          const unitCostAtSale = numberValue(line.unitCostAtSale)
          const claimedQuantity = numberValue(line.claimedQuantity)
          const warrantyDays = numberValue(line.warrantyDays)
          const warrantyExpiresAt = stringValue(line.warrantyExpiresAt)
          const productId = stringValue(line.productId)
          const warrantyCurrent = typeof line.warrantyCurrent === 'boolean'
            ? line.warrantyCurrent
            : undefined
          return [{
            ...(productId ? { productId } : {}),
            productName,
            quantity,
            ...(unitPrice !== undefined ? { unitPrice } : {}),
            ...(unitCostAtSale !== undefined ? { unitCostAtSale } : {}),
            ...(claimedQuantity !== undefined ? { claimedQuantity } : {}),
            ...(warrantyDays !== undefined ? { warrantyDays } : {}),
            ...(warrantyExpiresAt ? { warrantyExpiresAt } : {}),
            ...(warrantyCurrent !== undefined ? { warrantyCurrent } : {}),
          }]
        })
        : undefined
      return [{
        number,
        total,
        ...(stringValue(entry.localId) ? { localId: stringValue(entry.localId) } : {}),
        ...(stringValue(entry.localName) ? { localName: stringValue(entry.localName) } : {}),
        ...(stringValue(entry.paymentMethodName)
          ? { paymentMethodName: stringValue(entry.paymentMethodName) }
          : {}),
        ...(typeof entry.sellerName === 'string' || entry.sellerName === null
          ? { sellerName: entry.sellerName }
          : {}),
        ...(stringValue(entry.createdAt) ? { createdAt: stringValue(entry.createdAt) } : {}),
        ...(lines ? { lines } : {}),
        ...(stringValue(entry.status) ? { status: stringValue(entry.status) } : {}),
        ...(stringValue(entry.cancellationReason)
          ? { cancellationReason: stringValue(entry.cancellationReason) }
          : {}),
      }]
    })
  } catch {
    return []
  }
}

function getDemoSalesForLocal(localId: string, localName = '') {
  return readDemoSales()
    .filter((sale) => sale.localId === localId)
    .map((sale) => mapDemoSale(sale, localId, localName))
}

function isWithinRange(sale: SaleRecord, from: string, to: string) {
  const date = dateOnly(sale.soldAt)
  return Boolean(date && date >= from && date <= to)
}

export async function listDailySales(
  localId: string,
  localName = '',
): Promise<DailySalesResult> {
  if (!localId) throw new VentasServiceError('No tienes un local asignado.', 400)
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const sales = getDemoSalesForLocal(localId, localName)
      .filter((sale) => dateOnly(sale.soldAt) === getTodayDate() && !isCancelledSale(sale.status))
      .sort((left, right) => right.soldAt.localeCompare(left.soldAt))
    const income = sales.reduce((sum, sale) => sum + sale.total, 0)
    return {
      sales,
      cashSummary: { income, expenses: 0, balance: income },
    }
  }

  try {
    const { data } = await http.get<unknown>('/ventas/dia', {
      params: { local: localId },
      mycellSkipGlobalErrorToast: true,
    })
    if (!isRecord(data) || !Array.isArray(data.ventas)) {
      throw new VentasServiceError('La respuesta de ventas del día no tiene un formato válido.', 500)
    }
    return {
      sales: data.ventas
        .map((sale) => mapApiSale(sale, localId, localName))
        .filter((sale) => !isCancelledSale(sale.status)),
      cashSummary: mapCashSummary(data.resumen_caja),
    }
  } catch (error) {
    if (error instanceof VentasServiceError) throw error
    throw getApiError(error, 'No fue posible cargar las ventas del día. Intenta de nuevo.')
  }
}

export async function listSalesByDateRange(
  localId: string,
  from: string,
  to: string,
  localName = '',
): Promise<SaleRecord[]> {
  if (!localId) throw new VentasServiceError('Selecciona un local para consultar sus ventas.', 400)
  if (isDemoAuthEnabled) {
    await waitForDemo()
    return getDemoSalesForLocal(localId, localName)
      .filter((sale) => isWithinRange(sale, from, to))
      .sort((left, right) => right.soldAt.localeCompare(left.soldAt))
  }

  try {
    const { data } = await http.get<unknown>('/ventas', {
      params: { local: localId, desde: from, hasta: to },
      mycellSkipGlobalErrorToast: true,
    })
    const records = Array.isArray(data)
      ? data
      : isRecord(data) && Array.isArray(data.ventas)
        ? data.ventas
        : undefined
    if (!records) {
      throw new VentasServiceError('La respuesta del historial de ventas no tiene un formato válido.', 500)
    }
    return records.map((sale) => mapApiSale(sale, localId, localName))
  } catch (error) {
    if (error instanceof VentasServiceError) throw error
    throw getApiError(error, 'No fue posible consultar el historial de ventas. Intenta de nuevo.')
  }
}

export async function findSaleByNumber(
  saleNumber: string,
  localId: string,
  localName = '',
): Promise<SaleRecord> {
  if (!saleNumber || !localId) {
    throw new VentasServiceError('Ingresa el número de venta.', 400)
  }
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const sale = getDemoSalesForLocal(localId, localName)
      .find((record) => record.saleNumber === saleNumber)
    if (sale) return sale
    if (localId === 'demo-local-centro' && saleNumber === '1048') {
      return mapDemoSale({
        number: '1048',
        total: 40000,
        localId,
        localName,
        paymentMethodName: 'Efectivo',
        sellerName: 'Kevin Arango',
        createdAt: '2026-12-12T14:58:00-05:00',
        lines: [
          {
            productName: 'Funda iPhone 14 negra',
            quantity: 2,
            warrantyDays: 30,
            warrantyExpiresAt: '2027-01-11',
          },
          {
            productName: 'Vidrio templado iPhone 13',
            quantity: 2,
            warrantyDays: 15,
            warrantyExpiresAt: '2026-12-27',
          },
        ],
      }, localId, localName)
    }
    throw new VentasServiceError('No encontramos una venta con ese número.', 404)
  }

  try {
    const { data } = await http.get<unknown>(`/ventas/${encodeURIComponent(saleNumber)}`, {
      params: { local: localId },
      mycellSkipGlobalErrorToast: true,
    })
    const result = isRecord(data) && isRecord(data.venta) ? data.venta : data
    return mapApiSale(result, localId, localName)
  } catch (error) {
    if (error instanceof VentasServiceError) throw error
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      throw new VentasServiceError('No encontramos una venta con ese número.', 404)
    }
    throw getApiError(error, 'No fue posible buscar la venta. Intenta de nuevo.')
  }
}

export async function findSaleForAfterSales(
  saleNumber: string,
  localId: string,
  localName = '',
): Promise<SaleRecord> {
  if (!saleNumber || !localId) {
    throw new VentasServiceError('Ingresa el número de venta.', 400)
  }
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const sale = getDemoSalesForLocal(localId, localName)
      .find((record) => record.saleNumber === saleNumber)
    if (sale) return sale
    const exampleSale = getAfterSalesDemoSale(saleNumber, localId, localName)
    if (exampleSale) return exampleSale
    throw new VentasServiceError('Venta no encontrada.', 404)
  }

  try {
    const { data } = await http.get<unknown>(`/ventas/${encodeURIComponent(saleNumber)}`, {
      params: { local: localId },
      mycellSkipGlobalErrorToast: true,
    })
    const result = isRecord(data) && isRecord(data.venta) ? data.venta : data
    return mapApiSale(result, localId, localName)
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      throw new VentasServiceError('Venta no encontrada.', 404)
    }
    if (axios.isAxiosError(error) && error.response?.status === 410) {
      const data = error.response.data
      const result = isRecord(data) && isRecord(data.venta) ? data.venta : data
      try {
        const sale = mapApiSale(result, localId, localName)
        return {
          ...sale,
          lines: sale.lines.map((line) => ({ ...line, warrantyCurrent: false })),
        }
      } catch {
        throw new VentasServiceError('La garantía de esta venta está vencida.', 410)
      }
    }
    if (error instanceof VentasServiceError) throw error
    throw getApiError(error, 'No fue posible buscar la venta. Intenta de nuevo.')
  }
}

export async function cancelSale(saleId: string, reason: string): Promise<void> {
  const normalizedReason = reason.trim()
  if (!saleId || normalizedReason.length < 5) {
    throw new VentasServiceError(
      'Escribe un motivo de al menos 5 caracteres.',
      400,
      { cancellationReason: 'Escribe un motivo de al menos 5 caracteres.' },
    )
  }

  if (isDemoAuthEnabled) {
    await waitForDemo()
    const sales = readDemoSales()
    const saleIndex = sales.findIndex((sale) => sale.number === saleId)
    if (saleIndex < 0) throw new VentasServiceError('No encontramos la venta.', 404)
    const sale = sales[saleIndex]
    if (isCancelledSale(sale.status ?? 'Activa')) {
      throw new VentasServiceError('La venta ya fue anulada.', 409)
    }
    if (!sale.localId || !sale.lines?.length) {
      throw new VentasServiceError('No fue posible devolver el stock de esta venta.', 500)
    }

    const products = await listProducts(sale.localId)
    const productIdByName = new Map(
      products.map((product) => [normalizeText(product.name), product.id]),
    )
    const stockLines = sale.lines.map((line) => {
      const productId = line.productId ?? productIdByName.get(normalizeText(line.productName))
      if (!productId) {
        throw new VentasServiceError('No fue posible devolver el stock de esta venta.', 500)
      }
      return { productId, quantity: line.quantity }
    })
    const updatedSales = [...sales]
    updatedSales[saleIndex] = {
      ...sale,
      status: 'Anulada',
      cancellationReason: normalizedReason,
    }
    localStorage.setItem(salesStorageKey, JSON.stringify(updatedSales))
    try {
      returnDemoStockExit(sale.localId, stockLines, {
        type: 'Devolución por venta anulada',
        origin: `Venta #${saleId} anulada · ${normalizedReason}`,
      })
    } catch (error) {
      localStorage.setItem(salesStorageKey, JSON.stringify(sales))
      if (error instanceof ProductosServiceError) {
        throw new VentasServiceError(error.message, error.status)
      }
      throw error
    }
    return
  }

  try {
    await http.patch(
      `/ventas/${encodeURIComponent(saleId)}/anular`,
      { motivo: normalizedReason },
      { mycellSkipGlobalErrorToast: true },
    )
  } catch (error) {
    throw getCancellationApiError(error)
  }
}

function validateRequest(request: SaleRequest) {
  const fields: Partial<Record<SaleField, string>> = {}
  if (!request.localId) fields.localId = 'Selecciona el local de la venta.'
  if (!request.paymentMethodId) fields.paymentMethodId = 'Selecciona la forma de pago.'
  if (!request.lines.length) fields.lines = 'Agrega al menos un producto.'
  if (request.lines.some((line) => (
    !line.productId || !Number.isInteger(line.quantity) || line.quantity < 1
  ))) {
    fields.lines = 'Revisa los productos y cantidades de la venta.'
  }
  if (Object.keys(fields).length) {
    throw new VentasServiceError('Revisa los datos de la venta.', 400, fields)
  }
}

export async function registerSale(
  request: SaleRequest,
  metadata?: SaleDisplayMetadata,
): Promise<SaleResult> {
  validateRequest(request)

  if (isDemoAuthEnabled) {
    await waitForDemo()
    const products = await listProducts(request.localId)
    const priceById = new Map(
      products.flatMap((product) => product.salePrice === null
        ? []
        : [[product.id, product.salePrice] as const]),
    )
    const total = request.lines.reduce((sum, line) => {
      const price = priceById.get(line.productId)
      if (price === undefined) {
        throw new VentasServiceError('No se pudo completar la venta', 422)
      }
      return sum + price * line.quantity
    }, 0)
    const sales = readDemoSales()
    const lastNumber = sales.reduce((maximum, sale) => {
      const number = Number(sale.number)
      return Number.isSafeInteger(number) ? Math.max(maximum, number) : maximum
    }, 1050)
    const result = { saleNumber: String(lastNumber + 1), total }
    const recordedAt = new Date().toISOString()

    try {
      applyDemoStockExit(request.localId, request.lines, {
        type: 'Venta',
        origin: `Venta #${result.saleNumber}`,
        recordedAt,
      })
    } catch (error) {
      if (error instanceof ProductosServiceError && error.status === 422) {
        throw new VentasServiceError('No se pudo completar la venta', 422)
      }
      throw error
    }

    const productsById = new Map(products.map((product) => [product.id, product]))
    const displayLinesById = new Map(
      (metadata?.lines ?? []).flatMap((line) => line.productId
        ? [[line.productId, line] as const]
        : []),
    )
    const lines: SaleRecordLine[] = request.lines.flatMap((line) => {
      const product = productsById.get(line.productId)
      if (!product) return []
      const displayLine = displayLinesById.get(line.productId)
      const warrantyDays = product.warrantyDays ?? displayLine?.warrantyDays
      return [{
        productId: line.productId,
        productName: displayLine?.productName ?? product.name,
        quantity: line.quantity,
        ...(priceById.get(line.productId) !== undefined
          ? { unitPrice: priceById.get(line.productId) }
          : {}),
        unitCostAtSale: getProductAverageCost(product, request.localId),
        ...(warrantyDays !== undefined
          ? {
            warrantyDays,
            warrantyExpiresAt: addDays(dateOnly(recordedAt), warrantyDays),
          }
          : {}),
      }]
    })
    localStorage.setItem(salesStorageKey, JSON.stringify([
      ...sales,
      {
        number: result.saleNumber,
        total: result.total,
        localId: request.localId,
        ...(metadata?.localName ? { localName: metadata.localName } : {}),
        paymentMethodName: metadata?.paymentMethodName
          ?? demoPaymentMethods.find((method) => method.id === request.paymentMethodId)?.name
          ?? '—',
        sellerName: metadata?.sellerName ?? null,
        createdAt: recordedAt,
        lines,
      },
    ]))
    return result
  }

  try {
    const { data } = await http.post<ApiSaleResponse>(
      '/ventas',
      {
        id_local: request.localId,
        id_medio_pago: request.paymentMethodId,
        ...(request.sellerId ? { id_vendedor: request.sellerId } : {}),
        lineas: request.lines.map((line) => ({
          id_producto: line.productId,
          cantidad: line.quantity,
        })),
      },
      { mycellSkipGlobalErrorToast: true },
    )
    if (
      !data
      || (typeof data.numero_venta !== 'string' && typeof data.numero_venta !== 'number')
      || typeof data.total !== 'number'
      || !Number.isFinite(data.total)
      || data.total < 0
    ) {
      throw new VentasServiceError('La respuesta de la venta no tiene un formato válido.', 500)
    }
    return { saleNumber: String(data.numero_venta), total: data.total }
  } catch (error) {
    if (error instanceof VentasServiceError) throw error
    throw getApiError(error, 'No fue posible registrar la venta. Intenta de nuevo.')
  }
}
