import { useState, type FormEvent } from 'react'
import type { SaleRecord, SaleField } from '../types'

interface AnularVentaModalProps {
  sale: SaleRecord
  isSubmitting: boolean
  error: string
  fieldErrors: Partial<Record<SaleField, string>>
  onClose: () => void
  onConfirm: (sale: SaleRecord, reason: string) => void
  onClearErrors: () => void
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

export function AnularVentaModal({
  sale,
  isSubmitting,
  error,
  fieldErrors,
  onClose,
  onConfirm,
  onClearErrors,
}: AnularVentaModalProps) {
  const [reason, setReason] = useState('')
  const normalizedReason = reason.trim()
  const reasonError = fieldErrors.cancellationReason

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (normalizedReason.length < 5 || isSubmitting) return
    onConfirm(sale, normalizedReason)
  }

  return (
    <div
      className="users-dialog-backdrop sales-cancel-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose()
      }}
    >
      <section
        className="users-dialog sales-cancel-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sales-cancel-title"
      >
        <header className="users-dialog-header">
          <div>
            <h2 id="sales-cancel-title">Anular venta #{sale.saleNumber}</h2>
            <p>{sale.localName || 'Local'} · {formatCurrency(sale.total)}</p>
          </div>
          <button
            className="users-dialog-close"
            type="button"
            aria-label="Cerrar modal de anulación"
            disabled={isSubmitting}
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <form className="users-dialog-form sales-cancel-form" onSubmit={handleSubmit} noValidate>
          <p className="users-dialog-intro">
            Se devolverá el stock al local y se descontará {formatCurrency(sale.total)} de los ingresos por {sale.paymentMethodName}.
          </p>
          <label className="users-form-field" htmlFor="sales-cancel-reason">
            Motivo de anulación
            <textarea
              id="sales-cancel-reason"
              name="motivo"
              rows={4}
              required
              minLength={5}
              maxLength={500}
              value={reason}
              disabled={isSubmitting}
              aria-invalid={Boolean(reasonError)}
              aria-describedby={reasonError ? 'sales-cancel-reason-error' : 'sales-cancel-reason-help'}
              onChange={(event) => {
                setReason(event.target.value)
                onClearErrors()
              }}
              placeholder="Ej. Se registró el producto equivocado"
            />
            {reasonError
              ? <small id="sales-cancel-reason-error" className="form-error">{reasonError}</small>
              : <small id="sales-cancel-reason-help">Escribe al menos 5 caracteres.</small>}
          </label>
          {error && <p className="form-error sales-cancel-error" role="alert">{error}</p>}
          <footer className="users-dialog-actions">
            <button
              className="button-secondary"
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancelar
            </button>
            <button
              className="button-danger"
              type="submit"
              disabled={normalizedReason.length < 5 || isSubmitting}
            >
              {isSubmitting && <span className="spinner" aria-hidden="true" />}
              {isSubmitting ? 'Anulando…' : 'Anular venta'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
