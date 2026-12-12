import axios from 'axios'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { listDailySales } from '../../ventas/api/ventasService'
import { http } from '../../../shared/services/http'
import type {
  CashDashboard,
  CashMovement,
  WithdrawalField,
  WithdrawalMetadata,
  WithdrawalRequest,
} from '../types'

const demoWithdrawalsKey = 'mycell_demo_withdrawals'

type ApiRecord = Record<string, unknown>

interface DemoWithdrawal extends CashMovement {
  localId: string
}

export class CajaServiceError extends Error {
  readonly status: number
  readonly fieldErrors: Partial<Record<WithdrawalField, string>>

  constructor(
    message: string,
    status: number,
    fieldErrors: Partial<Record<WithdrawalField, string>> = {},
  ) {
    super(message)
    this.name = 'CajaServiceError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

function isRecord(value: unknown): value is ApiRecord {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function firstValue(record: ApiRecord, ...keys: string[]): unknown {
  return keys.map((key) => record[key]).find((value) => value !== undefined && value !== null)
}

function text(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (isRecord(value)) {
    const name = firstValue(value, 'nombre', 'name')
    return typeof name === 'string' && name.trim() ? name.trim() : undefined
  }
  return undefined
}

function numeric(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const amount = Number(value)
    return Number.isFinite(amount) ? amount : undefined
  }
  return undefined
}

function todayInBogota() {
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

function getDirection(value: unknown, concept = ''): CashMovement['direction'] {
  const type = (text(value) ?? concept).normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
  return type.includes('egreso') || type.includes('retiro') || type.includes('salida')
    ? 'expense'
    : 'income'
}

function mapApiMovement(value: unknown, index: number): CashMovement {
  if (!isRecord(value)) {
    throw new CajaServiceError('Un movimiento de caja tiene un formato no válido.', 500)
  }
  const amount = numeric(firstValue(value, 'monto', 'amount', 'total'))
  if (amount === undefined) {
    throw new CajaServiceError('Un movimiento de caja tiene un monto no válido.', 500)
  }
  const concept = text(firstValue(value, 'concepto', 'descripcion', 'description'))
    ?? `Movimiento ${index + 1}`
  const direction = getDirection(firstValue(value, 'tipo', 'direction'), concept)
  const method = text(firstValue(value, 'medio_pago', 'forma_pago', 'pago', 'paymentMethod'))
    ?? (direction === 'expense' ? 'Efectivo' : '—')
  const recordedAt = text(firstValue(
    value,
    'fecha_hora',
    'registrado_en',
    'created_at',
    'recordedAt',
  )) ?? text(firstValue(value, 'fecha')) ?? ''
  const hour = text(firstValue(value, 'hora'))
  const timestamp = recordedAt && hour && !recordedAt.includes('T')
    ? `${recordedAt}T${hour}-05:00`
    : recordedAt
  const id = text(firstValue(value, 'id_movimiento', 'id_retiro', 'id'))
    ?? `${direction}-${timestamp}-${index}`

  return {
    id,
    recordedAt: timestamp,
    ...(hour ? { time: hour } : {}),
    direction,
    concept,
    paymentMethodName: method,
    amount: Math.abs(amount),
  }
}

function isCashMethod(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
    .includes('efectivo')
}

function isTransferMethod(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
    .includes('transferencia')
}

export function summarizeCashDashboard(movements: CashMovement[]): CashDashboard {
  const cashSales = movements
    .filter((movement) => movement.direction === 'income' && isCashMethod(movement.paymentMethodName))
    .reduce((sum, movement) => sum + movement.amount, 0)
  const transfers = movements
    .filter((movement) => movement.direction === 'income' && isTransferMethod(movement.paymentMethodName))
    .reduce((sum, movement) => sum + movement.amount, 0)
  const expenses = movements
    .filter((movement) => movement.direction === 'expense')
    .reduce((sum, movement) => sum + movement.amount, 0)
  const cashExpenses = movements
    .filter((movement) => movement.direction === 'expense' && isCashMethod(movement.paymentMethodName))
    .reduce((sum, movement) => sum + movement.amount, 0)

  return {
    cashSales,
    transfers,
    expenses,
    expectedCash: cashSales - cashExpenses,
    movements: [...movements].sort((left, right) => (
      right.recordedAt.localeCompare(left.recordedAt)
    )),
  }
}

function readDemoWithdrawals(): DemoWithdrawal[] {
  try {
    const raw = localStorage.getItem(demoWithdrawalsKey)
    if (!raw) return []
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) {
      throw new CajaServiceError('Los retiros guardados tienen un formato no válido.', 500)
    }
    return value.map((entry, index): DemoWithdrawal => {
      if (!isRecord(entry)) {
        throw new CajaServiceError(`El retiro guardado ${index + 1} tiene un formato no válido.`, 500)
      }
      const localId = text(entry.localId)
      const id = text(entry.id)
      const recordedAt = text(entry.recordedAt)
      const time = text(entry.time)
      const concept = text(entry.concept)
      const paymentMethodName = text(entry.paymentMethodName)
      const amount = numeric(entry.amount)
      if (!localId || !id || !recordedAt || !concept || !paymentMethodName || amount === undefined) {
        throw new CajaServiceError(`El retiro guardado ${index + 1} está incompleto.`, 500)
      }
      return {
        id,
        localId,
        recordedAt,
        ...(time ? { time } : {}),
        direction: 'expense',
        concept,
        paymentMethodName,
        amount,
      }
    })
  } catch (error) {
    if (error instanceof CajaServiceError) throw error
    throw new CajaServiceError('No fue posible leer los retiros guardados.', 500)
  }
}

function mapDemoSales(
  sales: Awaited<ReturnType<typeof listDailySales>>['sales'],
): CashMovement[] {
  return sales.map((sale) => ({
    id: `sale-${sale.id}`,
    recordedAt: sale.soldAt,
    direction: 'income',
    concept: `Venta #${sale.saleNumber}`,
    paymentMethodName: sale.paymentMethodName,
    amount: sale.total,
  }))
}

export async function listCashDashboard(
  localId: string,
  localName = '',
): Promise<CashDashboard> {
  if (!localId) throw new CajaServiceError('Selecciona el local de la caja.', 400)
  if (isDemoAuthEnabled) {
    const { sales } = await listDailySales(localId, localName)
    const today = todayInBogota()
    const withdrawals = readDemoWithdrawals()
      .filter((movement) => (
        movement.localId === localId && dateOnly(movement.recordedAt) === today
      ))
    return summarizeCashDashboard([...mapDemoSales(sales), ...withdrawals])
  }

  try {
    const { data } = await http.get<unknown>('/caja/movimientos', {
      params: { local: localId, fecha: todayInBogota() },
      mycellSkipGlobalErrorToast: true,
    })
    const movements = Array.isArray(data)
      ? data
      : isRecord(data) && Array.isArray(data.movimientos)
        ? data.movimientos
        : undefined
    if (!movements) {
      throw new CajaServiceError('La respuesta de movimientos de caja no tiene un formato válido.', 500)
    }
    const today = todayInBogota()
    return summarizeCashDashboard(movements
      .map(mapApiMovement)
      .filter((movement) => {
        const movementDate = dateOnly(movement.recordedAt)
        return !movementDate || movementDate === today
      }))
  } catch (error) {
    if (error instanceof CajaServiceError) throw error
    throw getApiError(error, 'No fue posible cargar los movimientos de caja.')
  }
}

function mapApiField(field: string): WithdrawalField | undefined {
  const normalized = field.toLocaleLowerCase()
  if (['id_local', 'local', 'local_id'].includes(normalized)) return 'localId'
  if (['monto', 'amount'].includes(normalized)) return 'amount'
  if (['id_medio_pago', 'medio_pago', 'payment_method_id'].includes(normalized)) {
    return 'paymentMethodId'
  }
  if (['descripcion', 'observacion', 'description'].includes(normalized)) return 'description'
  return undefined
}

function getFieldErrors(data: unknown): Partial<Record<WithdrawalField, string>> {
  if (!isRecord(data)) return {}
  const errors = firstValue(data, 'errors', 'detail')
  const fields: Partial<Record<WithdrawalField, string>> = {}
  if (Array.isArray(errors)) {
    errors.forEach((value) => {
      if (!isRecord(value)) return
      const location = firstValue(value, 'loc', 'field')
      const field = Array.isArray(location) ? text(location.at(-1)) : text(location)
      const message = text(firstValue(value, 'msg', 'message'))
      const mappedField = field ? mapApiField(field) : undefined
      if (mappedField && message) fields[mappedField] = message
    })
  } else if (isRecord(errors)) {
    Object.entries(errors).forEach(([name, value]) => {
      const field = mapApiField(name)
      const message = Array.isArray(value) ? text(value[0]) : text(value)
      if (field && message) fields[field] = message
    })
  }
  return fields
}

function getApiError(error: unknown, fallback: string) {
  if (!axios.isAxiosError(error)) return new CajaServiceError(fallback, 500)
  const status = error.response?.status ?? 0
  const response = isRecord(error.response?.data) ? error.response?.data : {}
  const message = text(firstValue(response, 'message', 'detail'))
  return new CajaServiceError(
    status === 400 && message ? message : fallback,
    status || 500,
    status === 400 ? getFieldErrors(response) : {},
  )
}

function validateWithdrawal(request: WithdrawalRequest) {
  const fields: Partial<Record<WithdrawalField, string>> = {}
  if (!request.localId) fields.localId = 'Selecciona el local de la caja.'
  if (!Number.isFinite(request.amount) || request.amount <= 0) {
    fields.amount = 'Ingresa un monto mayor a $0.'
  }
  if (!request.paymentMethodId) fields.paymentMethodId = 'Selecciona el medio de pago.'
  if (Object.keys(fields).length) {
    throw new CajaServiceError('Revisa los datos del retiro.', 400, fields)
  }
}

export function validateCashWithdrawalAvailability(
  amount: number,
  paymentMethodName: string,
  availableCash: number,
) {
  const isCashPayment = paymentMethodName.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .includes('efectivo')
  if (isCashPayment && amount > availableCash) {
    throw new CajaServiceError(
      'El retiro supera el efectivo esperado en caja.',
      400,
      { amount: 'El monto supera el efectivo disponible en caja.' },
    )
  }
}

export async function registerWithdrawal(
  request: WithdrawalRequest,
  metadata: WithdrawalMetadata,
): Promise<CashMovement> {
  validateWithdrawal(request)
  const recordedAt = new Date().toISOString()
  const movement: CashMovement = {
    id: `withdrawal-${Date.now()}`,
    recordedAt,
    time: new Intl.DateTimeFormat('es-CO', {
      timeZone: 'America/Bogota',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(recordedAt)),
    direction: 'expense',
    concept: metadata.concept,
    paymentMethodName: metadata.paymentMethodName,
    amount: request.amount,
  }

  if (isDemoAuthEnabled) {
    try {
      const withdrawals = readDemoWithdrawals()
      localStorage.setItem(demoWithdrawalsKey, JSON.stringify([
        ...withdrawals,
        { ...movement, localId: request.localId },
      ]))
    } catch (error) {
      if (error instanceof CajaServiceError) throw error
      throw new CajaServiceError('No fue posible guardar el retiro. Intenta de nuevo.', 500)
    }
    return movement
  }

  try {
    await http.post(
      '/caja/retiros',
      {
        id_local: request.localId,
        monto: request.amount,
        id_medio_pago: request.paymentMethodId,
        descripcion: request.description.trim(),
      },
      { mycellSkipGlobalErrorToast: true },
    )
    return movement
  } catch (error) {
    if (error instanceof CajaServiceError) throw error
    throw getApiError(error, 'No fue posible registrar el retiro. Intenta de nuevo.')
  }
}

