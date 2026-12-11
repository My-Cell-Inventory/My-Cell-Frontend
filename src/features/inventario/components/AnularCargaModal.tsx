import { useState, type FormEvent } from 'react'
import type { ManualLoadRecord } from '../types'

interface AnularCargaModalProps {
  load: ManualLoadRecord
  isSubmitting: boolean
  onClose: () => void
  onConfirm: (load: ManualLoadRecord, reason: string) => void
}

export function AnularCargaModal({
  load,
  isSubmitting,
  onClose,
  onConfirm,
}: AnularCargaModalProps) {
  const [reason, setReason] = useState('')
  const normalizedReason = reason.trim()

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!normalizedReason || isSubmitting) return
    onConfirm(load, normalizedReason)
  }

  return (
    <div
      className="users-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose()
      }}
    >
      <section
        className="users-dialog anular-carga-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="anular-carga-title"
      >
        <header className="users-dialog-header">
          <div>
            <h2 id="anular-carga-title">Anular carga</h2>
            <p>{load.documentNumber || 'Sin número'} · {load.supplierName}</p>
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
        <form className="users-dialog-form anular-carga-form" onSubmit={handleSubmit}>
          <p className="users-dialog-intro">
            La carga se conservará en el historial con estado anulada. Indica el motivo para continuar.
          </p>
          <label className="users-form-field" htmlFor="anular-carga-motivo">
            Motivo de anulación
            <textarea
              id="anular-carga-motivo"
              name="motivo"
              rows={4}
              required
              value={reason}
              disabled={isSubmitting}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Describe por qué se anula esta carga"
            />
          </label>
          <footer className="users-dialog-actions">
            <button
              className="button-secondary"
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Volver
            </button>
            <button
              className="button-danger"
              type="submit"
              disabled={!normalizedReason || isSubmitting}
            >
              {isSubmitting && <span className="spinner" aria-hidden="true" />}
              {isSubmitting ? 'Anulando...' : 'Anular carga'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
