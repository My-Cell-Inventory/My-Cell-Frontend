import type { ManagedUser } from '../types'
import type { LocalRecord } from '../../locales/types'

export function assignDemoManagerToLocal(
  locals: LocalRecord[],
  users: ManagedUser[],
  localId: string,
  managerId: string | null,
  storeName: string,
  managerName: string | null,
  reactivateManager = false,
): { locals: LocalRecord[]; users: ManagedUser[] } {
  const targetLocal = locals.find((local) => local.id === localId)
  if (!targetLocal) throw new Error('No se encontró el local seleccionado.')

  let previousLocalId: string | undefined
  let displacedManagerId = targetLocal.managerId
  if (!displacedManagerId) {
    displacedManagerId = users.find((user) => (
      user.role === 'ENCARGADO'
      && user.status === 'active'
      && user.assignedStore?.toLocaleLowerCase() === storeName.toLocaleLowerCase()
      && user.id !== managerId
    ))?.id ?? null
  }

  if (managerId) {
    const manager = users.find((user) => user.id === managerId && user.role === 'ENCARGADO')
    if (!manager || (manager.status !== 'active' && !reactivateManager)) {
      throw new Error('El Encargado seleccionado no está activo.')
    }

    const previousLocal = manager.status === 'active'
      ? locals.find((local) => (
        local.id !== localId
        && (local.managerId === managerId || local.name === manager.assignedStore)
      ))
      : undefined
    previousLocalId = previousLocal?.id

  }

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
    if (
      user.role === 'ENCARGADO'
      && user.id !== managerId
      && user.id === displacedManagerId
    ) {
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

export function reconcileDemoLocalManagers(
  locals: LocalRecord[],
  users: ManagedUser[],
): LocalRecord[] {
  return locals.map((local) => {
    const assignedManager = users.find((user) => (
      user.role === 'ENCARGADO'
      && user.status === 'active'
      && user.assignedStore?.toLocaleLowerCase() === local.name.toLocaleLowerCase()
    ))
    if (assignedManager) {
      return {
        ...local,
        managerId: assignedManager.id,
        managerName: `${assignedManager.firstName} ${assignedManager.lastName}`,
      }
    }

    const currentManager = users.find((user) => user.id === local.managerId)
    if (currentManager?.role === 'ENCARGADO' && currentManager.status === 'inactive') {
      return { ...local, managerId: null, managerName: null }
    }
    return local
  })
}

