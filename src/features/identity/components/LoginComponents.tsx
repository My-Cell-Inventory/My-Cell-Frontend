import type { InputHTMLAttributes, ReactNode, Ref } from 'react'

interface LoginCardProps {
  children: ReactNode
}

export function LoginCard({ children }: LoginCardProps) {
  return <section className="login-card">{children}</section>
}

interface InputDocumentoProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: string
}

export function InputDocumento({ error, ...props }: InputDocumentoProps) {
  return (
    <div className="form-field">
      <label htmlFor="document-number">Número de documento</label>
      <div className={`input-shell${error ? ' has-error' : ''}`}>
        <span className="input-icon" aria-hidden="true">▤</span>
        <input
          {...props}
          id="document-number"
          type="text"
          autoComplete="username"
          inputMode="numeric"
          pattern="[0-9]*"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'document-number-error' : undefined}
        />
      </div>
      {error && <ErrorMessage id="document-number-error">{error}</ErrorMessage>}
    </div>
  )
}

interface InputPasswordProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: string
  id?: string
  label?: string
  inputRef?: Ref<HTMLInputElement>
  visible: boolean
  onToggleVisibility: () => void
}

export function InputPassword({
  error,
  id = 'password',
  label = 'Contraseña',
  autoComplete = 'current-password',
  disabled = false,
  inputRef,
  visible,
  onToggleVisibility,
  ...props
}: InputPasswordProps) {
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <div className={`input-shell${error ? ' has-error' : ''}`}>
        <span className="input-icon lock-icon" aria-hidden="true">●</span>
        <input
          {...props}
          ref={inputRef}
          disabled={disabled}
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <button
          className="password-visibility"
          type="button"
          disabled={disabled}
          onClick={onToggleVisibility}
          aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${label.toLowerCase()}`}
          aria-pressed={visible}
        >
          {visible ? 'Ocultar' : 'Ver'}
        </button>
      </div>
      {error && <ErrorMessage id={`${id}-error`}>{error}</ErrorMessage>}
    </div>
  )
}

interface ButtonPrimaryProps {
  children: ReactNode
  disabled?: boolean
}

export function ButtonPrimary({ children, disabled }: ButtonPrimaryProps) {
  return (
    <button className="button-primary" type="submit" disabled={disabled}>
      {children}
    </button>
  )
}

export function Spinner({ label = 'Cargando' }: { label?: string }) {
  return <span className="spinner" role="status" aria-label={label} />
}

interface ErrorMessageProps {
  children: ReactNode
  id?: string
}

export function ErrorMessage({ children, id }: ErrorMessageProps) {
  return <p className="error-message" id={id} role="alert">{children}</p>
}

export { Toast } from '../../../shared/ui/toast/Toast'
