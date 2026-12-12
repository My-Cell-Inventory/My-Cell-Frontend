import axios from 'axios'
import { http } from '../../../shared/services/http'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import {
  applyDemoStockExit,
  listProducts,
  ProductosServiceError,
} from '../../productos/api/productosService'
import type {
  PaymentMethodRecord,
  SaleField,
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
}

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

function readDemoSales(): DemoSaleRecord[] {
  try {
    const raw = localStorage.getItem(salesStorageKey)
    if (!raw) return []
    const value: unknown = JSON.parse(raw)
    if (
      !Array.isArray(value)
      || !value.every((sale) => (
        sale
        && typeof sale === 'object'
        && typeof sale.number === 'string'
        && typeof sale.total === 'number'
      ))
    ) return []
    return value as DemoSaleRecord[]
  } catch {
    return []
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

export async function registerSale(request: SaleRequest): Promise<SaleResult> {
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

    try {
      applyDemoStockExit(request.localId, request.lines)
    } catch (error) {
      if (error instanceof ProductosServiceError && error.status === 422) {
        throw new VentasServiceError('No se pudo completar la venta', 422)
      }
      throw error
    }

    const sales = readDemoSales()
    const result = { saleNumber: String(1051 + sales.length), total }
    localStorage.setItem(salesStorageKey, JSON.stringify([
      ...sales,
      { number: result.saleNumber, total: result.total },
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
