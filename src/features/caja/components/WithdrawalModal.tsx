import { useState, type FormEvent } from 'react'
import type { PaymentMethodRecord } from '../../ventas/types'
import type {
  WithdrawalField,
  WithdrawalMetadata,
  WithdrawalRequest,
} from '../types'

interface WithdrawalModalProps {
  localId: string
  localName: string
  availableCash: number
  actorLabel: string
  paymentMethods: PaymentMethodRecord[]
  isLoadingPaymentMethods: boolean
  paymentMethodsError: string
  isSubmitting: boolean
  error: string
  fieldErrors: Partial<Record<WithdrawalField, string>>
  onRetryPaymentMethods: () => void
  onClose: () => void
  onSubmit: (request: WithdrawalRequest, metadata: WithdrawalMetadata) => void
  onClearErrors: () => void
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

export function WithdrawalModal({
  localId,
  localName,
  availableCash,
  actorLabel,
  paymentMethods,
  isLoadingPaymentMethods,
  paymentMethodsError,
  isSubmitting,
  error,
  fieldErrors,
  onRetryPaymentMethods,
  onClose,
  onSubmit,
  onClearErrors,
}: WithdrawalModalProps) {
  const [amount, setAmount] = useState('')
  const [paymentMethodId, setPaymentMethodId] = useState(
    paymentMethods.find((method) => method.name === 'Efectivo')?.id ?? '',
  )
  const [description, setDescription] = useState('')
  const activePaymentMethodId = paymentMethodId
    || paymentMethods.find((method) => method.name === 'Efectivo')?.id
    || ''
  const selectedPaymentMethod = paymentMethods.find((method) => method.id === activePaymentMethodId)
  const numericAmount = Number(amount)
  const canSubmit = Number.isFinite(numericAmount)
    && numericAmount > 0
    && Boolean(activePaymentMethodId)
    && !isLoadingPaymentMethods
    && !isSubmitting

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit) return
    onSubmit(
      {
        localId,
        amount: numericAmount,
        paymentMethodId: activePaymentMethodId,
        description: description.trim(),
      },
      {
        paymentMethodName: selectedPaymentMethod?.name ?? '',
        concept: `Retiro del ${actorLabel}${description.trim() ? ` · ${description.trim()}` : ''}`,
      },
    )
  }

  return (
    <div
      className="users-dialog-backdrop cash-withdrawal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose()
      }}
    >
      <section
        className="users-dialog cash-withdrawal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cash-withdrawal-title"
      >
        <header className="users-dialog-header">
          <div>
            <h2 id="cash-withdrawal-title">Registrar retiro de dinero</h2>
            <p>El retiro del {actorLabel} se registra como egreso de la caja de {localName}.</p>
          </div>
          <button
            className="users-dialog-close"
            type="button"
            aria-label="Cerrar registro de retiro"
            disabled={isSubmitting}
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <form className="users-dialog-form cash-withdrawal-form" onSubmit={handleSubmit} noValidate>
          <label className="users-form-field" htmlFor="cash-withdrawal-amount">
            Monto
            <input
              id="cash-withdrawal-amount"
              name="monto"
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              placeholder="$ 0"
              value={amount}
              disabled={isSubmitting}
              aria-invalid={Boolean(fieldErrors.amount)}
              aria-describedby={fieldErrors.amount ? 'cash-withdrawal-amount-error' : 'cash-withdrawal-available'}
              onChange={(event) => {
                setAmount(event.target.value)
                onClearErrors()
              }}
            />
            {fieldErrors.amount
              ? <small id="cash-withdrawal-amount-error" className="form-error">{fieldErrors.amount}</small>
              : <small id="cash-withdrawal-available">Efectivo disponible: {formatCurrency(availableCash)}</small>}
          </label>

          <label className="users-form-field" htmlFor="cash-withdrawal-payment">
            Medio de pago
            <select
              id="cash-withdrawal-payment"
              name="id_medio_pago"
              value={activePaymentMethodId}
              disabled={isSubmitting || isLoadingPaymentMethods}
              aria-invalid={Boolean(fieldErrors.paymentMethodId)}
              onChange={(event) => {
                setPaymentMethodId(event.target.value)
                onClearErrors()
              }}
            >
              <option value="">Selecciona un medio de pago</option>
              {paymentMethods.map((method) => (
                <option key={method.id} value={method.id}>{method.name}</option>
              ))}
            </select>
            {fieldErrors.paymentMethodId && (
              <small className="form-error">{fieldErrors.paymentMethodId}</small>
            )}
            {isLoadingPaymentMethods && <small role="status">Cargando medios de pago…</small>}
            {paymentMethodsError && (
              <span className="cash-withdrawal-payment-error" role="alert">
                {paymentMethodsError}
                <button type="button" onClick={onRetryPaymentMethods}>Reintentar</button>
              </span>
            )}
          </label>

          <label className="users-form-field" htmlFor="cash-withdrawal-description">
            Observación (opcional)
            <input
              id="cash-withdrawal-description"
              name="descripcion"
              type="text"
              maxLength={180}
              placeholder="Ej. Retiro para consignación"
              value={description}
              disabled={isSubmitting}
              aria-invalid={Boolean(fieldErrors.description)}
              onChange={(event) => {
                setDescription(event.target.value)
                onClearErrors()
              }}
            />
            {fieldErrors.description && (
              <small className="form-error">{fieldErrors.description}</small>
            )}
          </label>

          {error && <p className="form-error cash-withdrawal-error" role="alert">{error}</p>}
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
              {isSubmitting ? 'Registrando…' : 'Registrar egreso'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
