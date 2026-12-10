import type { ManagedUser } from '../types'
import type { LocalRecord } from '../../locales/types'

export function assignDemoManagerToLocal(
  locals: LocalRecord[],
  users: ManagedUser[],
  localId: string,
  managerId: string | null,
  storeName: string,
  managerName: string | null,
): { locals: LocalRecord[]; users: ManagedUser[] } {
  const targetLocal = locals.find((local) => local.id === localId)
  if (!targetLocal) throw new Error('No se encontró el local seleccionado.')

  let previousLocalId: string | undefined
  if (managerId) {
    const manager = users.find((user) => user.id === managerId && user.role === 'ENCARGADO')
    if (!manager || manager.status !== 'active') {
      throw new Error('El Encargado seleccionado no está activo.')
    }

    const previousLocal = locals.find((local) => (
      local.id !== localId && local.managerId === managerId
    ))
    previousLocalId = previousLocal?.id
  }

  const displacedManagerId = targetLocal.managerId
  const nextLocals = locals.map((local) => {
    if (local.id === localId) {
      return { ...local, name: storeName, managerId, managerName }
    }
    if (local.id === previousLocalId) {
      return { ...local, managerId: null, managerName: null }
    }
    return local
  })
  const nextUsers = users.map((user) => {
    if (user.id === displacedManagerId && user.id !== managerId && user.role === 'ENCARGADO') {
      return { ...user, status: 'inactive' as const, assignedStore: storeName }
    }
    if (user.id === managerId && user.role === 'ENCARGADO') {
      return { ...user, status: 'active' as const, assignedStore: storeName }
    }
    return user
  })

  return { locals: nextLocals, users: nextUsers }
}

export function removeDemoManagerFromLocals(
  locals: LocalRecord[],
  managerId: string,
): LocalRecord[] {
  return locals.map((local) => local.managerId === managerId
    ? { ...local, managerId: null, managerName: null }
    : local)
}

