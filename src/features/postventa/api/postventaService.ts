import axios from 'axios'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { adjustDemoStock, listProducts } from '../../productos/api/productosService'
import type { ProductRecord } from '../../productos/types'
import { http } from '../../../shared/services/http'
import type {
  AfterSalesOperationRequest,
  AfterSalesRecord,
} from '../types'
import { AfterSalesServiceError } from '../types'

const afterSalesStorageKey = 'mycell_demo_after_sales'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function isAfterSalesRecord(value: unknown): value is AfterSalesRecord {
  if (!isRecord(value)) return false
  return typeof value.id === 'string'
    && (value.type === 'Cambio' || value.type === 'Garantía')
    && typeof value.saleNumber === 'string'
    && typeof value.lineIndex === 'number'
    && typeof value.localId === 'string'
    && typeof value.localName === 'string'
    && typeof value.recordedAt === 'string'
    && typeof value.returnedProductName === 'string'
    && typeof value.deliveredProductName === 'string'
    && (value.returnedCondition === undefined
      || value.returnedCondition === 'good'
      || value.returnedCondition === 'defective')
    && (value.defectDescription === undefined || typeof value.defectDescription === 'string')
    && typeof value.detail === 'string'
    && typeof value.priceDifference === 'number'
    && typeof value.registeredBy === 'string'
}

function getDemoInitialRecords(): AfterSalesRecord[] {
  const today = currentBogotaDate()
  return [
    {
      id: 'after-sales-demo-1012',
      type: 'Garantía',
      saleNumber: '1012',
      lineIndex: 0,
      localId: 'demo-local-centro',
      localName: 'Local Centro',
      recordedAt: `${addDays(today, -5)}T16:00:00-05:00`,
      returnedProductName: 'Audífonos Bluetooth TWS Pro',
      deliveredProductName: 'Audífonos Bluetooth TWS Pro',
      detail: 'Defecto: no carga el estuche',
      priceDifference: 0,
      registeredBy: 'Laura Gómez',
    },
    {
      id: 'after-sales-demo-exchange-unicentro',
      type: 'Cambio',
      saleNumber: 'DEMO-POSTVENTA-02',
      lineIndex: 0,
      localId: 'demo-local-unicentro',
      localName: 'Local Unicentro',
      recordedAt: `${addDays(today, -2)}T11:00:00-05:00`,
      returnedProductName: 'Funda Samsung A54 transparente',
      deliveredProductName: 'Funda iPhone 14 negra',
      detail: 'Cambio de producto por referencia diferente',
      priceDifference: 2100,
      registeredBy: 'Mateo Díaz',
    },
  ]
}

function readAfterSalesRecords(): AfterSalesRecord[] {
  try {
    const raw = localStorage.getItem(afterSalesStorageKey)
    if (!raw) return isDemoAuthEnabled ? getDemoInitialRecords() : []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed) || !parsed.every(isAfterSalesRecord)) {
      throw new AfterSalesServiceError('El historial de cambios y garantías no tiene un formato válido.', 500)
    }
    return parsed
  } catch (error) {
    if (error instanceof AfterSalesServiceError) throw error
    throw new AfterSalesServiceError('No fue posible leer el historial de cambios y garantías.', 500)
  }
}

function toBogotaDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => (
    parts.find((entry) => entry.type === type)?.value ?? ''
  )
  return `${part('year')}-${part('month')}-${part('day')}`
}

function currentBogotaDate() {
  return toBogotaDate(new Date().toISOString())
}

