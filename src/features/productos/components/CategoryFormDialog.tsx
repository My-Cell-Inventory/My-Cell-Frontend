import { useState, type FormEvent } from 'react'
import type { ProductCategory } from '../types'

interface CategoryFormDialogProps {
  category?: ProductCategory
  isSaving: boolean
  serverError?: string
  serverErrors?: Partial<Record<'name' | 'margin', string>>
  onCancel: () => void
  onSubmit: (values: { name: string; defaultMargin: number }) => void
}

export function CategoryFormDialog({
  category,
  isSaving,
  serverError,
  serverErrors = {},
  onCancel,
  onSubmit,
}: CategoryFormDialogProps) {
  const [name, setName] = useState(category?.name ?? '')
  const [defaultMargin, setDefaultMargin] = useState<number | ''>(category?.defaultMargin ?? 100)
  const [error, setError] = useState('')
  const [invalidFields, setInvalidFields] = useState<Array<'name' | 'margin'>>([])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const invalid: typeof invalidFields = []
    if (!name.trim()) invalid.push('name')
    if (defaultMargin === '' || !Number.isFinite(defaultMargin) || defaultMargin < 0) invalid.push('margin')
    if (invalid.length) {
      setInvalidFields(invalid)
      setError('Revisa los campos marcados antes de guardar.')
      return
    }
    setError('')
    setInvalidFields([])
    onSubmit({ name, defaultMargin: Number(defaultMargin) })
  }

  return (
    <div className="users-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !isSaving) onCancel()
    }}>
      <section className="users-dialog product-form-dialog" role="dialog" aria-modal="true" aria-labelledby="category-form-title">
        <header className="users-dialog-header">
          <h2 id="category-form-title">{category ? 'Editar categoría' : 'Crear categoría'}</h2>
          <button className="users-dialog-close" type="button" aria-label="Cerrar formulario" onClick={onCancel} disabled={isSaving}>×</button>
        </header>
        <form className="users-dialog-form" onSubmit={submit} noValidate>
          <label className="users-form-field">
            <span>Nombre de la categoría</span>
            <input
              autoFocus
              value={name}
              maxLength={80}
              aria-invalid={invalidFields.includes('name') || Boolean(serverErrors.name)}
              onChange={(event) => {
                setName(event.target.value)
                setError('')
                setInvalidFields((current) => current.filter((field) => field !== 'name'))
              }}
              placeholder="Ej. Accesorios"
              disabled={isSaving}
            />
            {serverErrors.name && <small className="users-field-error">{serverErrors.name}</small>}
          </label>

          <label className="users-form-field">
            <span>Margen por defecto (%)</span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={defaultMargin}
              aria-invalid={invalidFields.includes('margin') || Boolean(serverErrors.margin)}
              onChange={(event) => {
                setDefaultMargin(event.target.value === '' ? '' : Number(event.target.value))
                setError('')
                setInvalidFields((current) => current.filter((field) => field !== 'margin'))
              }}
              disabled={isSaving}
            />
            <small className="users-field-help">Se usará como sugerencia inicial al fijar el margen de un producto.</small>
            {serverErrors.margin && <small className="users-field-error">{serverErrors.margin}</small>}
          </label>

          {(error || (serverError && Object.keys(serverErrors).length === 0)) && (
            <p className="form-error" role="alert">{serverError ?? error}</p>
          )}
          <footer className="users-dialog-actions">
            <button className="button-secondary" type="button" onClick={onCancel} disabled={isSaving}>Cancelar</button>
            <button className="button-primary" type="submit" disabled={isSaving}>
              {isSaving ? <><span className="spinner" aria-hidden="true" /> Guardando…</> : 'Guardar'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
