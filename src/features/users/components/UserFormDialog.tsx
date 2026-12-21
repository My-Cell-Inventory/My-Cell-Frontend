import { useState, type FormEvent } from 'react'
import type { AuthUser } from '../../../shared/types/auth'
import type {
  ManagedUser,
  UserFormErrors,
  UserFormValues,
} from '../types'
import { managerModules, permissionModules } from '../types'
import { validateUserForm } from '../utils/userFormValidation'
import type { LocalRecord } from '../../locales/types'

interface UserFormDialogProps {
  actor: AuthUser
  user?: ManagedUser
  isSubmitting: boolean
  managedUsers: ManagedUser[]
  locals: LocalRecord[]
  isLoadingLocals: boolean
  localOptionsError: string
  serverErrors: UserFormErrors
  onRetryLocals: () => void
  onCancel: () => void
  onSubmit: (values: UserFormValues) => void
}

function createInitialValues(actor: AuthUser, user?: ManagedUser): UserFormValues {
  return {
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    documentNumber: user?.documentNumber ?? '',
    email: user?.email ?? '',
    password: '',
    role: user?.role === 'DUEÑO_PRINCIPAL'
      ? 'ENCARGADO'
      : user?.role ?? 'ENCARGADO',
    enabledModules: user?.enabledModules ?? (
      actor.role === 'DUEÑO_PRINCIPAL' ? [] : managerModules
    ),
    assignedStore: user?.assignedStore ?? '',
    assignedStoreId: user?.assignedStoreId ?? '',
    acceptedAge: Boolean(user),
  }
}

function updatePermissionModules(
  current: string[],
  moduleKeys: readonly string[],
  isChecked: boolean,
) {
  const next = new Set(current)
  moduleKeys.forEach((key) => {
    if (isChecked) next.add(key)
    else next.delete(key)
  })
  return Array.from(next)
}

