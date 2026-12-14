import { useMemo, useState } from 'react'
import type { ProductCategory, ProductRecord } from '../types'
import { calculateSuggestedPrice } from '../utils/suggestedPrice'

interface PendingProductCardProps {
  product: ProductRecord
  categories: ProductCategory[]
  isSaving: boolean
  onEdit: () => void
  onComplete: (values: { categoryId: string; margin: number | null; salePrice: number | null }) => Promise<string | undefined>
}

export function PendingProductCard({
  product,
  categories,
  isSaving,
  onEdit,
  onComplete,
}: PendingProductCardProps) {
  const initialCategory = categories.find((category) => category.id === product.categoryId)
  const initialMargin = product.margin ?? initialCategory?.defaultMargin ?? 100
  const [categoryId, setCategoryId] = useState(product.categoryId)
  const [margin, setMargin] = useState<number | null>(initialMargin)
  const [salePrice, setSalePrice] = useState<number | null>(product.salePrice)
  const [error, setError] = useState('')

  const suggestedPrice = useMemo(
    () => calculateSuggestedPrice(product.averageCost, margin),
    [margin, product.averageCost],
  )

  const handleCategoryChange = (nextCategoryId: string) => {
    setCategoryId(nextCategoryId)
    const category = categories.find((item) => item.id === nextCategoryId)
    const nextMargin = category?.defaultMargin ?? 100
    setMargin(nextMargin)
    setError('')
  }

  const complete = async () => {
    if (!categoryId) {
      setError('Selecciona una categoría para el producto.')
      return
    }
    if (margin === null || !Number.isFinite(margin) || margin < 0) {
      setError('Ingresa un margen válido igual o mayor a cero.')
      return
    }
    if (salePrice === null || !Number.isFinite(salePrice) || salePrice <= 0) {
      setError('Define un precio de venta mayor a $0.')
      return
    }
    setError('')
    const requestError = await onComplete({ categoryId, margin, salePrice })
    if (requestError) setError(requestError)
  }

  return (
    <article className="product-pending-card">
      <header className="product-pending-header">
        <div className="product-pending-title">
          <h2>{product.name}</h2>
          <p>Define categoría, margen y precio para habilitarlo en ventas.</p>
        </div>
        <span className="product-status-badge is-pending"><span aria-hidden="true">⌛</span> Pendiente</span>
      </header>

      <div className="product-pending-fields">
        <label className="users-form-field">
          <span>Categoría</span>
          <select value={categoryId} onChange={(event) => handleCategoryChange(event.target.value)} disabled={isSaving}>
            <option value="">Elegir…</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
        </label>

        <label className="users-form-field">
          <span>Costo de entrada</span>
          <input
            value={product.averageCost ? `$ ${product.averageCost.toLocaleString('es-CO')}` : 'Sin entradas'}
            disabled
          />
        </label>

        <label className="users-form-field">
          <span>Margen %</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            value={margin ?? ''}
            onChange={(event) => {
              const nextMargin = event.target.value === '' ? null : Number(event.target.value)
              setMargin(nextMargin)
              setError('')
            }}
            disabled={isSaving}
          />
        </label>

        <label className="users-form-field">
          <span>Precio final</span>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            value={salePrice ?? ''}
            onChange={(event) => {
              setSalePrice(event.target.value === '' ? null : Number(event.target.value))
              setError('')
            }}
            placeholder="Ingresa el precio"
            disabled={isSaving}
          />
          {suggestedPrice !== null && (
            <small className="users-field-help">
              Sugerido: <strong>${suggestedPrice.toLocaleString('es-CO')}</strong>
              <button
                type="button"
                className="product-use-suggested"
                onClick={() => {
                  setSalePrice(suggestedPrice)
                  setError('')
                }}
                disabled={isSaving}
              >
                Usar
              </button>
            </small>
          )}
        </label>
      </div>

      {error && <p className="form-error product-pending-error" role="alert">{error}</p>}

      <footer className="product-pending-actions">
        <button className="button-secondary" type="button" onClick={onEdit} disabled={isSaving}>Más datos</button>
        <button className="button-primary" type="button" onClick={() => void complete()} disabled={isSaving}>
          {isSaving
            ? <><span className="spinner" aria-hidden="true" /> Guardando…</>
            : <><span aria-hidden="true">✓</span> Completar producto</>}
        </button>
      </footer>
    </article>
  )
}
