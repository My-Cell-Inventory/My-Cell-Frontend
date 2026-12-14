import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from '../hooks/useAuth'
import { NotificationContext } from './notification-context'
import {
  listNotifications,
  markNotificationAsRead,
  markNotificationsAsRead,
} from './notificationsService'
import { scopeNotifications } from './scopeNotifications'
import type { NotificationRecord } from './types'

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState<NotificationRecord[]>([])
  const [isLoading, setIsLoading] = useState(Boolean(user))
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    if (!user) {
      setNotifications([])
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setError('')
    try {
      const loaded = await listNotifications()
      setNotifications(scopeNotifications(loaded, user))
    } catch (requestError) {
      setError(requestError instanceof Error
        ? requestError.message
        : 'No fue posible cargar las notificaciones.')
    } finally {
      setIsLoading(false)
    }
  }, [user])

  useEffect(() => {
    const initialRequest = window.setTimeout(() => void reload(), 0)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void reload()
    }, 60_000)
    return () => {
      window.clearTimeout(initialRequest)
      window.clearInterval(timer)
    }
  }, [reload])

  const markAsRead = useCallback(async (id: string) => {
    const notification = notifications.find((item) => item.id === id)
    if (!notification || notification.read) return
    await markNotificationAsRead(id)
    setNotifications((current) => current.map((item) => (
      item.id === id ? { ...item, read: true } : item
    )))
  }, [notifications])

  const markAllAsRead = useCallback(async () => {
    const unread = notifications.filter((notification) => !notification.read)
    await markNotificationsAsRead(unread.map(({ id }) => id))
    const readIds = new Set(unread.map(({ id }) => id))
    setNotifications((current) => current.map((item) => (
      readIds.has(item.id) ? { ...item, read: true } : item
    )))
  }, [notifications])

  const value = useMemo(() => ({
    notifications,
    unreadCount: notifications.reduce((count, item) => count + Number(!item.read), 0),
    isLoading,
    error,
    reload,
    markAsRead,
    markAllAsRead,
  }), [error, isLoading, markAllAsRead, markAsRead, notifications, reload])

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
}
