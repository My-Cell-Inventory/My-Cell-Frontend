import { useUserModules } from '../hooks/useUserModules'
import { canAssignModules, canManageUsers } from '../access/userAccess'
import { permissionModules } from '../types'
import type { ManagedUser } from '../types'
import type { AuthUser } from '../../../shared/types/auth'

interface ModulePermissionsDialogProps {
  actor: AuthUser
  userId: string
  onCancel: () => void
  onSaved: (updatedUser: ManagedUser) => void
}

export function ModulePermissionsDialog({
  actor,
  userId,
  onCancel,
  onSaved,
}: ModulePermissionsDialogProps) {
  const canManage = canManageUsers(actor) && actor.id !== userId
  const {
    targetUser,
    modules,
    setModules,
    isLoading,
    isSaving,
    error,
    hasChanges,
    reload,
    saveModules,
  } = useUserModules(userId, canManage)
  const isForbidden = !canManage
    || error?.status === 403
    || Boolean(targetUser && !canAssignModules(actor, targetUser))

  const save = async () => {
    if (!targetUser) return
    const saved = await saveModules()
    if (saved) onSaved({ ...targetUser, enabledModules: modules })
  }

  return (
    <div
      className="users-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSaving) onCancel()
      }}
    >
      <section
        className="users-dialog module-permissions-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="module-permissions-title"
        aria-describedby="module-permissions-description"
        aria-busy={isLoading || isSaving}
      >
        <header className="users-dialog-header">
          <div>
            <p className="eyebrow">MY CELL · ADMINISTRACIÓN</p>
            <h2 id="module-permissions-title">Permisos por módulo</h2>
          </div>
          <button
            className="users-dialog-close"
            type="button"
            aria-label="Cerrar permisos"
            onClick={onCancel}
            disabled={isSaving}
          >
            ×
          </button>
        </header>

        <div className="users-dialog-form module-permissions-dialog-body">
          <p id="module-permissions-description" className="users-dialog-intro">
            Administra los módulos de otro Dueño secundario.
          </p>

          {isForbidden && (
            <div className="module-permissions-message" role="alert">
              <strong>No tienes permiso</strong>
              <p>
                Solo el Dueño Principal o un Dueño secundario con permiso de usuarios puede
                asignar módulos a otro Dueño secundario. No puedes cambiar los módulos del
                Dueño Principal ni los tuyos.
              </p>
              <button className="button-secondary" type="button" onClick={onCancel}>
                Cerrar
              </button>
            </div>
          )}

          {!isForbidden && isLoading && (
            <div className="users-loading" role="status">Cargando permisos…</div>
          )}

          {!isForbidden && !isLoading && error?.operation === 'load' && (
            <div className="module-permissions-message is-error" role="alert">
              <p>{error.message}</p>
              {error.status !== 400 && error.status !== 403 && error.status !== 404 ? (
                <button
                  className="button-secondary"
                  type="button"
                  onClick={() => void reload()}
                  disabled={isSaving}
                >
                  Reintentar
                </button>
              ) : (
                <button className="button-secondary" type="button" onClick={onCancel}>
                  Cerrar
                </button>
              )}
            </div>
          )}

          {!isForbidden
            && !isLoading
            && (!error || error.operation === 'save')
            && targetUser && (
              targetUser.role !== 'DUEÑO_SECUNDARIO'
                ? (
                  <div className="module-permissions-message" role="alert">
                    Los permisos por módulo solo se asignan a Dueños secundarios.
                  </div>
                )
                : (
                  <>
                    <div className="module-permissions-user">
                      <span className="users-avatar">
                        {`${targetUser.firstName.charAt(0)}${targetUser.lastName.charAt(0)}`.toUpperCase()}
                      </span>
                      <div>
                        <strong>{targetUser.firstName} {targetUser.lastName}</strong>
                        <span>{targetUser.email}</span>
                      </div>
                      <span className="module-permissions-count">
                        {permissionModules.filter((module) => (
                          module.moduleKeys.every((key) => modules.includes(key))
                        )).length} de {permissionModules.length} módulos
                      </span>
                    </div>

                    {error?.operation === 'save' && (
                      <div className="module-permissions-inline-error" role="alert">
                        <p>{error.message}</p>
                        {error.status !== 400 && error.status !== 403 && (
                          <button
                            className="button-secondary"
                            type="button"
                            onClick={() => void save()}
                            disabled={isSaving}
                          >
                            Reintentar
                          </button>
                        )}
                      </div>
                    )}

                    <div className="module-permissions-list" aria-label="Módulos disponibles">
                      {permissionModules.map((module) => {
                        const checked = module.moduleKeys.every((key) => modules.includes(key))
                        return (
                          <label className="module-permission-option" key={module.code}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) => {
                                const isChecked = event.currentTarget.checked
                                setModules((current) => {
                                  const next = new Set(current)
                                  module.moduleKeys.forEach((key) => {
                                    if (isChecked) next.add(key)
                                    else next.delete(key)
                                  })
                                  return Array.from(next)
                                })
                              }}
                              disabled={isSaving}
                            />
                            <span className="module-permission-copy">
                              <strong>{module.code} · {module.label}</strong>
                              <small>{module.description}</small>
                            </span>
                          </label>
                        )
                      })}
                    </div>

                    <footer className="users-dialog-actions module-permissions-actions">
                      <button
                        className="button-secondary"
                        type="button"
                        onClick={onCancel}
                        disabled={isSaving}
                      >
                        Cancelar
                      </button>
                      <button
                        className="button-primary"
                        type="button"
                        onClick={() => void save()}
                        disabled={!hasChanges || isSaving}
                      >
                        {isSaving
                          ? <><span className="module-permissions-spinner" aria-hidden="true" /> Guardando…</>
                          : 'Guardar permisos'}
                      </button>
                    </footer>
                  </>
                )
            )}
        </div>
      </section>
    </div>
  )
}