function addDays(value: string, days: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

function isWarrantyActive(
  line: AfterSalesOperationRequest['sale']['lines'][number],
  soldAt: string,
) {
  if (line.warrantyDays !== undefined && line.warrantyDays <= 0) return false
  if (line.warrantyCurrent !== undefined) return line.warrantyCurrent
  const expiration = line.warrantyExpiresAt
    ?? (line.warrantyDays !== undefined
      ? addDays(toBogotaDate(soldAt), line.warrantyDays)
      : '')
  return Boolean(expiration && expiration >= currentBogotaDate())
}

function findProduct(products: ProductRecord[], productId: string) {
  return products.find((product) => product.id === productId)
}

function getAfterSalesApiError(error: unknown, type: AfterSalesOperationRequest['type']) {
  const operationName = type === 'Cambio' ? 'el cambio' : 'la garantía'
  if (!axios.isAxiosError(error)) {
    return new AfterSalesServiceError(
      `No fue posible registrar ${operationName}. Intenta de nuevo.`,
      500,
    )
  }
  const status = error.response?.status ?? 500
  const data = isRecord(error.response?.data) ? error.response.data : {}
  const fieldErrors: AfterSalesServiceError['fieldErrors'] = {}
  const errors = Array.isArray(data.errors) ? data.errors : []
  for (const entry of errors) {
    if (!isRecord(entry)) continue
    const location = Array.isArray(entry.loc) ? entry.loc : []
    const key = location[location.length - 1]
    if (typeof entry.msg !== 'string') continue
    if (key === 'id_producto_entregado') fieldErrors.newProductId = entry.msg
    if (key === 'estado_devuelto') fieldErrors.returnedCondition = entry.msg
    if (key === 'descripcion_defecto') fieldErrors.defectDescription = entry.msg
  }
  const message = status === 409
    ? 'Esta unidad ya fue reclamada.'
    : status >= 500
      ? `No fue posible registrar ${operationName}. Intenta de nuevo.`
      : Object.values(fieldErrors)[0]
        ?? (typeof data.detail === 'string'
          ? data.detail
          : `Revisa los datos de ${operationName}.`)
  return new AfterSalesServiceError(message, status, fieldErrors)
}

async function registerAfterSalesWithApi(request: AfterSalesOperationRequest) {
  const line = validateRequest(request)
  const isExchange = request.type === 'Cambio'
  const replacementId = request.type === 'Cambio' || request.deliverReplacement
    ? request.newProductId
    : undefined
  if (!line.productId || (isExchange && !replacementId)) {
    throw new AfterSalesServiceError(
      `No fue posible identificar los productos para registrar la ${request.type.toLowerCase()}.`,
      400,
      {
        ...(!replacementId && isExchange ? { newProductId: 'Selecciona el producto nuevo.' } : {}),
      },
    )
  }
  const payload = request.type === 'Cambio'
    ? {
      tipo: 'cambio',
      numero_venta: request.sale.saleNumber,
      id_producto_devuelto: line.productId,
      id_producto_entregado: replacementId,
      estado_devuelto: request.returnedCondition === 'defective' ? 'defectuoso' : 'buen_estado',
      ...(request.returnedCondition === 'defective'
        ? { descripcion_defecto: request.defectDescription?.trim() }
        : {}),
    }
    : {
      tipo: 'garantia',
      numero_venta: request.sale.saleNumber,
      id_producto_devuelto: line.productId,
      descripcion_defecto: request.defectDescription?.trim(),
      ...(replacementId ? { id_producto_entregado: replacementId } : {}),
    }
  try {
    const { data } = await http.post<unknown>(
      '/postventas',
      payload,
      { mycellSkipGlobalErrorToast: true },
    )
    let priceDifference = 0
    if (
      isExchange
      && (!isRecord(data) || typeof data.diferencia !== 'number' || !Number.isFinite(data.diferencia))
    ) {
      throw new AfterSalesServiceError(
        'La respuesta del cambio no incluye una diferencia válida.',
        500,
      )
    }
    if (isExchange && isRecord(data) && typeof data.diferencia === 'number') {
      priceDifference = data.diferencia
    }
    return {
      id: `after-sales-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: request.type,
      saleNumber: request.sale.saleNumber,
      lineIndex: request.lineIndex,
      localId: request.sale.localId,
      localName: request.sale.localName,
      recordedAt: new Date().toISOString(),
      returnedProductName: line.productName,
      deliveredProductName: replacementId ? request.newProductName ?? '' : '',
      ...(request.returnedCondition ? { returnedCondition: request.returnedCondition } : {}),
      ...(request.defectDescription?.trim()
        ? { defectDescription: request.defectDescription.trim() }
        : {}),
      detail: request.type === 'Cambio'
        ? request.returnedCondition === 'defective'
          ? `Con defecto de fábrica · se registra como garantía: ${request.defectDescription?.trim() ?? ''}`
          : 'Buen estado · vuelve al stock'
        : `Defecto: ${request.defectDescription?.trim() ?? ''}`,
      priceDifference,
      registeredBy: request.actorName,
    } satisfies AfterSalesRecord
  } catch (error) {
    if (error instanceof AfterSalesServiceError) throw error
    throw getAfterSalesApiError(error, request.type)
  }
}

export async function listAfterSalesRecords(
  localIds: string[],
  from = '',
  to = '',
) {
  if (!isDemoAuthEnabled) {
    const records = await Promise.all(localIds.map(async (localId) => {
      try {
        const { data } = await http.get<unknown>('/postventas', {
          params: { local: localId, ...(from ? { desde: from } : {}), ...(to ? { hasta: to } : {}) },
          mycellSkipGlobalErrorToast: true,
        })
        const values = Array.isArray(data)
          ? data
          : isRecord(data) && Array.isArray(data.postventas)
            ? data.postventas
            : isRecord(data) && Array.isArray(data.cambios_garantias)
              ? data.cambios_garantias
              : undefined
        if (!values) {
          throw new AfterSalesServiceError(
            'La respuesta del historial de cambios y garantías no tiene un formato válido.',
            500,
          )
        }
        return values.map((value, index): AfterSalesRecord => {
          if (!isRecord(value)) {
            throw new AfterSalesServiceError(
              'La respuesta del historial de cambios y garantías no tiene un formato válido.',
              500,
            )
          }
          const type = String(value.tipo ?? value.type ?? '').normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLocaleLowerCase()
          if (type !== 'cambio' && type !== 'garantia') {
            throw new AfterSalesServiceError(
              'La respuesta del historial de cambios y garantías contiene un tipo no válido.',
              500,
            )
          }
          const saleNumber = value.numero_venta ?? value.saleNumber ?? value.venta
          const returnedName = value.nombre_producto_devuelto
            ?? value.producto_devuelto
            ?? value.devuelto
            ?? ''
          const deliveredName = value.nombre_producto_entregado
            ?? value.producto_entregado
            ?? value.entregado
            ?? ''
          const detail = value.descripcion
            ?? value.detalle
            ?? (type === 'cambio' ? 'Cambio registrado' : 'Garantía registrada')
          const rawReturnedCondition = value.estado_devuelto ?? value.returnedCondition
          const returnedCondition = rawReturnedCondition === 'defectuoso'
            || rawReturnedCondition === 'defective'
            ? 'defective'
            : rawReturnedCondition === 'buen_estado' || rawReturnedCondition === 'good'
              ? 'good'
              : undefined
          const rawDefectDescription = value.descripcion_defecto ?? value.defectDescription
          const defectDescription = typeof rawDefectDescription === 'string'
            ? rawDefectDescription
            : undefined
          const difference = value.diferencia ?? value.diferencia_precio ?? 0
          const recordedAt = value.registrado_en
            ?? value.fecha
            ?? value.createdAt
            ?? new Date().toISOString()
          const localName = value.nombre_local
            ?? value.local
            ?? localId
          if (
            (typeof saleNumber !== 'string' && typeof saleNumber !== 'number')
            || typeof returnedName !== 'string'
            || typeof deliveredName !== 'string'
            || typeof detail !== 'string'
            || typeof difference !== 'number'
            || typeof recordedAt !== 'string'
            || typeof localName !== 'string'
          ) {
            throw new AfterSalesServiceError(
              'La respuesta del historial de cambios y garantías tiene datos incompletos.',
              500,
            )
          }
          return {
            id: String(value.id_postventa ?? value.id ?? `postventa-${localId}-${index}`),
            type: type === 'cambio' ? 'Cambio' : 'Garantía',
            saleNumber: String(saleNumber),
            lineIndex: Number(value.linea ?? value.lineIndex ?? 0),
            localId,
            localName,
            recordedAt,
            returnedProductName: returnedName,
            deliveredProductName: deliveredName,
            ...(returnedCondition
              ? { returnedCondition }
              : type === 'garantia'
                ? { returnedCondition: 'defective' as const }
                : {}),
            ...(defectDescription ? { defectDescription } : {}),
            detail,
            priceDifference: difference,
            registeredBy: typeof value.registrado_por === 'string'
              ? value.registrado_por
              : typeof value.usuario === 'string'
                ? value.usuario
                : 'Usuario',
          }
        })
      } catch (error) {
        if (error instanceof AfterSalesServiceError) throw error
        if (axios.isAxiosError(error)) {
          throw new AfterSalesServiceError(
            'No fue posible cargar el historial de cambios y garantías.',
            error.response?.status ?? 500,
          )
        }
        throw new AfterSalesServiceError(
          'No fue posible cargar el historial de cambios y garantías.',
          500,
        )
      }
    }))
    return records.flat().sort((left, right) => right.recordedAt.localeCompare(left.recordedAt))
  }
  const allowedLocals = new Set(localIds)
  return readAfterSalesRecords()
    .filter((record) => allowedLocals.has(record.localId))
    .filter((record) => {
      const date = toBogotaDate(record.recordedAt)
      return (!from || date >= from) && (!to || date <= to)
    })
    .sort((left, right) => right.recordedAt.localeCompare(left.recordedAt))
}

export function getDemoClaimedUnits(saleNumber: string, lineIndex: number) {
  if (!isDemoAuthEnabled) return 0
  return readAfterSalesRecords().filter((record) => (
    record.saleNumber === saleNumber && record.lineIndex === lineIndex
  )).length
}

function validateRequest(request: AfterSalesOperationRequest) {
  const line = request.sale.lines[request.lineIndex]
  if (!line || request.lineIndex < 0 || !request.sale.localId) {
    throw new AfterSalesServiceError('No fue posible identificar el producto de la venta.', 400)
  }
  if (line.warrantyDays !== undefined && line.warrantyDays <= 0) {
    throw new AfterSalesServiceError('Este producto no tiene un plazo de garantía vigente.', 400)
  }
  if (!line.warrantyDays && !line.warrantyExpiresAt && line.warrantyCurrent !== true) {
    throw new AfterSalesServiceError('Este producto no tiene un plazo de garantía registrado.', 400)
  }
  if (!isWarrantyActive(line, request.sale.soldAt)) {
    throw new AfterSalesServiceError('El plazo de garantía de este producto ya venció.', 410)
  }
  if (request.type === 'Garantía' && (request.defectDescription?.trim().length ?? 0) < 4) {
    throw new AfterSalesServiceError(
      'Describe el defecto con al menos 4 caracteres.',
      400,
      { defectDescription: 'Describe el defecto con al menos 4 caracteres.' },
    )
  }
  if (request.type === 'Cambio' && !request.newProductId) {
    throw new AfterSalesServiceError(
      'Elige el producto nuevo.',
      400,
      { newProductId: 'Elige el producto nuevo.' },
    )
  }
  if (
    request.type === 'Cambio'
    && request.returnedCondition === 'defective'
    && (request.defectDescription?.trim().length ?? 0) < 4
  ) {
    throw new AfterSalesServiceError(
      'Describe el defecto de fábrica con al menos 4 caracteres.',
      400,
      { defectDescription: 'Describe el defecto de fábrica con al menos 4 caracteres.' },
    )
  }
  if (request.type === 'Garantía' && request.deliverReplacement && !request.newProductId) {
    throw new AfterSalesServiceError(
      'Selecciona el producto de reemplazo.',
      400,
      { newProductId: 'Selecciona el producto de reemplazo.' },
    )
  }
  return line
}

export async function registerAfterSalesOperation(
  request: AfterSalesOperationRequest,
): Promise<AfterSalesRecord> {
  if (!isDemoAuthEnabled) {
    return registerAfterSalesWithApi(request)
  }
  const line = validateRequest(request)
  const previousRecords = readAfterSalesRecords()
  const claimed = previousRecords.filter((record) => (
    record.saleNumber === request.sale.saleNumber && record.lineIndex === request.lineIndex
  )).length + (line.claimedQuantity ?? 0)
  if (claimed >= line.quantity) {
    throw new AfterSalesServiceError('Esta unidad ya fue reclamada.', 409)
  }

  const products = await listProducts(request.sale.localId)
  const originalProduct = line.productId
    ? findProduct(products, line.productId)
    : products.find((product) => product.name === line.productName)
  if (!originalProduct) {
    throw new AfterSalesServiceError('No encontramos el producto original para actualizar el inventario.', 404)
  }
  const replacementId = request.type === 'Garantía' && !request.deliverReplacement
    ? undefined
    : request.newProductId
  const replacement = replacementId ? findProduct(products, replacementId) : undefined
  if (replacementId && (!replacement || replacement.salePrice === null || replacement.status !== 'active')) {
    throw new AfterSalesServiceError('El producto seleccionado no está disponible.', 400)
  }

  const soldUnitPrice = line.unitPrice ?? originalProduct.salePrice
  if (soldUnitPrice === null) {
    throw new AfterSalesServiceError('La venta no tiene un precio unitario para calcular la diferencia.', 500)
  }
  const difference = request.type === 'Cambio' && replacement
    ? (replacement.salePrice ?? 0) - soldUnitPrice
    : 0
  const stockAdjustments: Array<{ productId: string; quantityDelta: number }> = []
  if (replacement) stockAdjustments.push({ productId: replacement.id, quantityDelta: -1 })
  if (request.type === 'Cambio' && request.returnedCondition === 'good') {
    stockAdjustments.push({ productId: originalProduct.id, quantityDelta: 1 })
  }

  const record: AfterSalesRecord = {
    id: `after-sales-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: request.type,
    saleNumber: request.sale.saleNumber,
    lineIndex: request.lineIndex,
    localId: request.sale.localId,
    localName: request.sale.localName,
    recordedAt: new Date().toISOString(),
    returnedProductName: line.productName,
    deliveredProductName: replacement?.name ?? '',
    ...(request.returnedCondition ? { returnedCondition: request.returnedCondition } : {}),
    ...(request.defectDescription?.trim()
      ? { defectDescription: request.defectDescription.trim() }
      : {}),
    detail: request.type === 'Cambio'
      ? request.returnedCondition === 'defective'
        ? `Con defecto de fábrica · se registra como garantía: ${request.defectDescription?.trim() ?? ''}`
        : 'Buen estado · vuelve al stock'
      : `Defecto: ${request.defectDescription?.trim() ?? ''}`,
    priceDifference: difference,
    registeredBy: request.actorName,
  }

  const updatedRecords = [record, ...previousRecords]
  try {
    localStorage.setItem(afterSalesStorageKey, JSON.stringify(updatedRecords))
    adjustDemoStock(request.sale.localId, stockAdjustments, {
      type: record.type,
      origin: `${record.type} · Venta #${record.saleNumber}`,
      recordedAt: record.recordedAt,
    })
  } catch (error) {
    localStorage.setItem(afterSalesStorageKey, JSON.stringify(previousRecords))
    if (error instanceof AfterSalesServiceError) throw error
    throw new AfterSalesServiceError(
      error instanceof Error ? error.message : 'No fue posible registrar el cambio o garantía.',
      500,
    )
  }
  return record
}

export function getAfterSalesCashMovements(localId: string, date: string) {
  if (!isDemoAuthEnabled) return []
  return readAfterSalesRecords()
    .filter((record) => (
      record.localId === localId
      && toBogotaDate(record.recordedAt) === date
      && record.type === 'Cambio'
      && record.priceDifference !== 0
    ))
    .map((record) => ({
      id: record.id,
      recordedAt: record.recordedAt,
      direction: record.priceDifference > 0 ? 'income' as const : 'expense' as const,
      concept: `Diferencia por cambio · venta #${record.saleNumber}`,
      paymentMethodName: 'Efectivo',
      amount: Math.abs(record.priceDifference),
    }))
}

export function getAfterSalesClaimCounts(saleNumber: string) {
  if (!isDemoAuthEnabled) return new Map<number, number>()
  const counts = new Map<number, number>()
  readAfterSalesRecords()
    .filter((record) => record.saleNumber === saleNumber)
    .forEach((record) => {
      counts.set(record.lineIndex, (counts.get(record.lineIndex) ?? 0) + 1)
    })
  return counts
}

export function isAfterSalesDemoEnabled() {
  return isDemoAuthEnabled
}

export { AfterSalesServiceError }
