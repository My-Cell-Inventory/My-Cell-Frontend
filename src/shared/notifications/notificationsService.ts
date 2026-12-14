import axios from 'axios'
import { http } from '../services/http'
import { isDemoAuthEnabled } from '../../features/identity/demo/isDemoAuthEnabled'
import type { NotificationRecord } from './types'

const storageKey = 'mycell_demo_notifications'

const demoNotifications: NotificationRecord[] = [
  {
    id: 'notification-cash-1',
    type: 'caja',
    message: 'Cierre de caja con diferencia de −$15.000 en Local Unicentro',
    createdAt: '2026-12-11T20:05:00-05:00',
    read: false,
    store: 'Local Unicentro',
    sentByEmail: false,
  },
  {
    id: 'notification-stock-1',
    type: 'stock',
    message: 'Stock bajo: Cargador rápido 20W USB-C (Local Unicentro)',
    createdAt: '2026-12-12T09:00:00-05:00',
    read: false,
    store: 'Local Unicentro',
    sentByEmail: false,
  },
  {
    id: 'notification-damaged-1',
    type: 'danado',
    message: 'Dañado registrado: Vidrio templado iPhone 13 — responsable Kevin Arango',
    createdAt: '2026-12-10T16:22:00-05:00',
    read: false,
    store: 'Local Centro',
    sentByEmail: false,
  },
  {
    id: 'notification-after-sales-1',
    type: 'cambio',
    message: 'Cambio aprobado en venta #1043 (Local Centro)',
    createdAt: '2026-12-11T17:10:00-05:00',
    read: true,
    store: 'Local Centro',
    sentByEmail: false,
  },
  {
    id: 'notification-stocktake-1',
    type: 'inventario',
    message: 'En 12 días toca el inventario físico de Local Centro',
    createdAt: '2026-12-12T07:00:00-05:00',
    read: false,
    store: 'Local Centro',
    sentByEmail: false,
  },
]

export class NotificationsServiceError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'NotificationsServiceError'
    this.status = status
  }
}

function isNotification(value: unknown): value is NotificationRecord {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<NotificationRecord>
  return typeof item.id === 'string'
    && typeof item.type === 'string'
    && typeof item.message === 'string'
    && typeof item.createdAt === 'string'
    && typeof item.read === 'boolean'
}

function readDemoNotifications() {
  const stored = localStorage.getItem(storageKey)
  if (!stored) return demoNotifications
  try {
    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isNotification)) return parsed
  } catch {
    localStorage.removeItem(storageKey)
  }
  return demoNotifications
}

function writeDemoNotifications(notifications: NotificationRecord[]) {
  localStorage.setItem(storageKey, JSON.stringify(notifications))
}

function mapNotification(value: unknown): NotificationRecord {
  if (!value || typeof value !== 'object') {
    throw new NotificationsServiceError('La respuesta de notificaciones tiene un formato inválido.', 500)
  }
  const item = value as {
    id?: unknown
    tipo?: unknown
    mensaje?: unknown
    creada_en?: unknown
    leida?: unknown
    local?: unknown
    id_local?: unknown
    enviado_por_correo?: unknown
  }
  if (
    (typeof item.id !== 'string' && typeof item.id !== 'number')
    || typeof item.tipo !== 'string'
    || typeof item.mensaje !== 'string'
    || typeof item.creada_en !== 'string'
    || typeof item.leida !== 'boolean'
  ) {
    throw new NotificationsServiceError('La respuesta de notificaciones tiene un formato inválido.', 500)
  }
  return {
    id: String(item.id),
    type: item.tipo,
    message: item.mensaje,
    createdAt: item.creada_en,
    read: item.leida,
    store: typeof item.local === 'string' ? item.local : undefined,
    storeId: item.id_local === undefined || item.id_local === null
      ? undefined
      : String(item.id_local),
    sentByEmail: typeof item.enviado_por_correo === 'boolean'
      ? item.enviado_por_correo
      : undefined,
  }
}

