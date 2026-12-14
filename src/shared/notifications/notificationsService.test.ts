import { beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
}))

vi.mock('../services/http', () => ({
  http: request,
}))

vi.mock('../../features/identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

import {
  listNotifications,
  markNotificationAsRead,
  markNotificationsAsRead,
} from './notificationsService'

describe('notifications service', () => {
  beforeEach(() => {
    request.get.mockReset()
    request.patch.mockReset()
  })

  it('maps the documented notification response and optional local scope', async () => {
    request.get.mockResolvedValueOnce({
      data: [{
        id: 21,
        tipo: 'stock',
        mensaje: 'Stock bajo en Local Centro',
        creada_en: '2026-12-12T09:00:00-05:00',
        leida: false,
        local: 'Local Centro',
        id_local: 3,
      }],
    })

    await expect(listNotifications()).resolves.toEqual([{
      id: '21',
      type: 'stock',
      message: 'Stock bajo en Local Centro',
      createdAt: '2026-12-12T09:00:00-05:00',
      read: false,
      store: 'Local Centro',
      storeId: '3',
      sentByEmail: undefined,
    }])
    expect(request.get).toHaveBeenCalledWith('/notificaciones')
  })

  it('supports the notifications envelope and rejects malformed response data', async () => {
    request.get.mockResolvedValueOnce({ data: { notificaciones: [] } })
    await expect(listNotifications()).resolves.toEqual([])

    request.get.mockResolvedValueOnce({ data: { items: [] } })
    await expect(listNotifications()).rejects.toMatchObject({
      status: 500,
      message: 'La respuesta de notificaciones tiene un formato inválido.',
    })
  })

  it('surfaces server errors while loading notifications', async () => {
    request.get.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500, data: { message: 'Notificaciones no disponibles' } },
    })

    await expect(listNotifications()).rejects.toMatchObject({
      status: 500,
      message: 'Notificaciones no disponibles',
    })
  })

  it('marks a notification as read using its encoded id', async () => {
    request.patch.mockResolvedValueOnce({ data: { ok: true } })

    await expect(markNotificationAsRead('event/23')).resolves.toBeUndefined()
    expect(request.patch).toHaveBeenCalledWith('/notificaciones/event%2F23/leer')
  })

  it('marks all selected notifications as read through the API', async () => {
    request.patch.mockResolvedValue({ data: { ok: true } })

    await expect(markNotificationsAsRead(['event-1', 'event-2'])).resolves.toBeUndefined()
    expect(request.patch).toHaveBeenNthCalledWith(1, '/notificaciones/event-1/leer')
    expect(request.patch).toHaveBeenNthCalledWith(2, '/notificaciones/event-2/leer')
  })
})
