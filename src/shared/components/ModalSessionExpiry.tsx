interface ModalSessionExpiryProps {
  secondsRemaining: number
  onExtend: () => void
  onLogout: () => void
  isLoggingOut: boolean
  isExtending: boolean
  extendError: string
}

function CountdownTimer({ secondsRemaining }: { secondsRemaining: number }) {
  const minutes = Math.floor(secondsRemaining / 60)
  const seconds = secondsRemaining % 60

  return (
    <span className="session-countdown" aria-live="polite">
      {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
    </span>
  )
}

export function ModalSessionExpiry({
  secondsRemaining,
  onExtend,
  onLogout,
  isLoggingOut,
  isExtending,
  extendError,
}: ModalSessionExpiryProps) {
  return (
    <div className="session-modal-backdrop">
      <section
        className="session-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-expiry-title"
        aria-describedby="session-expiry-description"
      >
        <div className="session-modal-icon" aria-hidden="true">◷</div>
        <p className="eyebrow">SESIÓN INACTIVA</p>
        <h2 id="session-expiry-title">¿Aún estás ahí?</h2>
        <p id="session-expiry-description">
          Cerraremos tu sesión por seguridad. Puedes extenderla para seguir trabajando.
        </p>
        <CountdownTimer secondsRemaining={secondsRemaining} />
        <div className="session-modal-actions">
          <button
            className="button-primary"
            type="button"
            onClick={onExtend}
            disabled={isLoggingOut || isExtending}
          >
            {isExtending ? 'Renovando sesión...' : 'Extender sesión'}
          </button>
          <button
            className="button-secondary"
            type="button"
            onClick={onLogout}
            disabled={isLoggingOut}
          >
            {isLoggingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
          </button>
        </div>
        {extendError && <p className="form-error" role="alert">{extendError}</p>}
        <p className="session-modal-note">
          La sesión se extenderá cuando el servidor confirme la renovación.
        </p>
      </section>
    </div>
  )
}
