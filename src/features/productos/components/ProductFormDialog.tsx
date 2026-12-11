import { useMemo, useState, type FormEvent } from 'react'
import type { ProductCategory, ProductFormValues, ProductRecord } from '../types'

interface ProductFormDialogProps {
  product?: ProductRecord
  categories: ProductCategory[]
  isSaving: boolean
  serverError?: string
  serverErrors?: Partial<Record<'name' | 'categoryId' | 'margin' | 'salePrice' | 'minimumStock' | 'warrantyDays', string>>
  onClearServerError: (field: 'name' | 'categoryId' | 'margin' | 'salePrice' | 'minimumStock' | 'warrantyDays') => void
  onCancel: () => void
  onSubmit: (values: ProductFormValues) => void
}

export function ProductFormDialog({
  product,
  categories,
  isSaving,
  serverError,
  serverErrors = {},
  onClearServerError,
  onCancel,
  onSubmit,
}: ProductFormDialogProps) {
  const [values, setValues] = useState<ProductFormValues>({
    name: product?.name ?? '',
    categoryId: product?.categoryId ?? '',
    margin: product?.margin ?? null,
    salePrice: product?.salePrice ?? null,
    minimumStock: product?.minimumStock ?? 5,
    warrantyDays: product?.warrantyDays ?? 30,
  })
  const [error, setError] = useState('')
  const [invalidFields, setInvalidFields] = useState<Array<'name' | 'categoryId' | 'margin' | 'salePrice' | 'minimumStock' | 'warrantyDays'>>([])

  const suggestedPrice = useMemo(() => {
    if (!product?.averageCost || values.margin === null) return null
    return Math.round(product.averageCost * (1 + values.margin / 100) / 100) * 100
  }, [product?.averageCost, values.margin])

  const updateNumber = (
    field: 'margin' | 'salePrice' | 'minimumStock' | 'warrantyDays',
    rawValue: string,
  ) => {
    const numberValue = rawValue === '' ? null : Number(rawValue)
    setValues((current) => ({
      ...current,
      [field]: numberValue,
    }))
    setError('')
    setInvalidFields((current) => current.filter((item) => item !== field))
    onClearServerError(field)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const invalid: typeof invalidFields = []
    if (!values.name.trim()) invalid.push('name')
    if (values.minimumStock === null || values.minimumStock < 0) invalid.push('minimumStock')
    if (values.warrantyDays === null || values.warrantyDays < 0) invalid.push('warrantyDays')
    if (values.salePrice !== null && values.salePrice <= 0) invalid.push('salePrice')
    if (values.margin !== null && values.margin < 0) invalid.push('margin')
    if (invalid.length) {
      setInvalidFields(invalid)
      setError('Revisa los campos marcados antes de guardar.')
      return
    }
    setError('')
    setInvalidFields([])
    onSubmit({
      ...values,
      minimumStock: values.minimumStock ?? 0,
      warrantyDays: values.warrantyDays ?? 0,
    })
  }

  const fieldInvalid = (field: typeof invalidFields[number]) => (
    invalidFields.includes(field) || Boolean(serverErrors[field])
  )

  return (
    <div className="users-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !isSaving) onCancel()
    }}>
      <section className="users-dialog product-form-dialog" role="dialog" aria-modal="true" aria-labelledby="product-form-title">
        <header className="users-dialog-header">
          <h2 id="product-form-title">{product ? 'Editar producto' : 'Nuevo producto'}</h2>
          <button className="users-dialog-close" type="button" aria-label="Cerrar formulario" onClick={onCancel} disabled={isSaving}>×</button>
        </header>
        <form className="users-dialog-form" onSubmit={handleSubmit} noValidate>
          <label className="users-form-field">
            <span>Nombre del producto</span>
            <input
              autoFocus
              value={values.name}
              aria-invalid={fieldInvalid('name')}
              onChange={(event) => {
                setValues((current) => ({ ...current, name: event.target.value }))
                setError('')
                setInvalidFields((current) => current.filter((field) => field !== 'name'))
                onClearServerError('name')
              }}
              placeholder="Ej. Funda iPhone 15 azul"
              maxLength={120}
              disabled={isSaving}
            />
            {serverErrors.name && <small className="users-field-error">{serverErrors.name}</small>}
          </label>

          <div className="users-form-grid">
            <label className="users-form-field">
              <span>Categoría</span>
              <select
                value={values.categoryId}
                aria-invalid={fieldInvalid('categoryId')}
                onChange={(event) => {
                  const categoryId = event.target.value
                  const category = categories.find((item) => item.id === categoryId)
                  setValues((current) => ({
                    ...current,
                    categoryId,
                    margin: current.margin === null && category ? category.defaultMargin : current.margin,
                  }))
                  onClearServerError('categoryId')
                  onClearServerError('margin')
                }}
                disabled={isSaving}
              >
                <option value="">Sin categoría</option>
                {categories.map((category) => (
                  <option
                    key={category.id}
                    value={category.id}
                    disabled={category.status === 'inactive' && category.id !== product?.categoryId}
                  >
                    {category.name}{category.status === 'inactive' ? ' (Inactiva)' : ''}
                  </option>
                ))}
              </select>
              {serverErrors.categoryId && <small className="users-field-error">{serverErrors.categoryId}</small>}
            </label>

            <label className="users-form-field">
              <span>Costo promedio</span>
              <input value={product?.averageCost ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(product.averageCost) : 'Se define con la primera carga'} disabled />
              <small className="users-field-help">Se calcula con las entradas de mercancía.</small>
            </label>

            <label className="users-form-field">
              <span>Margen %</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                value={values.margin ?? ''}
                aria-invalid={fieldInvalid('margin')}
                onChange={(event) => updateNumber('margin', event.target.value)}
                placeholder="Ej. 120"
                disabled={isSaving}
              />
              {serverErrors.margin && <small className="users-field-error">{serverErrors.margin}</small>}
            </label>

            <label className="users-form-field">
              <span>Precio final de venta</span>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={values.salePrice ?? ''}
                aria-invalid={fieldInvalid('salePrice')}
                onChange={(event) => updateNumber('salePrice', event.target.value)}
                placeholder="Vacío = pendiente"
                disabled={isSaving}
              />
              {suggestedPrice !== null && (
                <small className="users-field-help">
                  Precio sugerido: <strong>${suggestedPrice.toLocaleString('es-CO')}</strong>
                  <button
                    type="button"
                    className="product-use-suggested"
                    onClick={() => {
                      setValues((current) => ({ ...current, salePrice: suggestedPrice }))
                      onClearServerError('salePrice')
                    }}
                    disabled={isSaving}
                  >
                    Usar
                  </button>
                </small>
              )}
              {serverErrors.salePrice && <small className="users-field-error">{serverErrors.salePrice}</small>}
            </label>

            <label className="users-form-field">
              <span>Stock mínimo</span>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={values.minimumStock}
                aria-invalid={fieldInvalid('minimumStock')}
                onChange={(event) => updateNumber('minimumStock', event.target.value)}
                disabled={isSaving}
              />
              {serverErrors.minimumStock && <small className="users-field-error">{serverErrors.minimumStock}</small>}
            </label>

            <label className="users-form-field">
              <span>Garantía (días)</span>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={values.warrantyDays}
                aria-invalid={fieldInvalid('warrantyDays')}
                onChange={(event) => updateNumber('warrantyDays', event.target.value)}
                disabled={isSaving}
              />
              {serverErrors.warrantyDays && <small className="users-field-error">{serverErrors.warrantyDays}</small>}
            </label>
          </div>

          <p className="product-pending-note">
            Sin precio, el producto quedará <strong>pendiente de completar</strong>: no se vende ni aparece en el catálogo del Encargado.
          </p>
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