export function UserFormDialog({
  actor,
  user,
  isSubmitting,
  managedUsers,
  locals,
  isLoadingLocals,
  localOptionsError,
  serverErrors,
  onRetryLocals,
  onCancel,
  onSubmit,
}: UserFormDialogProps) {
  const [values, setValues] = useState(() => createInitialValues(actor, user))
  const [clientErrors, setClientErrors] = useState<UserFormErrors>({})
  const errors = { ...serverErrors, ...clientErrors }
  const isEditing = Boolean(user)
  const canChooseRole = !isEditing && actor.role === 'DUEÑO_PRINCIPAL'
  const canAssignSecondaryModules = !isEditing
    && actor.role === 'DUEÑO_PRINCIPAL'
    && values.role === 'DUEÑO_SECUNDARIO'
  const localOptions = locals.filter((local) => (
    local.status === 'active'
    || (isEditing && (
      local.id === user?.assignedStoreId
      || local.name === user?.assignedStore
    ))
  ))
  const selectedLocalId = values.assignedStoreId
    || localOptions.find((local) => local.name === values.assignedStore)?.id
    || ''

  const updateValue = <K extends keyof UserFormValues>(key: K, value: UserFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }))
    setClientErrors((current) => ({ ...current, [key]: undefined, form: undefined }))
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors = validateUserForm(values, {
      requireStore: user?.role === 'ENCARGADO' || (!isEditing && values.role === 'ENCARGADO'),
      requireAgeAcceptance: !isEditing,
      requirePassword: !isEditing,
    })
    setClientErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    onSubmit({
      ...values,
      assignedStoreId: values.role === 'ENCARGADO' ? selectedLocalId : undefined,
    })
  }

  const isPermissionSelected = (moduleKeys: readonly string[]) => (
    moduleKeys.every((key) => values.enabledModules.includes(key))
  )

  return (
    <div
      className="users-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onCancel()
      }}
    >
      <section
        className="users-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-dialog-title"
        aria-describedby="user-dialog-description"
      >
        <header className="users-dialog-header">
          <div>
            <p className="eyebrow">MY CELL · ADMINISTRACIÓN</p>
            <h2 id="user-dialog-title">{isEditing ? 'Editar usuario' : 'Registrar usuario'}</h2>
          </div>
          <button
            className="users-dialog-close"
            type="button"
            aria-label="Cerrar formulario"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            ×
          </button>
        </header>

        <form className="users-dialog-form" onSubmit={submit} noValidate>
          <p id="user-dialog-description" className="users-dialog-intro">
            {isEditing
              ? 'Actualiza los datos del usuario.'
              : 'Completa los datos de la persona que tendrá acceso al sistema.'}
          </p>

          {errors.form && (
            <p className="form-error" role="alert">{errors.form}</p>
          )}

          <div className="users-form-grid">
            <label className="users-form-field users-form-field-wide">
              <span>Tipo de usuario</span>
              {canChooseRole
                ? (
                  <select
                    name="role"
                    value={values.role}
                    onChange={(event) => updateValue(
                      'role',
                      event.target.value as UserFormValues['role'],
                    )}
                  >
                    <option value="ENCARGADO">Encargado de local</option>
                    <option value="DUEÑO_SECUNDARIO">Dueño secundario</option>
                  </select>
                )
                : <div className="users-role-readonly">
                  {user?.role === 'DUEÑO_PRINCIPAL'
                    ? 'Dueño Principal'
                    : values.role === 'DUEÑO_SECUNDARIO'
                      ? 'Dueño secundario'
                      : 'Encargado de local'}
                </div>}
            </label>

            <label className="users-form-field">
              <span>Nombres</span>
              <input
                name="nombres"
                autoComplete="given-name"
                value={values.firstName}
                onChange={(event) => updateValue('firstName', event.target.value)}
                aria-invalid={Boolean(errors.firstName)}
                aria-describedby={errors.firstName ? 'user-first-name-error' : undefined}
                disabled={isSubmitting}
              />
              {errors.firstName && (
                <small className="users-field-error" id="user-first-name-error">
                  {errors.firstName}
                </small>
              )}
            </label>

            {!isEditing && (
              <label className="users-form-field users-form-field-wide">
                <span>Contraseña temporal</span>
                <input
                  name="contrasena"
                  type="password"
                  autoComplete="new-password"
                  value={values.password ?? ''}
                  onChange={(event) => updateValue('password', event.target.value)}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'user-password-error' : undefined}
                  disabled={isSubmitting}
                />
                <small>Debe tener 8-15 caracteres, mayúscula, minúscula y número.</small>
                {errors.password && (
                  <small className="users-field-error" id="user-password-error">
                    {errors.password}
                  </small>
                )}
              </label>
            )}

            <label className="users-form-field">
              <span>Apellidos</span>
              <input
                name="apellidos"
                autoComplete="family-name"
                value={values.lastName}
                onChange={(event) => updateValue('lastName', event.target.value)}
                aria-invalid={Boolean(errors.lastName)}
                aria-describedby={errors.lastName ? 'user-last-name-error' : undefined}
                disabled={isSubmitting}
              />
              {errors.lastName && (
                <small className="users-field-error" id="user-last-name-error">
                  {errors.lastName}
                </small>
              )}
            </label>

            <label className="users-form-field">
              <span>Número de documento</span>
              <input
                name="numero_documento"
                inputMode="numeric"
                autoComplete="off"
                value={values.documentNumber}
                onChange={(event) => updateValue(
                  'documentNumber',
                  event.target.value.replace(/\D/g, ''),
                )}
                aria-invalid={Boolean(errors.documentNumber)}
                aria-describedby={errors.documentNumber ? 'user-document-error' : 'user-document-hint'}
                disabled={isSubmitting}
              />
              <small id="user-document-hint">Único por usuario. Se usa para iniciar sesión.</small>
              {errors.documentNumber && (
                <small className="users-field-error" id="user-document-error">
                  {errors.documentNumber}
                </small>
              )}
            </label>

            <label className="users-form-field">
              <span>Correo electrónico</span>
              <input
                name="email"
                type="email"
                autoComplete="email"
                value={values.email}
                onChange={(event) => updateValue('email', event.target.value)}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'user-email-error' : undefined}
                disabled={isSubmitting}
              />
              {errors.email && (
                <small className="users-field-error" id="user-email-error">{errors.email}</small>
              )}
            </label>

            {(isEditing ? user?.role === 'ENCARGADO' : values.role === 'ENCARGADO') && (
              <label className="users-form-field users-form-field-wide">
                <span>
                  Local asignado
                  {isLoadingLocals && (
                    <span className="users-local-loading" role="status">
                      <span className="spinner" aria-hidden="true" />
                      Cargando locales
                    </span>
                  )}
                </span>
                <div className="users-local-select-wrap">
                  <select
                    name="local_asignado"
                    value={selectedLocalId}
                    onChange={(event) => {
                      const selectedLocal = localOptions.find((local) => local.id === event.target.value)
                      updateValue('assignedStoreId', event.target.value)
                      updateValue('assignedStore', selectedLocal?.name ?? '')
                    }}
                    aria-invalid={Boolean(errors.assignedStore)}
                    aria-describedby={errors.assignedStore ? 'user-store-error' : undefined}
                    disabled={isSubmitting || isLoadingLocals || localOptions.length === 0}
                  >
                    <option value="">
                      {isLoadingLocals ? 'Cargando locales…' : 'Selecciona un local'}
                    </option>
                    {localOptions.map((local) => {
                      const currentManager = local.managerId
                        ? managedUsers.find((candidate) => candidate.id === local.managerId)
                        : undefined
                      const currentManagerName = currentManager
                        ? `${currentManager.firstName} ${currentManager.lastName}`
                        : local.managerName
                      return (
                        <option key={local.id} value={local.id}>
                          {local.name}
                          {currentManagerName ? ` — actual: ${currentManagerName}` : ''}
                        </option>
                      )
                    })}
                  </select>
                  {isLoadingLocals && (
                    <span className="spinner users-local-select-spinner" aria-hidden="true" />
                  )}
                </div>
                {errors.assignedStore && (
                  <small className="users-field-error" id="user-store-error">
                    {errors.assignedStore}
                  </small>
                )}
                {!isLoadingLocals && !localOptionsError && localOptions.length === 0 && (
                  <small className="users-field-error" role="status">
                    No hay locales activos disponibles para asignar.
                  </small>
                )}
                {localOptionsError && (
                  <small className="users-field-error" role="alert">
                    {localOptionsError}
                    {' '}
                    <button className="users-local-retry" type="button" onClick={onRetryLocals}>
                      Reintentar
                    </button>
                  </small>
                )}
              </label>
            )}
          </div>

          {canAssignSecondaryModules && (
            <fieldset className="users-permissions-fieldset">
              <legend>Módulos habilitados</legend>
              <div className="users-permission-grid">
                {permissionModules.map((module) => (
                  <label className="users-permission-option" key={module.code}>
                    <input
                      name="modulos"
                      value={module.code}
                      type="checkbox"
                      checked={isPermissionSelected(module.moduleKeys)}
                      onChange={(event) => updateValue(
                        'enabledModules',
                        updatePermissionModules(
                          values.enabledModules,
                          module.moduleKeys,
                          event.target.checked,
                        ),
                      )}
                      disabled={isSubmitting}
                    />
                    <span><strong>{module.code}</strong> {module.label}</span>
                  </label>
                ))}
              </div>
              <small>Solo el Dueño Principal asigna módulos a los Dueños secundarios.</small>
            </fieldset>
          )}

          {!isEditing && (
            <section className="age-notice" aria-labelledby="age-notice-title">
              <h3 id="age-notice-title"><span aria-hidden="true">▣</span> Aviso de mayoría de edad</h3>
              <p>
                Este sistema es solo para personas mayores de 18 años. No se permite registrar
                menores de edad. Al continuar, declaras que la persona que registras es mayor
                de edad y asumes la responsabilidad por esa declaración.
              </p>
              <label className="age-notice-accept">
                <input
                  name="acepta_aviso"
                  type="checkbox"
                  checked={values.acceptedAge}
                  onChange={(event) => updateValue('acceptedAge', event.target.checked)}
                  aria-invalid={Boolean(errors.acceptedAge)}
                  aria-describedby={errors.acceptedAge ? 'age-notice-error' : undefined}
                  disabled={isSubmitting}
                />
                <span>Acepto: la persona es mayor de edad</span>
              </label>
              {errors.acceptedAge && (
                <small className="users-field-error" id="age-notice-error">
                  {errors.acceptedAge}
                </small>
              )}
            </section>
          )}

          <footer className="users-dialog-actions">
            <button
              className="button-secondary"
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              Cancelar
            </button>
            <button
              className="button-primary users-save-button"
              type="submit"
              disabled={isSubmitting || (!isEditing && !values.acceptedAge)}
            >
              {isSubmitting
                ? <><span className="spinner" aria-hidden="true" /> Guardando…</>
                : <><span aria-hidden="true">♧</span> {isEditing ? 'Guardar cambios' : 'Registrar'}</>}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
