import { useState, type FormEvent } from 'react'
import { PriceSection } from './PriceSection'
import { useProductCost } from '../hooks/useProductCost'
import type { ProductCategory, ProductFormValues, ProductRecord } from '../types'

interface ProductFormDialogProps {
  product?: ProductRecord
  categories: ProductCategory[]
  selectedLocalId: string
  selectedLocalName?: string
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
  selectedLocalId,
  selectedLocalName,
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
  const [hasEditedMargin, setHasEditedMargin] = useState(false)
  const productCost = useProductCost(product?.id, selectedLocalId)
  const margin = values.margin ?? (!hasEditedMargin ? productCost.data?.margin ?? null : null)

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
    if (field === 'margin') setHasEditedMargin(true)
    onClearServerError(field)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const invalid: typeof invalidFields = []
    if (!values.name.trim()) invalid.push('name')
    if (!values.categoryId) invalid.push('categoryId')
    if (
      values.minimumStock === null
      || !Number.isInteger(values.minimumStock)
      || values.minimumStock < 0
    ) invalid.push('minimumStock')
    if (
      values.warrantyDays === null
      || !Number.isInteger(values.warrantyDays)
      || values.warrantyDays < 0
    ) invalid.push('warrantyDays')
    if (values.salePrice !== null && (!Number.isFinite(values.salePrice) || values.salePrice <= 0)) {
      invalid.push('salePrice')
    }
    if (margin !== null && (!Number.isFinite(margin) || margin < 0)) invalid.push('margin')
    if (invalid.length) {
      setInvalidFields(invalid)
      setError('Revisa los campos marcados antes de guardar.')
      return
    }
    setError('')
    setInvalidFields([])
    onSubmit({
      ...values,
      margin,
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
            {product && values.name.trim() !== product.name && (
              <small className="product-name-change-warning" role="note">
                Al cambiar el nombre, las próximas cargas deberán usar el nuevo; si el proveedor
                conserva el anterior, se registrará como un producto nuevo.
              </small>
            )}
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
                <option value="">Selecciona una categoría</option>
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
              <span>Stock mínimo</span>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={values.minimumStock}
                aria-invalid={fieldInvalid('minimumStock')}
                aria-describedby={invalidFields.includes('minimumStock') ? 'product-minimum-stock-error' : undefined}
                onChange={(event) => updateNumber('minimumStock', event.target.value)}
                disabled={isSaving}
              />
                {invalidFields.includes('minimumStock') && (
                  <small className="users-field-error" id="product-minimum-stock-error">
                    Ingresa un número entero igual o mayor a cero.
                  </small>
                )}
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
                aria-describedby={invalidFields.includes('warrantyDays') ? 'product-warranty-days-error' : undefined}
                onChange={(event) => updateNumber('warrantyDays', event.target.value)}
                disabled={isSaving}
              />
              {invalidFields.includes('warrantyDays') && (
                <small className="users-field-error" id="product-warranty-days-error">
                  Ingresa un número entero igual o mayor a cero.
                </small>
              )}
              {serverErrors.warrantyDays && <small className="users-field-error">{serverErrors.warrantyDays}</small>}
            </label>
          </div>

          <PriceSection
            product={product}
            localId={selectedLocalId}
            localName={selectedLocalName}
            cost={productCost}
            margin={margin}
            salePrice={values.salePrice}
            isSaving={isSaving}
            marginError={serverErrors.margin ?? (invalidFields.includes('margin') ? 'Ingresa un margen válido.' : undefined)}
            salePriceError={serverErrors.salePrice ?? (invalidFields.includes('salePrice') ? 'Ingresa un precio mayor a cero.' : undefined)}
            onMarginChange={(value) => updateNumber('margin', value)}
            onSalePriceChange={(value) => updateNumber('salePrice', value)}
            onUseSuggested={(salePrice) => {
              setValues((current) => ({ ...current, salePrice }))
              setError('')
              setInvalidFields((current) => current.filter((field) => field !== 'salePrice'))
              onClearServerError('salePrice')
            }}
          />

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
