import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useToast } from '../../../shared/ui/toast/useToast'
import {
  canAssignModules,
  canCreateUserRole,
  canEditManagedUser,
  canManageUsers,
} from '../access/userAccess'
import {
  listManagedUsers,
  recordDemoAuditEntry,
  setManagedUserActive,
  updateManagedUser,
  UsersServiceError,
} from '../api/usersService'
import { UserFormDialog } from '../components/UserFormDialog'
import { useCreateUser } from '../hooks/useCreateUser'
import type { ManagedUser, UserFormErrors, UserFormValues } from '../types'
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

function getServiceErrors(error: unknown): UserFormErrors {
  if (error instanceof UsersServiceError) {
    return {
      ...error.fieldErrors,
      form: error.status === 400 || error.status === 409
        ? error.message
        : 'No fue posible guardar los cambios. Intenta de nuevo.',
    }
  }
  return { form: 'No fue posible guardar los cambios. Intenta de nuevo.' }
}

export function UsersPermissionsScreen() {
  const { user: actor } = useAuth()
  const { showToast } = useToast()
  const { createUser, isSubmitting: isCreating, errors: createErrors, clearErrors } = useCreateUser()
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [activeTab, setActiveTab] = useState<UserTab>('owners')
  const [dialogMode, setDialogMode] = useState<DialogMode | null>(null)
  const [selectedUser, setSelectedUser] = useState<ManagedUser | undefined>()
  const [dialogErrors, setDialogErrors] = useState<UserFormErrors>({})
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [isUpdating, setIsUpdating] = useState(false)
  const [pendingUserId, setPendingUserId] = useState<string | null>(null)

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
    setDialogErrors({})
    setSelectedUser(managedUser)
    setDialogMode(mode)
  }

  const closeDialog = () => {
    if (isCreating || isUpdating) return
    setDialogMode(null)
    setSelectedUser(undefined)
    setDialogErrors({})
  }

  const saveUser = async (values: UserFormValues) => {
    setDialogErrors({})

    if (dialogMode === 'create') {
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
      return
    }

    if (!selectedUser) return
    setIsUpdating(true)
    try {
      const updated = await updateManagedUser(selectedUser, values)
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item))
      await recordDemoAuditEntry({
        userName: actor.name,
        userRole: actor.role,
        store: updated.assignedStore ?? 'Todos los locales',
        action: 'Usuarios',
        detail: dialogMode === 'modules'
          ? `Actualizó los módulos de ${updated.firstName} ${updated.lastName}`
          : `Editó los datos de ${updated.firstName} ${updated.lastName}`,
      })
      showToast(
        dialogMode === 'modules' ? 'Módulos actualizados' : 'Usuario actualizado',
        'success',
      )
      setDialogMode(null)
      setSelectedUser(undefined)
    } catch (error) {
      setDialogErrors(getServiceErrors(error))
    } finally {
      setIsUpdating(false)
    }
  }

  const toggleUserStatus = async (managedUser: ManagedUser) => {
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
    } catch {
      showToast('No fue posible actualizar el estado del usuario.', 'error')
    } finally {
      setPendingUserId(null)
    }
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
                            {!canEdit && isPrincipal && (
                              <span className="users-protected-note">No se puede desactivar</span>
                            )}
                            {canEdit && (
                              <button
                                className="button-secondary"
                                type="button"
                                onClick={() => void toggleUserStatus(managedUser)}
                                disabled={isPending}
                              >
                                {managedUser.status === 'active' ? '⊘' : '♙'}
                                <span>
                                  {isPending
                                    ? 'Guardando…'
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
          ? 'Solo el Dueño Principal asigna módulos a los Dueños secundarios. Los vendedores se registran en Locales y vendedores.'
          : 'El Dueño Principal administra los módulos de los Dueños secundarios. Los vendedores se registran en Locales y vendedores.'}
      </p>

      {dialogMode && (
        <UserFormDialog
          actor={actor}
          user={selectedUser}
          focusPermissionsOnly={dialogMode === 'modules'}
          isSubmitting={isCreating || isUpdating}
          serverErrors={dialogMode === 'create' ? createErrors : dialogErrors}
          onCancel={closeDialog}
          onSubmit={(values) => void saveUser(values)}
        />
      )}
    </section>
  )
}
