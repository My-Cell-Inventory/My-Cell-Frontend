import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createManagedUser,
  getDemoManagedUserByDocument,
  getManagedUserModules,
  listManagedUsers,
  setManagedUserActive,
  updateManagedUser,
  updateManagedUserModules,
} from './usersService'
import { listLocals } from '../../locales/api/localesService'

describe('managed users service', () => {
  beforeEach(() => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, String(value)),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    })
    vi.stubGlobal('window', { setTimeout: globalThis.setTimeout })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('persists demo module changes for later user sessions', async () => {
    const updatedModules = ['sales', 'cash', 'audit']

    await updateManagedUserModules('demo-owner-secondary', updatedModules)

    await expect(getManagedUserModules('demo-owner-secondary')).resolves.toMatchObject({
      user: { role: 'DUEÑO_SECUNDARIO' },
      modules: updatedModules,
    })
    expect(JSON.parse(localStorage.getItem('mycell_demo_account_modules') ?? '{}')[
      'demo-owner-secondary'
    ]).toEqual(updatedModules)
  })

  it('rejects module assignment for non-secondary users', async () => {
    await expect(getManagedUserModules('demo-manager')).rejects.toMatchObject({
      name: 'UsersServiceError',
      status: 403,
    })
  })

  it('rejects a second active manager assigned to the same demo local', async () => {
    await expect(createManagedUser({
      firstName: 'Nuevo',
      lastName: 'Encargado',
      documentNumber: '88888888',
      email: 'nuevo.encargado@example.com',
      role: 'ENCARGADO',
      enabledModules: [],
      assignedStore: 'Local Centro',
      assignedStoreId: 'demo-local-centro',
      acceptedAge: true,
    })).rejects.toMatchObject({
      name: 'UsersServiceError',
      status: 409,
      fieldErrors: {
        assignedStore: 'Este local ya tiene un Encargado activo.',
      },
    })
  })

  it('updates local assignment from user editing and deactivates the prior local manager', async () => {
    const [users, locals] = await Promise.all([listManagedUsers(), listLocals()])
    const manager = users.find((user) => user.id === 'demo-manager')
    if (!manager) throw new Error('Expected seeded manager')

    const updated = await updateManagedUser(
      manager,
      {
        firstName: manager.firstName,
        lastName: manager.lastName,
        documentNumber: manager.documentNumber,
        email: manager.email,
        role: 'ENCARGADO',
        enabledModules: manager.enabledModules,
        assignedStore: 'Local Unicentro',
        assignedStoreId: 'demo-local-unicentro',
        acceptedAge: true,
      },
      locals,
    )
    const [updatedLocals, updatedUsers] = await Promise.all([listLocals(), listManagedUsers()])

    expect(updated.assignedStore).toBe('Local Unicentro')
    expect(updatedLocals.find((local) => local.id === 'demo-local-centro')?.managerId).toBeNull()
    expect(updatedLocals.find((local) => local.id === 'demo-local-unicentro')?.managerId)
      .toBe(manager.id)
    expect(updatedUsers.find((user) => user.id === 'demo-manager-2')).toMatchObject({
      status: 'inactive',
      assignedStore: 'Local Unicentro',
    })
  })

  it('reactivates an inactive manager when assigning them to an occupied local', async () => {
    const [users, locals] = await Promise.all([listManagedUsers(), listLocals()])
    const inactiveManager = users.find((user) => user.id === 'demo-manager-3')
    if (!inactiveManager) throw new Error('Expected seeded inactive manager')

    const updated = await updateManagedUser(
      inactiveManager,
      {
        firstName: inactiveManager.firstName,
        lastName: inactiveManager.lastName,
        documentNumber: inactiveManager.documentNumber,
        email: inactiveManager.email,
        role: 'ENCARGADO',
        enabledModules: inactiveManager.enabledModules,
        assignedStore: 'Local Centro',
        assignedStoreId: 'demo-local-centro',
        acceptedAge: true,
      },
      locals,
    )
    const [updatedLocals, updatedUsers] = await Promise.all([listLocals(), listManagedUsers()])

    expect(updated).toMatchObject({ status: 'active', assignedStore: 'Local Centro' })
    expect(updatedLocals.find((local) => local.id === 'demo-local-centro')).toMatchObject({
      managerId: inactiveManager.id,
      managerName: `${inactiveManager.firstName} ${inactiveManager.lastName}`,
    })
    expect(updatedUsers.find((user) => user.id === 'demo-manager')).toMatchObject({
      status: 'inactive',
      assignedStore: 'Local Centro',
    })
  })

  it('prevents disabling the principal and persists manager status changes', async () => {
    const users = await listManagedUsers()
    const principal = users.find((user) => user.role === 'DUEÑO_PRINCIPAL')
    const manager = users.find((user) => user.id === 'demo-manager')
    if (!principal || !manager) throw new Error('Expected seeded principal and manager')

    await expect(setManagedUserActive(principal, false)).rejects.toMatchObject({
      name: 'UsersServiceError',
      status: 403,
      message: 'El Dueño Principal no se puede desactivar.',
    })

    await expect(setManagedUserActive(manager, false)).resolves.toMatchObject({
      status: 'inactive',
    })
    expect(getDemoManagedUserByDocument(manager.documentNumber)?.status).toBe('inactive')
    await expect(listManagedUsers()).resolves.toContainEqual(
      expect.objectContaining({ id: manager.id, status: 'inactive' }),
    )
  })
})
