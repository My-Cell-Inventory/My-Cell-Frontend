import { useMemo, useState, type FormEvent } from 'react'
import type { ProductRecord } from '../../productos/types'
import type { SaleRecord } from '../../ventas/types'
import type { AfterSalesOperationType } from '../types'

interface AfterSalesOperationModalProps {
  type: AfterSalesOperationType
  sale: SaleRecord
  lineIndex: number
  products: ProductRecord[]
  isLoadingProducts: boolean
  productsError: string
  error: string
  fieldErrors: Partial<Record<'newProductId' | 'returnedCondition' | 'defectDescription', string>>
  isSubmitting: boolean
  onRetryProducts: () => void
  onClose: () => void
  onSubmit: (data: {
    newProductId?: string
    returnedCondition?: 'good' | 'defective'
    defectDescription?: string
    deliverReplacement?: boolean
  }) => void
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

export function AfterSalesOperationModal({
  type,
  sale,
  lineIndex,
  products,
  isLoadingProducts,
  productsError,
  error,
  fieldErrors,
  isSubmitting,
  onRetryProducts,
  onClose,
  onSubmit,
}: AfterSalesOperationModalProps) {
  const line = sale.lines[lineIndex]
  const originalProduct = products.find((product) => (
    (line.productId && product.id === line.productId) || product.name === line.productName
  ))
  const availableProducts = useMemo(() => products.filter((product) => (
    product.status === 'active'
    && product.salePrice !== null
    && (product.stockByLocal?.[sale.localId] ?? 0) > 0
  )), [products, sale.localId])
  const [newProductId, setNewProductId] = useState(
    type === 'Garantía' ? line.productId ?? originalProduct?.id ?? '' : '',
  )
  const [returnedCondition, setReturnedCondition] = useState<'good' | 'defective'>('good')
  const [defectDescription, setDefectDescription] = useState('')
  const [deliverReplacement, setDeliverReplacement] = useState(true)
  const replacement = availableProducts.find((product) => product.id === newProductId)
  const originalPrice = line.unitPrice ?? originalProduct?.salePrice ?? 0
  const difference = type === 'Cambio' && replacement?.salePrice !== null && replacement
    ? replacement.salePrice - originalPrice
    : 0
  const canSubmit = !isLoadingProducts
    && !productsError
    && !isSubmitting
    && (type === 'Cambio'
      ? Boolean(replacement)
        && (returnedCondition !== 'defective' || defectDescription.trim().length >= 4)
      : defectDescription.trim().length >= 4
        && (!deliverReplacement || Boolean(replacement)))

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit) return
    onSubmit({
      ...(newProductId && (type === 'Cambio' || deliverReplacement) ? { newProductId } : {}),
      ...(type === 'Cambio' ? { returnedCondition } : {}),
      ...(type === 'Garantía'
        ? { defectDescription: defectDescription.trim(), deliverReplacement }
        : returnedCondition === 'defective'
          ? { defectDescription: defectDescription.trim() }
          : {}),
    })
  }

  return (
    <div
      className="users-dialog-backdrop after-sales-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose()
      }}
    >
      <section
        className="users-dialog after-sales-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="after-sales-modal-title"
      >
        <header className="users-dialog-header">
          <div>
            <h2 id="after-sales-modal-title">{type} · venta #{sale.saleNumber}</h2>
          </div>
          <button
            className="users-dialog-close"
            type="button"
            aria-label="Cerrar formulario"
            disabled={isSubmitting}
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <form className="users-dialog-form after-sales-modal-form" onSubmit={submit} noValidate>
          <div className="after-sales-returned-product">
            <small>Producto devuelto</small>
            <strong>
              {line.productName}
              {type === 'Cambio' && ` · ${formatCurrency(originalPrice)}`}
            </strong>
          </div>

          {type === 'Cambio' ? (
            <>
              <label className="users-form-field" htmlFor="after-sales-return-condition">
                Estado del producto devuelto
                <select
                  id="after-sales-return-condition"
                  value={returnedCondition}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(fieldErrors.returnedCondition)}
                  onChange={(event) => {
                    if (event.target.value === 'good' || event.target.value === 'defective') {
                      setReturnedCondition(event.target.value)
                    }
                  }}
                >
                  <option value="good">Buen estado · vuelve al stock</option>
                  <option value="defective">Con defecto de fábrica · se registra como garantía</option>
                </select>
              </label>
              <label className="users-form-field" htmlFor="after-sales-new-product">
                Producto nuevo
                <select
                  id="after-sales-new-product"
                  value={newProductId}
                  disabled={isSubmitting || isLoadingProducts || Boolean(productsError)}
                  aria-invalid={Boolean(fieldErrors.newProductId)}
                  onChange={(event) => setNewProductId(event.target.value)}
                >
                  <option value="">Elegir producto…</option>
                  {availableProducts.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} — {formatCurrency(product.salePrice ?? 0)}
                    </option>
                  ))}
                </select>
                {fieldErrors.newProductId && <small className="form-error" role="alert">{fieldErrors.newProductId}</small>}
              </label>
              {replacement && (
                <div className="after-sales-price-difference" aria-live="polite">
                  {difference > 0 ? (
                    <>
                      <strong>El cliente paga {formatCurrency(difference)}</strong>
                      <small>Entra a caja como ingreso en efectivo.</small>
                    </>
                  ) : difference < 0 ? (
                    <>
                      <strong>Se devuelven {formatCurrency(Math.abs(difference))} al cliente</strong>
                      <small>Sale de caja como egreso en efectivo.</small>
                    </>
                  ) : (
                    <strong>Sin diferencia de precio</strong>
                  )}
                </div>
              )}
              {returnedCondition === 'defective' && (
                <>
                  <label className="users-form-field" htmlFor="after-sales-change-defect">
                    Descripción del defecto de fábrica
                    <textarea
                      id="after-sales-change-defect"
                      rows={3}
                      maxLength={500}
                      value={defectDescription}
                      disabled={isSubmitting}
                      aria-invalid={Boolean(fieldErrors.defectDescription)}
                      onChange={(event) => setDefectDescription(event.target.value)}
                      placeholder="Ej. No enciende, no carga, falla de fábrica…"
                    />
                    {fieldErrors.defectDescription && (
                      <small className="form-error" role="alert">{fieldErrors.defectDescription}</small>
                    )}
                  </label>
                  <p className="after-sales-modal-note">
                    El producto no vuelve al stock disponible y queda registrado en garantía.
                  </p>
                </>
              )}
              {fieldErrors.returnedCondition && <p className="form-error" role="alert">{fieldErrors.returnedCondition}</p>}
            </>
          ) : (
            <>
              <label className="users-form-field" htmlFor="after-sales-defect">
                Descripción del defecto de fábrica
                <textarea
                  id="after-sales-defect"
                  rows={3}
                  maxLength={500}
                  value={defectDescription}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(fieldErrors.defectDescription)}
                  onChange={(event) => setDefectDescription(event.target.value)}
                  placeholder="Ej. No enciende, no carga, falla de fábrica…"
                />
                {fieldErrors.defectDescription && (
                  <small className="form-error" role="alert">{fieldErrors.defectDescription}</small>
                )}
              </label>
              <label className="after-sales-replacement-toggle">
                <input
                  type="checkbox"
                  checked={deliverReplacement}
                  disabled={isSubmitting}
                  onChange={(event) => setDeliverReplacement(event.target.checked)}
                />
                <span>
                  <strong>Entregar un producto de reemplazo</strong>
                  <small>Sale del stock sin generar ingreso.</small>
                </span>
              </label>
              {deliverReplacement && (
                <label className="users-form-field" htmlFor="after-sales-warranty-replacement">
                  Producto de reemplazo
                  <select
                    id="after-sales-warranty-replacement"
                    value={newProductId}
                    disabled={isSubmitting || isLoadingProducts || Boolean(productsError)}
                    aria-invalid={Boolean(fieldErrors.newProductId)}
                    onChange={(event) => setNewProductId(event.target.value)}
                  >
                    <option value="">Elegir producto…</option>
                    {availableProducts.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.newProductId && <small className="form-error" role="alert">{fieldErrors.newProductId}</small>}
                </label>
              )}
              <p className="after-sales-modal-note">
                El producto pasa a garantía. El reclamo al proveedor se gestiona fuera del sistema.
              </p>
            </>
          )}

          {isLoadingProducts && <p role="status">Cargando productos disponibles…</p>}
          {productsError && (
            <p className="form-error" role="alert">
              {productsError}{' '}
              <button type="button" className="button-secondary" onClick={onRetryProducts}>
                Reintentar
              </button>
            </p>
          )}
          {type === 'Cambio' && !isLoadingProducts && !productsError && !availableProducts.length && (
            <p className="form-error" role="alert">No hay productos con stock para realizar el cambio.</p>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}

          <footer className="users-dialog-actions">
            <button
              className="button-secondary"
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancelar
            </button>
            <button className="button-primary" type="submit" disabled={!canSubmit}>
              {isSubmitting && <span className="spinner" aria-hidden="true" />}
              {isSubmitting
                ? 'Registrando…'
                : type === 'Cambio'
                  ? 'Registrar cambio'
                  : 'Registrar garantía'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
