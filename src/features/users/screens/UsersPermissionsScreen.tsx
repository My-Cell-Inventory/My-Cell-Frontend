import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useToast } from '../../../shared/ui/toast/useToast'
import {
  canAssignModules,
  canChangeManagedUserStatus,
  canCreateUserRole,
  canEditManagedUser,
  canManageUsers,
} from '../access/userAccess'
import {
  listManagedUsers,
  recordDemoAuditEntry,
  setManagedUserActive,
  UsersServiceError,
} from '../api/usersService'
import { EditUserDialog } from '../components/EditUserDialog'
import { ModulePermissionsDialog } from '../components/ModulePermissionsDialog'
import { UserFormDialog } from '../components/UserFormDialog'
import { UserStatusConfirmDialog } from '../components/UserStatusConfirmDialog'
import { useCreateUser } from '../hooks/useCreateUser'
import { useLocalOptions } from '../hooks/useLocalOptions'
import type { ManagedUser, UserFormValues } from '../types'
import { permissionModules } from '../types'

type UserTab = 'owners' | 'managers'
type DialogMode = 'create' | 'edit' | 'modules'

function getRoleName(role: ManagedUser['role']) {
  if (role === 'DUEÑO_PRINCIPAL') return 'Dueño Principal'
  if (role === 'DUEÑO_SECUNDARIO') return 'Dueño secundario'
  return 'Encargado'
}

