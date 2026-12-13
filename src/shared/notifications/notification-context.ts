import { createContext } from 'react'
import type { NotificationRecord } from './types'

export interface NotificationContextValue {
  notifications: NotificationRecord[]
  unreadCount: number
  isLoading: boolean
  error: string
  reload: () => Promise<void>
  markAsRead: (id: string) => Promise<void>
  markAllAsRead: () => Promise<void>
}

export const NotificationContext = createContext<NotificationContextValue | null>(null)
