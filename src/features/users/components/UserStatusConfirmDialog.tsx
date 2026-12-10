import type { ManagedUser } from '../types'

interface UserStatusConfirmDialogProps {
  user: ManagedUser
  isSubmitting: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function UserStatusConfirmDialog({
  user,
  isSubmitting,
  onCancel,
  onConfirm,
}: UserStatusConfirmDialogProps) {
  return (
    <div
      className="users-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onCancel()
      }}
    >
      <section
        className="users-dialog user-status-confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-status-confirm-title"
        aria-describedby="user-status-confirm-description"
      >
        <header className="users-dialog-header">
          <div>
            <p className="eyebrow">MY CELL · USUARIOS</p>
            <h2 id="user-status-confirm-title">Desactivar usuario</h2>
          </div>
          <button
            className="users-dialog-close"
            type="button"
            aria-label="Cerrar confirmación"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            ×
          </button>
        </header>
        <div className="users-dialog-form">
          <p id="user-status-confirm-description" className="users-dialog-intro">
            ¿Seguro que deseas desactivar a <strong>{user.firstName} {user.lastName}</strong>?
            Su registro e historial se conservarán.
          </p>
          <footer className="users-dialog-actions">
            <button
              className="button-secondary"
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              Cancelar
            </button>
            <button
              className="button-danger"
              type="button"
              onClick={onConfirm}
              disabled={isSubmitting}
            >
              {isSubmitting
                ? <><span className="spinner" aria-hidden="true" /> Desactivando…</>
                : 'Sí, desactivar'}
            </button>
          </footer>
        </div>
      </section>
    </div>
  )
}
