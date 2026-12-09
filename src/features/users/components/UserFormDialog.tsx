import { useState, type FormEvent } from 'react'
import type { AuthUser } from '../../../shared/types/auth'
import type {
  ManagedUser,
  UserFormErrors,
  UserFormValues,
} from '../types'
import { demoStores, managerModules, permissionModules } from '../types'
import { validateUserForm } from '../utils/userFormValidation'

interface UserFormDialogProps {
  actor: AuthUser
  user?: ManagedUser
  focusPermissionsOnly?: boolean
  isSubmitting: boolean
  serverErrors: UserFormErrors
  onCancel: () => void
  onSubmit: (values: UserFormValues) => void
}

function createInitialValues(actor: AuthUser, user?: ManagedUser): UserFormValues {
  return {
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    documentNumber: user?.documentNumber ?? '',
    email: user?.email ?? '',
    role: user?.role === 'DUEÑO_PRINCIPAL'
      ? 'ENCARGADO'
      : user?.role ?? 'ENCARGADO',
    enabledModules: user?.enabledModules ?? (
      actor.role === 'DUEÑO_PRINCIPAL' ? [] : managerModules
    ),
    assignedStore: user?.assignedStore ?? '',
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
  focusPermissionsOnly = false,
  isSubmitting,
  serverErrors,
  onCancel,
  onSubmit,
}: UserFormDialogProps) {
  const [values, setValues] = useState(() => createInitialValues(actor, user))
  const [clientErrors, setClientErrors] = useState<UserFormErrors>({})
  const errors = { ...serverErrors, ...clientErrors }
  const isEditing = Boolean(user)
  const canChooseRole = !isEditing && actor.role === 'DUEÑO_PRINCIPAL'
  const canAssignSecondaryModules = actor.role === 'DUEÑO_PRINCIPAL'
    && values.role === 'DUEÑO_SECUNDARIO'

  const updateValue = <K extends keyof UserFormValues>(key: K, value: UserFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }))
    setClientErrors((current) => ({ ...current, [key]: undefined, form: undefined }))
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors = validateUserForm(values)
    setClientErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    onSubmit(values)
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
            <h2 id="user-dialog-title">
              {focusPermissionsOnly
                ? 'Módulos habilitados'
                : isEditing ? 'Editar usuario' : 'Registrar usuario'}
            </h2>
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
            {focusPermissionsOnly
              ? 'Selecciona los módulos habilitados para este Dueño secundario.'
              : isEditing
              ? 'Actualiza los datos y accesos del usuario.'
              : 'Completa los datos de la persona que tendrá acceso al sistema.'}
          </p>

          {errors.form && (
            <p className="form-error" role="alert">{errors.form}</p>
          )}

          {!focusPermissionsOnly && <div className="users-form-grid">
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
                  {values.role === 'DUEÑO_SECUNDARIO' ? 'Dueño secundario' : 'Encargado de local'}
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

            {values.role === 'ENCARGADO' && (
              <label className="users-form-field users-form-field-wide">
                <span>Local asignado</span>
                <select
                  name="local_asignado"
                  value={values.assignedStore}
                  onChange={(event) => updateValue('assignedStore', event.target.value)}
                  aria-invalid={Boolean(errors.assignedStore)}
                  aria-describedby={errors.assignedStore ? 'user-store-error' : undefined}
                  disabled={isSubmitting}
                >
                  <option value="">Selecciona un local</option>
                  {demoStores.map((store) => <option key={store} value={store}>{store}</option>)}
                </select>
                {errors.assignedStore && (
                  <small className="users-field-error" id="user-store-error">
                    {errors.assignedStore}
                  </small>
                )}
              </label>
            )}
          </div>}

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
                : <><span aria-hidden="true">♧</span>                 {focusPermissionsOnly ? 'Guardar módulos' : isEditing ? 'Guardar cambios' : 'Registrar'}</>}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
