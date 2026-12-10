import { useState, type FormEvent } from 'react'
import type { ManagedUser } from '../../users/types'
import type {
  LocalFormValues,
  LocalRecord,
  SellerFormValues,
  SellerRecord,
} from '../types'

interface LocalFormDialogProps {
  local?: LocalRecord
  isSaving: boolean
  serverError?: string
  serverInvalidFields?: Array<'name' | 'address'>
  onClearServerError: (field: 'name' | 'address') => void
  onCancel: () => void
  onSubmit: (values: LocalFormValues) => void
}

export function LocalFormDialog({
  local,
  isSaving,
  serverError,
  serverInvalidFields = [],
  onClearServerError,
  onCancel,
  onSubmit,
}: LocalFormDialogProps) {
  const [values, setValues] = useState<LocalFormValues>({
    name: local?.name ?? '',
    address: local?.address ?? '',
  })
  const [error, setError] = useState('')
  const [invalidFields, setInvalidFields] = useState<Array<'name' | 'address'>>([])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!values.name.trim() || !values.address.trim()) {
      setError('Completa el nombre y la dirección del local.')
      setInvalidFields([
        ...(!values.name.trim() ? ['name' as const] : []),
        ...(!values.address.trim() ? ['address' as const] : []),
      ])
      return
    }
    setError('')
    setInvalidFields([])
    onSubmit(values)
  }

  return (
    <div className="users-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !isSaving) onCancel()
    }}>
      <section className="users-dialog locales-form-dialog" role="dialog" aria-modal="true" aria-labelledby="local-form-title">
        <header className="users-dialog-header">
          <h2 id="local-form-title">{local ? 'Editar local' : 'Nuevo local'}</h2>
          <button className="users-dialog-close" type="button" aria-label="Cerrar formulario" onClick={onCancel} disabled={isSaving}>×</button>
        </header>
        <form className="users-dialog-form" onSubmit={submit} noValidate>
          <label className="users-form-field">
            <span>Nombre del local</span>
            <input
              autoFocus
              value={values.name}
              aria-invalid={invalidFields.includes('name') || serverInvalidFields.includes('name')}
              aria-describedby={serverError || error ? 'local-form-error' : undefined}
              onChange={(event) => {
                setValues((current) => ({ ...current, name: event.target.value }))
                setError('')
                setInvalidFields((current) => current.filter((field) => field !== 'name'))
                onClearServerError('name')
              }}
              placeholder="Ej. Local Chapinero"
              maxLength={100}
              disabled={isSaving}
            />
          </label>
          <label className="users-form-field">
            <span>Dirección</span>
            <input
              value={values.address}
              aria-invalid={invalidFields.includes('address') || serverInvalidFields.includes('address')}
              aria-describedby={serverError || error ? 'local-form-error' : undefined}
              onChange={(event) => {
                setValues((current) => ({ ...current, address: event.target.value }))
                setError('')
                setInvalidFields((current) => current.filter((field) => field !== 'address'))
                onClearServerError('address')
              }}
              placeholder="Dirección del local"
              maxLength={200}
              disabled={isSaving}
            />
          </label>
          {(error || serverError) && (
            <p className="form-error" id="local-form-error" role="alert">{serverError ?? error}</p>
          )}
          <footer className="users-dialog-actions">
            <button className="button-secondary" type="button" onClick={onCancel} disabled={isSaving}>Cancelar</button>
            <button className="button-primary" type="submit" disabled={isSaving}>
              {isSaving ? <><span className="spinner" aria-hidden="true" />Guardando…</> : 'Guardar'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

interface ManagerAssignmentDialogProps {
  local: LocalRecord
  managers: ManagedUser[]
  currentManagerName: string
  isSaving: boolean
  serverError: string
  onClearError: () => void
  onCancel: () => void
  onSubmit: (managerId: string | null) => void
}

export function ManagerAssignmentDialog({
  local,
  managers,
  currentManagerName,
  isSaving,
  serverError,
  onClearError,
  onCancel,
  onSubmit,
}: ManagerAssignmentDialogProps) {
  const [managerId, setManagerId] = useState(local.managerId ?? '')

  return (
    <div className="users-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !isSaving) onCancel()
    }}>
      <section className="users-dialog locales-form-dialog local-manager-dialog" role="dialog" aria-modal="true" aria-labelledby="local-manager-title">
        <header className="users-dialog-header">
          <h2 id="local-manager-title">Cambiar Encargado · {local.name}</h2>
          <button className="users-dialog-close" type="button" aria-label="Cerrar asignación" onClick={onCancel} disabled={isSaving}>×</button>
        </header>
        <div className="users-dialog-form">
          <p className="users-dialog-intro">Encargado actual: <strong>{currentManagerName}</strong></p>
          <label className="users-form-field">
            <span>Nuevo Encargado</span>
            <select
              value={managerId}
              onChange={(event) => {
                setManagerId(event.target.value)
                onClearError()
              }}
              aria-invalid={Boolean(serverError)}
              aria-describedby={serverError ? 'local-manager-error' : undefined}
              disabled={isSaving}
            >
              <option value="">Sin encargado</option>
              {managers.map((manager) => (
                <option key={manager.id} value={manager.id}>
                  {manager.firstName} {manager.lastName}
                  {manager.assignedStore && manager.assignedStore !== local.name
                    ? ` — ${manager.assignedStore}`
                    : ''}
                </option>
              ))}
            </select>
          </label>
          {serverError && (
            <p className="form-error" id="local-manager-error" role="alert">{serverError}</p>
          )}
          <p className="local-manager-warning">
            ⚠ Al confirmar, el encargado anterior dejará este local y el nuevo encargado recibirá la asignación.
          </p>
          <footer className="users-dialog-actions">
            <button className="button-secondary" type="button" onClick={onCancel} disabled={isSaving}>Cancelar</button>
            <button
              className="button-primary"
              type="button"
              onClick={() => onSubmit(managerId || null)}
              disabled={isSaving || managerId === (local.managerId ?? '')}
            >
              {isSaving
                ? <><span className="spinner" aria-hidden="true" /> Guardando…</>
                : 'Confirmar cambio'}
            </button>
          </footer>
        </div>
      </section>
    </div>
  )
}

