import type { InputHTMLAttributes } from 'react'
import { ErrorMessage } from '../../components/LoginComponents'

interface InputEmailProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: string
}

export function InputEmail({ error, ...props }: InputEmailProps) {
  return (
    <div className="form-field">
      <label htmlFor="recovery-email">Correo electrónico</label>
      <div className={`input-shell${error ? ' has-error' : ''}`}>
        <span className="input-icon" aria-hidden="true">@</span>
        <input
          {...props}
          id="recovery-email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'recovery-email-error' : undefined}
        />
      </div>
      {error && <ErrorMessage id="recovery-email-error">{error}</ErrorMessage>}
    </div>
  )
}
