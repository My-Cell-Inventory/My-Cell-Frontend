import type { ToastVariant } from './toast-context'

interface ToastProps {
  message: string
  variant?: ToastVariant
  onDismiss?: () => void
}

export function Toast({ message, variant = 'error', onDismiss }: ToastProps) {
  return (
    <div
      className={`toast toast-${variant}`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <span className="toast-icon" aria-hidden="true">
        {variant === 'success' ? '✓' : '!'}
      </span>
      <span className="toast-message">{message}</span>
      {onDismiss && (
        <button
          className="toast-dismiss"
          type="button"
          aria-label="Cerrar notificación"
          onClick={onDismiss}
        >
          ×
        </button>
      )}
    </div>
  )
}

export function ToastError(props: Omit<ToastProps, 'variant'>) {
  return <Toast {...props} variant="error" />
}

export function ToastSuccess(props: Omit<ToastProps, 'variant'>) {
  return <Toast {...props} variant="success" />
}
