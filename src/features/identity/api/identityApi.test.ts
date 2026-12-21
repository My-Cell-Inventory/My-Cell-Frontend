import { beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}))

vi.mock('../../../shared/services/http', () => ({
  http: request,
}))

import { identityApi } from './identityApi'

describe('identity session API', () => {
  beforeEach(() => {
    request.get.mockReset()
    request.post.mockReset()
  })

  it('loads the current profile and updated modules from the API', async () => {
    request.get.mockResolvedValueOnce({
      data: {
        usuario: {
          user_id: 12,
          nombre: 'María Pérez',
          correo: 'maria@example.test',
          rol: 'owner',
          is_principal: false,
        },
        modulos: ['RF-3', 'RF-1'],
        expires_at: '2026-06-01T10:00:00Z',
      },
    })

    await expect(identityApi.currentUser('12345678')).resolves.toEqual({
      usuario: {
        id: '12',
        documentNumber: '12345678',
        name: 'María Pérez',
        role: 'DUEÑO_SECUNDARIO',
        enabledModules: ['catalog', 'identity'],
      },
      expiresAt: '2026-06-01T10:00:00Z',
    })
    expect(request.get).toHaveBeenCalledWith('/auth/me')
  })

  it('includes the assigned store when the profile belongs to a manager', async () => {
    request.get.mockResolvedValueOnce({
      data: {
        usuario: {
          user_id: 35,
          nombre: 'Laura Gómez',
          correo: 'laura@example.test',
          rol: 'manager',
          is_principal: false,
        },
        modulos: ['RF-5'],
      },
    })

    await expect(identityApi.currentUser('1032456789')).resolves.toMatchObject({
      usuario: {
        id: '35',
        role: 'ENCARGADO',
        enabledModules: ['sales', 'cash'],
      },
    })
  })

  it('stores the access token returned by the refresh contract', async () => {
    request.post.mockResolvedValueOnce({
      data: {
        access_token: 'fresh-token',
        expires_at: '2026-06-01T10:00:00Z',
      },
    })

    await expect(identityApi.refreshSession()).resolves.toEqual({
      token: 'fresh-token',
      expiresAt: '2026-06-01T10:00:00Z',
    })
    expect(request.post).toHaveBeenCalledWith('/auth/refresh')
  })

  it('rejects refresh responses without an access token', async () => {
    request.post.mockResolvedValueOnce({ data: {} })

    await expect(identityApi.refreshSession()).rejects.toMatchObject({
      message: 'El servidor no devolvió un token renovado.',
      status: 500,
    })
  })

  it('maps the real backend login response', async () => {
    request.post.mockResolvedValueOnce({
      data: {
        access_token: 'real-token',
        expires_at: '2026-06-01T10:00:00Z',
        usuario: {
          user_id: 1,
          nombre: 'Dueño Principal',
          correo: 'principal@example.test',
          rol: 'owner',
          is_principal: true,
        },
        modulos: ['RF-1', 'RF-2', 'RF-3', 'RF-4', 'RF-5', 'RF-6', 'RF-7', 'RF-8', 'RF-9'],
      },
    })

    await expect(identityApi.login({
      numeroDocumento: '123456789',
      contrasena: 'TestPassword1!',
    })).resolves.toEqual({
      token: 'real-token',
      expiresAt: '2026-06-01T10:00:00Z',
      usuario: {
        id: '1',
        documentNumber: '123456789',
        name: 'Dueño Principal',
        role: 'DUEÑO_PRINCIPAL',
        enabledModules: [
          'identity',
          'stores',
          'catalog',
          'inventory',
          'sales',
          'cash',
          'after-sales',
          'stock-control',
          'reports',
          'audit',
        ],
      },
    })
  })
})
