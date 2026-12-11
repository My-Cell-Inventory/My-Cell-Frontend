import { useMemo } from 'react'
import type { ProductCost, ProductRecord } from '../types'

interface PriceSectionProps {
  product?: ProductRecord
  localId: string
  localName?: string
  cost: {
    data?: ProductCost
    isLoading: boolean
    isMissing: boolean
    error?: string
    retry: () => void
  }
  margin: number | null
  salePrice: number | null
  isSaving: boolean
  marginError?: string
  salePriceError?: string
  onMarginChange: (value: string) => void
  onSalePriceChange: (value: string) => void
  onUseSuggested: (value: number) => void
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

export function PriceSection({
  product,
  localId,
  localName,
  cost,
  margin,
  salePrice,
  isSaving,
  marginError,
  salePriceError,
  onMarginChange,
  onSalePriceChange,
  onUseSuggested,
}: PriceSectionProps) {
  const suggestedPrice = useMemo(() => {
    const averageCost = cost.data?.averageCost
    if (averageCost === undefined || averageCost <= 0 || margin === null || margin < 0) return null
    return Math.round(averageCost * (1 + margin / 100) / 100) * 100
  }, [cost.data?.averageCost, margin])

  const costMessage = !product
    ? 'Se define con la primera carga'
    : localId === 'all'
      ? 'Selecciona un local en la barra superior'
      : cost.isMissing
        ? 'Sin costo registrado aún'
        : undefined

  return (
    <section className="product-price-section" aria-labelledby="product-price-title">
      <div className="product-price-heading">
        <div>
          <h3 id="product-price-title">Precio de venta</h3>
          <p>
            {localName
              ? `Costo promedio en ${localName}`
              : localId === 'all'
                ? 'Selecciona un local en la barra superior'
                : 'Costo promedio del local seleccionado'}
          </p>
        </div>
      </div>
      <div className="users-form-grid product-price-grid">
        <div className="users-form-field">
          <span>Costo promedio</span>
          {cost.isLoading ? (
            <span className="product-cost-skeleton" role="status" aria-label="Consultando costo promedio" />
          ) : cost.data ? (
            <output className="product-cost-value">{formatCurrency(cost.data.averageCost)}</output>
          ) : (
            <output className={`product-cost-value${costMessage ? ' is-muted' : ''}`}>
              {costMessage ?? 'Costo no disponible'}
            </output>
          )}
          {cost.error && (
            <span className="product-cost-error" role="alert">
              {cost.error}
              <button type="button" onClick={cost.retry} disabled={isSaving}>Reintentar</button>
            </span>
          )}
          {cost.data && <small className="users-field-help">Calculado con las entradas del local.</small>}
        </div>

        <label className="users-form-field">
          <span>Margen %</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            value={margin ?? ''}
            aria-invalid={Boolean(marginError)}
            aria-describedby={marginError ? 'product-margin-error' : undefined}
            onChange={(event) => onMarginChange(event.target.value)}
            placeholder="Ej. 120"
            disabled={isSaving}
          />
          {marginError && <small className="users-field-error" id="product-margin-error">{marginError}</small>}
        </label>

        <label className="users-form-field">
          <span>Precio final de venta</span>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            value={salePrice ?? ''}
            aria-invalid={Boolean(salePriceError)}
            aria-describedby={salePriceError ? 'product-sale-price-error' : undefined}
            onChange={(event) => onSalePriceChange(event.target.value)}
            placeholder="Vacío = pendiente"
            disabled={isSaving}
          />
          {salePriceError && <small className="users-field-error" id="product-sale-price-error">{salePriceError}</small>}
        </label>
      </div>

      <div className="product-suggested-price">
        <p aria-live="polite">
          Precio sugerido: <strong>{suggestedPrice === null ? 'No disponible' : formatCurrency(suggestedPrice)}</strong>
        </p>
        <button
          type="button"
          className="product-use-suggested"
          onClick={() => suggestedPrice !== null && onUseSuggested(suggestedPrice)}
          disabled={isSaving || suggestedPrice === null || cost.isLoading || Boolean(cost.error)}
        >
          Usar precio sugerido
        </button>
      </div>
    </section>
  )
}