function getApiError(error: unknown, fallback: string) {
  if (!axios.isAxiosError(error)) {
    return new NotificationsServiceError(fallback, 500)
  }
  const data = error.response?.data as { message?: unknown; detail?: unknown } | undefined
  const message = typeof data?.message === 'string'
    ? data.message
    : typeof data?.detail === 'string'
      ? data.detail
      : fallback
  return new NotificationsServiceError(message, error.response?.status ?? 500)
}

export async function listNotifications(): Promise<NotificationRecord[]> {
  if (isDemoAuthEnabled) return readDemoNotifications()

  try {
    const { data } = await http.get<unknown>('/notificaciones')
    const notifications = Array.isArray(data)
      ? data
      : data && typeof data === 'object' && Array.isArray((data as { notificaciones?: unknown }).notificaciones)
        ? (data as { notificaciones: unknown[] }).notificaciones
        : undefined
    if (!notifications) {
      throw new NotificationsServiceError('La respuesta de notificaciones tiene un formato inválido.', 500)
    }
    return notifications.map(mapNotification)
  } catch (error) {
    if (error instanceof NotificationsServiceError) throw error
    throw getApiError(error, 'No fue posible cargar las notificaciones.')
  }
}

export function createDemoAfterSalesNotification(input: {
  type: 'Cambio' | 'Garantía'
  saleNumber: string
  localId: string
  localName: string
}): NotificationRecord {
  if (!isDemoAuthEnabled) {
    throw new NotificationsServiceError(
      'Las notificaciones de postventa requieren configurar la API.',
      501,
    )
  }
  return createDemoSystemNotification({
    type: input.type === 'Cambio' ? 'cambio' : 'garantia',
    message: `${input.type === 'Cambio' ? 'Cambio registrado' : 'Garantía registrada'} en venta #${input.saleNumber} (${input.localName})`,
    store: input.localName,
    storeId: input.localId,
  })
}

export function createDemoDamagedNotification(input: {
  productName: string
  sellerName: string
  localId: string
  localName: string
}): NotificationRecord {
  if (!isDemoAuthEnabled) {
    throw new NotificationsServiceError(
      'Las notificaciones de productos dañados requieren configurar la API.',
      501,
    )
  }
  return createDemoSystemNotification({
    type: 'danado',
    message: `Dañado registrado: ${input.productName} · responsable ${input.sellerName} (${input.localName})`,
    store: input.localName,
    storeId: input.localId,
  })
}

export function createDemoSystemNotification(input: {
  type: string
  message: string
  store?: string
  storeId?: string
}): NotificationRecord {
  if (!isDemoAuthEnabled) {
    throw new NotificationsServiceError(
      'Las notificaciones de sistema requieren configurar la API.',
      501,
    )
  }
  const notification: NotificationRecord = {
    id: `notification-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...input,
    createdAt: new Date().toISOString(),
    read: false,
    sentByEmail: false,
  }
  const notifications = readDemoNotifications()
  if (input.type === 'stock') {
    const existingUnread = notifications.find((item) => (
      item.type === input.type
      && item.storeId === input.storeId
      && item.message === input.message
      && !item.read
    ))
    if (existingUnread) return existingUnread
  }
  writeDemoNotifications([notification, ...notifications])
  return notification
}

export async function markNotificationAsRead(id: string): Promise<void> {
  if (isDemoAuthEnabled) {
    const notifications = readDemoNotifications()
    writeDemoNotifications(notifications.map((notification) => (
      notification.id === id ? { ...notification, read: true } : notification
    )))
    return
  }

  try {
    await http.patch(`/notificaciones/${encodeURIComponent(id)}/leer`)
  } catch (error) {
    throw getApiError(error, 'No fue posible marcar la notificación como leída.')
  }
}

export async function markNotificationsAsRead(ids: string[]): Promise<void> {
  if (isDemoAuthEnabled) {
    const readIds = new Set(ids)
    writeDemoNotifications(readDemoNotifications().map((notification) => (
      readIds.has(notification.id) ? { ...notification, read: true } : notification
    )))
    return
  }

  await Promise.all(ids.map(markNotificationAsRead))
}