interface SellerFormDialogProps {
  seller?: SellerRecord
  locals: LocalRecord[]
  isSaving: boolean
  serverError?: string
  serverErrors?: Partial<Record<'name' | 'localId', string>>
  onClearServerError: (field: 'name' | 'localId') => void
  onCancel: () => void
  onSubmit: (values: SellerFormValues) => void
}

export function SellerFormDialog({
  seller,
  locals,
  isSaving,
  serverError,
  serverErrors = {},
  onClearServerError,
  onCancel,
  onSubmit,
}: SellerFormDialogProps) {
  const [values, setValues] = useState<SellerFormValues>({
    name: seller?.name ?? '',
    localId: seller?.localId ?? locals.find((local) => local.status === 'active')?.id ?? '',
  })
  const [error, setError] = useState('')

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!values.name.trim() || !values.localId) {
      setError('Ingresa el nombre y selecciona un local.')
      return
    }
    setError('')
    onSubmit(values)
  }

  return (
    <div className="users-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !isSaving) onCancel()
    }}>
      <section className="users-dialog locales-form-dialog" role="dialog" aria-modal="true" aria-labelledby="seller-form-title">
        <header className="users-dialog-header">
          <h2 id="seller-form-title">{seller ? 'Editar vendedor' : 'Registrar vendedor'}</h2>
          <button className="users-dialog-close" type="button" aria-label="Cerrar formulario" onClick={onCancel} disabled={isSaving}>×</button>
        </header>
        <form className="users-dialog-form" onSubmit={submit} noValidate>
          <label className="users-form-field">
            <span>Nombre del vendedor</span>
            <input
              autoFocus
              value={values.name}
              aria-invalid={Boolean(serverErrors.name)}
              aria-describedby={serverErrors.name ? 'seller-name-error' : undefined}
              onChange={(event) => {
                setValues((current) => ({ ...current, name: event.target.value }))
                onClearServerError('name')
              }}
              placeholder="Nombre y apellidos"
              maxLength={120}
              disabled={isSaving}
            />
            {serverErrors.name && (
              <small className="users-field-error" id="seller-name-error">{serverErrors.name}</small>
            )}
          </label>
          <label className="users-form-field">
            <span>Local asignado</span>
            <select
              value={values.localId}
              aria-invalid={Boolean(serverErrors.localId)}
              aria-describedby={serverErrors.localId ? 'seller-local-error' : undefined}
              onChange={(event) => {
                setValues((current) => ({ ...current, localId: event.target.value }))
                onClearServerError('localId')
              }}
              disabled={isSaving}
            >
              <option value="">Selecciona un local</option>
              {locals.filter((local) => (
                local.status === 'active' || local.id === seller?.localId
              )).map((local) => (
                <option key={local.id} value={local.id}>{local.name}</option>
              ))}
            </select>
            {serverErrors.localId && (
              <small className="users-field-error" id="seller-local-error">{serverErrors.localId}</small>
            )}
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          {serverError && Object.keys(serverErrors).length === 0 && (
            <p className="form-error" role="alert">{serverError}</p>
          )}
          <footer className="users-dialog-actions">
            <button className="button-secondary" type="button" onClick={onCancel} disabled={isSaving}>Cancelar</button>
            <button className="button-primary" type="submit" disabled={isSaving || !locals.some((local) => local.status === 'active')}>
              {isSaving ? <><span className="spinner" aria-hidden="true" /> Guardando…</> : 'Guardar'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
