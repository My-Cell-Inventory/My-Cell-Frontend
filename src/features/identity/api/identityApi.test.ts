import { beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}))

vi.mock('../../../shared/services/http', () => ({
  http: request,
}))

vi.mock('../demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

import { IdentityApiError, identityApi } from './identityApi'

describe('identity session API', () => {
  beforeEach(() => {
    request.get.mockReset()
    request.post.mockReset()
  })

  it('loads the current profile and updated modules from the API', async () => {
    request.get.mockResolvedValueOnce({
      data: {
        usuario: {
          id_usuario: 12,
          numero_documento: '12345678',
          nombres: 'María',
          apellidos: 'Pérez',
          rol: 'dueno_secundario',
          tipo_dueno: 'secundario',
          modulos: ['products', 'users'],
        },
        expira_en: '2026-06-01T10:00:00Z',
      },
    })

    await expect(identityApi.currentUser('12345678')).resolves.toEqual({
      usuario: {
        id: '12',
        documentNumber: '12345678',
        name: 'María Pérez',
        role: 'DUEÑO_SECUNDARIO',
        enabledModules: ['products', 'users'],
      },
      expiresAt: '2026-06-01T10:00:00Z',
    })
    expect(request.get).toHaveBeenCalledWith('/auth/me')
  })

  it('includes the assigned store when the profile belongs to a manager', async () => {
    request.get.mockResolvedValueOnce({
      data: {
        usuario: {
          id_usuario: 35,
          numero_documento: '1032456789',
          nombres: 'Laura',
          apellidos: 'Gómez',
          rol: 'encargado',
          modulos: ['sales'],
          id_local: 3,
          local_asignado: 'Local Centro',
        },
      },
    })

    await expect(identityApi.currentUser('1032456789')).resolves.toMatchObject({
      usuario: {
        id: '35',
        role: 'ENCARGADO',
        assignedStore: 'Local Centro',
        assignedStoreId: '3',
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

  it('rejects unknown API roles instead of elevating them to the principal owner', async () => {
    request.post.mockResolvedValueOnce({
      data: {
        token: 'access-token',
        usuario: {
          id_usuario: 18,
          nombres: 'Alex',
          apellidos: 'Usuario',
          rol: 'administrador',
          modulos: [],
        },
      },
    })

    await expect(identityApi.login({
      numeroDocumento: '12345678',
      contrasena: 'password',
    })).rejects.toMatchObject<Partial<IdentityApiError>>({ status: 502 })
  })

  it('rejects manager profiles without an assigned local', async () => {
    request.get.mockResolvedValueOnce({
      data: {
        usuario: {
          id_usuario: 19,
          nombres: 'Alex',
          apellidos: 'Usuario',
          rol: 'encargado',
          modulos: ['sales'],
        },
      },
    })

    await expect(identityApi.currentUser('12345678'))
      .rejects.toMatchObject<Partial<IdentityApiError>>({ status: 502 })
  })
})
