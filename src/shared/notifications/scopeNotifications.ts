import type { AuthUser } from '../types/auth'
import type { NotificationRecord } from './types'

export function scopeNotifications(
  notifications: NotificationRecord[],
  user: AuthUser,
) {
  if (user.role !== 'ENCARGADO') return notifications
  if (!user.assignedStore && !user.assignedStoreId) return []
  return notifications.filter((notification) => {
    if (notification.storeId === undefined && notification.store === undefined) return true
    if (user.assignedStoreId && notification.storeId && user.assignedStoreId !== notification.storeId) {
      return false
    }
    if (user.assignedStore && notification.store && user.assignedStore !== notification.store) {
      return false
    }
    return true
  })
}
