import { useState, type FormEvent } from 'react'
import type { ProductCategory } from '../types'

interface CategoryFormDialogProps {
  category?: ProductCategory
  isSaving: boolean
  serverError?: string
  onCancel: () => void
  onSubmit: (name: string) => void
}

export function CategoryFormDialog({
  category,
  isSaving,
  serverError,
  onCancel,
  onSubmit,
}: CategoryFormDialogProps) {
  const [name, setName] = useState(category?.name ?? '')
  const [error, setError] = useState('')

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('Escribe el nombre de la categoría.')
      return
    }
    setError('')
    onSubmit(name)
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
              aria-invalid={Boolean(error || serverError)}
              onChange={(event) => {
                setName(event.target.value)
                setError('')
              }}
              placeholder="Ej. Accesorios"
              disabled={isSaving}
            />
          </label>
          {(error || serverError) && (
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
