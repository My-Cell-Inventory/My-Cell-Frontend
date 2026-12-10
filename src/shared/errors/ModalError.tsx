interface ModalErrorProps {
  onRetry: () => void
}

export function ModalError({ onRetry }: ModalErrorProps) {
  return (
    <div className="error-boundary-backdrop">
      <section
        className="error-boundary-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="app-error-title"
        aria-describedby="app-error-description"
      >
        <span className="error-boundary-icon" aria-hidden="true">!</span>
        <p className="eyebrow">MY CELL · ERROR</p>
        <h1 id="app-error-title">Ocurrió un error inesperado</h1>
        <p id="app-error-description">
          La aplicación encontró un problema. Intenta cargarla de nuevo.
        </p>
        <button className="button-primary" type="button" onClick={onRetry}>
          Volver a intentar
        </button>
      </section>
    </div>
  )
}
