import { beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}))

vi.mock('../../../shared/services/http', () => ({
  http: request,
}))

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

import { createManagedUser, listManagedUsers } from './usersService'

describe('managed users API local assignment', () => {
  beforeEach(() => {
    request.get.mockReset()
    request.post.mockReset()
  })

  it('maps the assigned local id returned by the API', async () => {
    request.get.mockResolvedValueOnce({
      data: {
        usuarios: [{
          id_usuario: 14,
          nombres: 'Carolina',
          apellidos: 'Pérez',
          numero_documento: '12345678',
          email: 'carolina@example.com',
          password: 'Carolina1',
          rol: 'encargado',
          id_local: 82,
          local_asignado: 'Local Norte',
          estado: 'activo',
        }],
      },
    })

    await expect(listManagedUsers()).resolves.toMatchObject([{
      id: '14',
      assignedStore: 'Local Norte',
      assignedStoreId: '82',
    }])
    expect(request.get).toHaveBeenCalledWith('/usuarios')
  })

  it('sends the selected dynamic local id when creating a manager', async () => {
    request.post.mockResolvedValueOnce({ data: { id_usuario: 15 } })

    await createManagedUser({
      firstName: 'Carolina',
      lastName: 'Pérez',
      documentNumber: '12345678',
      email: 'carolina@example.com',
      role: 'ENCARGADO',
      enabledModules: [],
      assignedStore: 'Local Norte',
      assignedStoreId: '82',
      acceptedAge: true,
    })

    expect(request.post).toHaveBeenCalledWith('/usuarios', expect.objectContaining({
      rol: 'encargado',
      id_local: '82',
    }))
  })
})
