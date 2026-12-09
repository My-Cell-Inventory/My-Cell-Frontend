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
          autoComplete="username"
          inputMode="numeric"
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
  inputRef?: Ref<HTMLInputElement>
  visible: boolean
  onToggleVisibility: () => void
}

export function InputPassword({
  error,
  inputRef,
  visible,
  onToggleVisibility,
  ...props
}: InputPasswordProps) {
  return (
    <div className="form-field">
      <label htmlFor="password">Contraseña</label>
      <div className={`input-shell${error ? ' has-error' : ''}`}>
        <span className="input-icon lock-icon" aria-hidden="true">●</span>
        <input
          {...props}
          ref={inputRef}
          id="password"
          type={visible ? 'text' : 'password'}
          autoComplete="current-password"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'password-error' : undefined}
        />
        <button
          className="password-visibility"
          type="button"
          onClick={onToggleVisibility}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={visible}
        >
          {visible ? 'Ocultar' : 'Ver'}
        </button>
      </div>
      {error && <ErrorMessage id="password-error">{error}</ErrorMessage>}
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

export function Spinner() {
  return <span className="spinner" role="status" aria-label="Ingresando" />
}

interface ErrorMessageProps {
  children: ReactNode
  id?: string
}

export function ErrorMessage({ children, id }: ErrorMessageProps) {
  return <p className="error-message" id={id} role="alert">{children}</p>
}

interface ToastProps {
  message: string
  variant?: 'success' | 'error'
}

export function Toast({ message, variant = 'error' }: ToastProps) {
  return (
    <div className={`toast toast-${variant}`} role="status">
      <span aria-hidden="true">{variant === 'success' ? '✓' : '!'}</span>
      {message}
    </div>
  )
}
