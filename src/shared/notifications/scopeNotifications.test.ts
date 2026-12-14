import { describe, expect, it } from 'vitest'
import { scopeNotifications } from './scopeNotifications'
import type { NotificationRecord } from './types'

const notifications: NotificationRecord[] = [
  {
    id: 'centro',
    type: 'stock',
    message: 'Stock bajo en Local Centro',
    createdAt: '2026-12-12T09:00:00-05:00',
    read: false,
    store: 'Local Centro',
  },
  {
    id: 'cash-centro',
    type: 'caja',
    message: 'Diferencia en Local Centro',
    createdAt: '2026-12-12T09:00:00-05:00',
    read: false,
    store: 'Local Centro',
    storeId: 'local-1',
  },
  {
    id: 'unicentro',
    type: 'caja',
    message: 'Diferencia en Local Unicentro',
    createdAt: '2026-12-12T09:00:00-05:00',
    read: false,
    store: 'Local Unicentro',
  },
  {
    id: 'conflicting-location',
    type: 'stock',
    message: 'Notificación con metadatos de local inconsistentes',
    createdAt: '2026-12-12T09:00:00-05:00',
    read: false,
    store: 'Local Centro',
    storeId: 'local-2',
  },
]

describe('notification visibility', () => {
  it('limits managers to cash alerts for their assigned local while owners can see every alert', () => {
    expect(scopeNotifications(notifications, {
      id: 'manager-1',
      documentNumber: '100',
      name: 'Laura Gómez',
      role: 'ENCARGADO',
      enabledModules: [],
      assignedStore: 'Local Centro',
      assignedStoreId: 'local-1',
    })).toEqual([notifications[1]])

    expect(scopeNotifications(notifications, {
      id: 'owner-1',
      documentNumber: '200',
      name: 'Marcela Ospina',
      role: 'DUEÑO_PRINCIPAL',
      enabledModules: [],
    })).toEqual(notifications)
  })

  it('does not expose scoped notifications to a manager without a local assignment', () => {
    expect(scopeNotifications(notifications, {
      id: 'manager-2',
      documentNumber: '101',
      name: 'Andrés Rojas',
      role: 'ENCARGADO',
      enabledModules: [],
    })).toEqual([])
  })
})