function getInitials(user: ManagedUser) {
  return `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase()
}

function getEnabledModuleCodes(user: ManagedUser) {
  if (user.role === 'DUEÑO_PRINCIPAL') return null
  return permissionModules
    .filter((module) => module.moduleKeys.every((key) => user.enabledModules.includes(key)))
    .map((module) => module.code)
}

export function UsersPermissionsScreen() {
  const { user: actor } = useAuth()
  const { showToast } = useToast()
  const { createUser, isSubmitting: isCreating, errors: createErrors, clearErrors } = useCreateUser()
  const {
    locals,
    isLoading: isLoadingLocals,
    error: localOptionsError,
    reload: reloadLocals,
  } = useLocalOptions()
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [activeTab, setActiveTab] = useState<UserTab>('owners')
  const [dialogMode, setDialogMode] = useState<DialogMode | null>(null)
  const [selectedUser, setSelectedUser] = useState<ManagedUser | undefined>()
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [pendingUserId, setPendingUserId] = useState<string | null>(null)
  const [userToDeactivate, setUserToDeactivate] = useState<ManagedUser | null>(null)

  const refreshUsers = useCallback(async () => {
    setIsLoading(true)
    setLoadError('')
    try {
      setUsers(await listManagedUsers())
    } catch {
      setLoadError('No fue posible cargar los usuarios. Intenta de nuevo.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    listManagedUsers()
      .then((loadedUsers) => {
        if (active) setUsers(loadedUsers)
      })
      .catch(() => {
        if (active) setLoadError('No fue posible cargar los usuarios. Intenta de nuevo.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const ownerUsers = useMemo(
    () => users.filter((managedUser) => managedUser.role !== 'ENCARGADO'),
    [users],
  )
  const managerUsers = useMemo(
    () => users.filter((managedUser) => managedUser.role === 'ENCARGADO'),
    [users],
  )
  const visibleUsers = activeTab === 'owners' ? ownerUsers : managerUsers
  const isAllowed = Boolean(actor && canManageUsers(actor))

  if (!actor) return null

  const openDialog = (mode: DialogMode, managedUser?: ManagedUser) => {
    clearErrors()
    setSelectedUser(managedUser)
    setDialogMode(mode)
  }

  const closeDialog = () => {
    if (isCreating) return
    setDialogMode(null)
    setSelectedUser(undefined)
  }

  const saveUser = async (values: UserFormValues) => {
    const created = await createUser(values)
    if (!created) return
    setUsers((current) => [...current, created])
    await recordDemoAuditEntry({
      userName: actor.name,
      userRole: actor.role,
      store: values.role === 'ENCARGADO' ? values.assignedStore : 'Todos los locales',
      action: 'Usuarios',
      detail: `Registró a ${created.firstName} ${created.lastName} como ${getRoleName(created.role)}`,
    })
    showToast(
      created.role === 'ENCARGADO' ? 'Encargado registrado' : 'Dueño registrado',
      'success',
    )
    setDialogMode(null)
    setSelectedUser(undefined)
    void refreshUsers()
  }

  const handleUpdatedUser = async (updated: ManagedUser) => {
    setUsers((current) => current.map((item) => item.id === updated.id ? updated : item))
    await recordDemoAuditEntry({
      userName: actor.name,
      userRole: actor.role,
      store: updated.assignedStore ?? 'Todos los locales',
      action: 'Usuarios',
      detail: `Editó los datos de ${updated.firstName} ${updated.lastName}`,
    })
    showToast('Usuario actualizado', 'success')
    setDialogMode(null)
    setSelectedUser(undefined)
    void refreshUsers()
  }

  const handleUpdatedModules = async (updated: ManagedUser) => {
    setUsers((current) => current.map((item) => item.id === updated.id ? updated : item))
    await recordDemoAuditEntry({
      userName: actor.name,
      userRole: actor.role,
      store: updated.assignedStore ?? 'Todos los locales',
      action: 'Usuarios',
      detail: `Actualizó los módulos de ${updated.firstName} ${updated.lastName}`,
    })
    showToast('Permisos actualizados', 'success')
    setDialogMode(null)
    setSelectedUser(undefined)
    void refreshUsers()
  }

  const toggleUserStatus = async (managedUser: ManagedUser): Promise<boolean> => {
    const shouldActivate = managedUser.status === 'inactive'
    setPendingUserId(managedUser.id)
    try {
      const updated = await setManagedUserActive(managedUser, shouldActivate)
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item))
      await recordDemoAuditEntry({
        userName: actor.name,
        userRole: actor.role,
        store: managedUser.assignedStore ?? 'Todos los locales',
        action: 'Usuarios',
        detail: `${shouldActivate ? 'Reactivó' : 'Desactivó'} a ${managedUser.firstName} ${managedUser.lastName}`,
      })
      showToast(
        shouldActivate ? 'Usuario reactivado' : 'Usuario desactivado',
        'success',
      )
      return true
    } catch (error) {
      if (error instanceof UsersServiceError && error.status === 403) {
        showToast(managedUser.role === 'DUEÑO_PRINCIPAL'
          ? 'El Dueño Principal no se puede desactivar'
          : 'No tienes permiso para cambiar el estado del usuario.', 'error')
      } else {
        showToast('No fue posible actualizar el estado del usuario. Intenta de nuevo.', 'error')
      }
      return false
    } finally {
      setPendingUserId(null)
    }
  }

  const confirmUserDeactivation = async () => {
    if (!userToDeactivate) return
    if (await toggleUserStatus(userToDeactivate)) setUserToDeactivate(null)
  }

  if (!isAllowed) {
    return (
      <section className="users-page">
        <h1>Usuarios y permisos</h1>
        <p className="users-page-description">No tienes permiso para gestionar usuarios.</p>
      </section>
    )
  }

  return (
    <section className="users-page" aria-labelledby="users-page-title">
      <div className="users-page-heading">
        <div>
          <h1 id="users-page-title">Usuarios y permisos</h1>
          <p className="users-page-description">
            Dueños y encargados con acceso al sistema. Los usuarios no se eliminan: se desactivan.
          </p>
        </div>
        {canCreateUserRole(actor, 'ENCARGADO') && (
          <button
            className="button-primary users-register-button"
            type="button"
            onClick={() => openDialog('create')}
          >
            <span aria-hidden="true">♟</span> Registrar usuario
          </button>
        )}
      </div>

      <div className="users-tabs" role="tablist" aria-label="Tipo de usuario">
        <button
          className={activeTab === 'owners' ? 'is-active' : ''}
          type="button"
          role="tab"
          aria-selected={activeTab === 'owners'}
          onClick={() => setActiveTab('owners')}
        >
          Dueños <span>{ownerUsers.length}</span>
        </button>
        <button
          className={activeTab === 'managers' ? 'is-active' : ''}
          type="button"
          role="tab"
          aria-selected={activeTab === 'managers'}
          onClick={() => setActiveTab('managers')}
        >
          Encargados <span>{managerUsers.length}</span>
        </button>
      </div>

      {loadError && (
        <div className="users-load-error" role="alert">
          <p>{loadError}</p>
          <button className="button-secondary" type="button" onClick={() => void refreshUsers()}>
            Reintentar
          </button>
        </div>
      )}

      <div className="users-table-card">
        {isLoading
          ? <div className="users-loading" role="status">Cargando usuarios…</div>
          : (
            <div className="users-table-scroll">
              <table className="users-table">
                <thead>
                  <tr>
                    <th scope="col">Nombre</th>
                    <th scope="col">Documento</th>
                    {activeTab === 'owners'
                      ? <th scope="col">Tipo</th>
                      : <th scope="col">Local asignado</th>}
                    {activeTab === 'owners' && <th scope="col">Módulos habilitados</th>}
                    <th scope="col">Estado</th>
                    <th scope="col"><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.map((managedUser) => {
                    const moduleCodes = getEnabledModuleCodes(managedUser)
                    const isPrincipal = managedUser.role === 'DUEÑO_PRINCIPAL'
                    const canEdit = canEditManagedUser(actor, managedUser)
                    const canChangeStatus = canChangeManagedUserStatus(actor, managedUser)
                    const canAssign = canAssignModules(actor, managedUser)
                    const isPending = pendingUserId === managedUser.id

                    return (
                      <tr key={managedUser.id}>
                        <td>
                          <div className="users-person-cell">
                            <span className={`users-avatar ${managedUser.role === 'ENCARGADO' ? 'is-manager' : ''}`}>
                              {getInitials(managedUser)}
                            </span>
                            <span className="users-person-copy">
                              <strong>{managedUser.firstName} {managedUser.lastName}</strong>
                              <small>{managedUser.email}</small>
                            </span>
                          </div>
                        </td>
                        <td className="users-document">{managedUser.documentNumber}</td>
                        {activeTab === 'owners'
                          ? (
                            <td>
                              <span className={`users-role-badge role-${managedUser.role.toLowerCase().replaceAll('_', '-')}`}>
                                {getRoleName(managedUser.role)}
                              </span>
                            </td>
                          )
                          : <td>{managedUser.assignedStore ?? 'Sin local'}</td>}
                        {activeTab === 'owners' && (
                          <td>
                            {isPrincipal
                              ? <span className="users-module-all">Todos los módulos</span>
                              : moduleCodes && moduleCodes.length > 0
                                ? (
                                  <div className="users-module-badges">
                                    {moduleCodes.map((code) => <span key={code}>{code}</span>)}
                                  </div>
                                )
                                : <span className="users-module-all">Sin módulos</span>}
                          </td>
                        )}
                        <td>
                          <span className={`users-status ${managedUser.status === 'active' ? 'is-active' : 'is-inactive'}`}>
                            <span aria-hidden="true">{managedUser.status === 'active' ? '●' : '–'}</span>
                            {managedUser.status === 'active' ? 'Activo' : 'Inactivo'}
                          </span>
                        </td>
                        <td>
                          <div className="users-row-actions">
                            {canEdit && (
                              <button
                                className="button-secondary"
                                type="button"
                                onClick={() => openDialog('edit', managedUser)}
                                disabled={isPending}
                              >
                                ✎ <span>Editar</span>
                              </button>
                            )}
                            {canAssign && (
                              <button
                                className="button-secondary"
                                type="button"
                                onClick={() => openDialog('modules', managedUser)}
                                disabled={isPending}
                              >
                                ⚿ <span>Módulos</span>
                              </button>
                            )}
                            {!canChangeStatus && isPrincipal && (
                              <button
                                className="button-secondary users-status-disabled"
                                type="button"
                                disabled
                                title="El Dueño Principal no se puede desactivar"
                              >
                                ⊘ <span>No se puede desactivar</span>
                              </button>
                            )}
                            {canChangeStatus && (
                              <button
                                className="button-secondary"
                                type="button"
                                onClick={() => managedUser.status === 'active'
                                  ? setUserToDeactivate(managedUser)
                                  : void toggleUserStatus(managedUser)}
                                disabled={isPending}
                              >
                                {managedUser.status === 'active' ? '⊘' : '♙'}
                                <span>
                                  {isPending
                                    ? <><span className="spinner" aria-hidden="true" /> Guardando…</>
                                    : managedUser.status === 'active' ? 'Desactivar' : 'Reactivar'}
                                </span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {!visibleUsers.length && !isLoading && (
                    <tr>
                      <td className="users-empty-row" colSpan={activeTab === 'owners' ? 6 : 5}>
                        No hay usuarios para mostrar.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
      </div>

      <p className="users-access-note">
        <span aria-hidden="true">ⓘ</span>
        {actor.role === 'DUEÑO_PRINCIPAL'
          ? 'El Dueño Principal puede editar su información y gestionar los demás usuarios; sus módulos y estado no se modifican desde aquí.'
          : 'Con permiso de usuarios puedes editar encargados y Dueños secundarios; el perfil del Principal solo lo puede editar él. Puedes asignar módulos únicamente a otros Dueños secundarios.'}
        {' '}Los vendedores se registran en Locales y vendedores.
      </p>

      {dialogMode && selectedUser && dialogMode === 'modules' && (
        <ModulePermissionsDialog
          actor={actor}
          userId={selectedUser.id}
          onCancel={closeDialog}
          onSaved={(updated) => void handleUpdatedModules(updated)}
        />
      )}

      {dialogMode && (
        dialogMode === 'create'
          ? (
            <UserFormDialog
              actor={actor}
              isSubmitting={isCreating}
              managedUsers={users}
              locals={locals}
              isLoadingLocals={isLoadingLocals}
              localOptionsError={localOptionsError}
              serverErrors={createErrors}
              onRetryLocals={() => void reloadLocals()}
              onCancel={closeDialog}
              onSubmit={(values) => void saveUser(values)}
            />
          )
          : dialogMode === 'edit' && selectedUser && (
            <EditUserDialog
              actor={actor}
              userId={selectedUser.id}
              managedUsers={users}
              locals={locals}
              isLoadingLocals={isLoadingLocals}
              localOptionsError={localOptionsError}
              onRetryLocals={() => void reloadLocals()}
              onCancel={closeDialog}
              onSaved={(updated) => void handleUpdatedUser(updated)}
            />
          )
      )}
      {userToDeactivate && (
        <UserStatusConfirmDialog
          user={userToDeactivate}
          isSubmitting={pendingUserId === userToDeactivate.id}
          onCancel={() => setUserToDeactivate(null)}
          onConfirm={() => void confirmUserDeactivation()}
        />
      )}
    </section>
  )
}
