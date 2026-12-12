export interface NotificationRecord {
  id: string
  type: string
  message: string
  createdAt: string
  read: boolean
  store?: string
  storeId?: string
  sentByEmail?: boolean
}
