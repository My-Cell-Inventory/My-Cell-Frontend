import type { AuthUser } from '../types/auth'
import type { NotificationRecord } from './types'

export function scopeNotifications(
  notifications: NotificationRecord[],
  user: AuthUser,
) {
  if (user.role !== 'ENCARGADO') return notifications
  if (!user.assignedStore && !user.assignedStoreId) return []
  return notifications.filter((notification) => {
    const type = notification.type.normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase()
    if (!type.includes('caja')) return false
    if (notification.storeId === undefined && notification.store === undefined) return false
    if (user.assignedStoreId && notification.storeId && user.assignedStoreId !== notification.storeId) {
      return false
    }
    if (user.assignedStore && notification.store && user.assignedStore !== notification.store) {
      return false
    }
    return Boolean(
      (user.assignedStoreId && notification.storeId === user.assignedStoreId)
      || (user.assignedStore && notification.store === user.assignedStore),
    )
  })
}
