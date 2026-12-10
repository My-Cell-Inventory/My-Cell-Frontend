import { useEffect, useRef, useState } from 'react'
import {
  ButtonPrimary,
  ErrorMessage,
  Spinner,
} from '../../components/LoginComponents'
import { OtpInput } from '../components/OtpInput'
import { useVerifyCode } from '../hooks/useVerifyCode'

interface RecoverPasswordStep2Props {
  email: string
  genericResponse: string
  demoCode?: string
  isResending: boolean
  initiallyExpired: boolean
  onVerified: (code: string) => void
  onResendCode: () => Promise<boolean>
  onBackToEmail: () => void
  onBackToLogin: () => void
}

export function RecoverPasswordStep2({
  email,
  genericResponse,
  demoCode,
  isResending,
  initiallyExpired,
  onVerified,
  onResendCode,
  onBackToEmail,
  onBackToLogin,
}: RecoverPasswordStep2Props) {
  const firstInputRef = useRef<HTMLInputElement>(null)
  const [isRequestingAgain, setIsRequestingAgain] = useState(false)
  const {
    digits,
    updateDigits,
    resetCode,
    error,
    isExpired,
    isComplete,
    isSubmitting,
    verifyCode,
  } = useVerifyCode({ email, onVerified, initiallyExpired })

  useEffect(() => {
    firstInputRef.current?.focus()
  }, [])

  useEffect(() => {
    if (error) firstInputRef.current?.focus()
  }, [error])

  const resendCode = async () => {
    setIsRequestingAgain(true)
    try {
      if (await onResendCode()) resetCode()
    } finally {
      setIsRequestingAgain(false)
    }
  }

  return (
    <section className="recovery-code-step" aria-labelledby="recovery-code-title">
      <button
        className="recovery-back-link"
        type="button"
        onClick={onBackToEmail}
        disabled={isSubmitting || isResending || isRequestingAgain}
      >
        <span aria-hidden="true">←</span> Cambiar correo
      </button>
      <header className="login-heading">
        <p className="login-eyebrow">RECUPERACIÓN DE CUENTA · PASO 2</p>
        <h2 id="recovery-code-title">Valida tu código</h2>
        <p>{genericResponse}</p>
      </header>
      <form className="login-form recovery-form" onSubmit={verifyCode} noValidate>
        <div className="form-field">
          <label id="recovery-code-label">Código de verificación</label>
          <OtpInput
            value={digits}
            onChange={updateDigits}
            firstInputRef={firstInputRef}
            labelledBy="recovery-code-label"
            error={error}
            disabled={isSubmitting || isResending || isRequestingAgain}
          />
          {error && <ErrorMessage id="recovery-code-error">{error}</ErrorMessage>}
        </div>
        {demoCode && (
          <div className="recovery-demo-code" role="status">
            <span>CÓDIGO DEMO · VÁLIDO POR 10 MINUTOS</span>
            <strong>{demoCode}</strong>
          </div>
        )}
        <ButtonPrimary
          disabled={!isComplete || isSubmitting || isResending || isRequestingAgain}
        >
          {isSubmitting
            ? <><Spinner label="Validando código" />Validando...</>
            : 'Validar código'}
        </ButtonPrimary>
      </form>
      {isExpired && (
        <button
          className="forgot-password-link recovery-return-link"
          type="button"
          onClick={resendCode}
          disabled={isResending || isRequestingAgain || isSubmitting}
        >
          {isResending || isRequestingAgain
            ? <><Spinner label="Solicitando un código nuevo" />Reenviando...</>
            : 'Reenviar código'}
        </button>
      )}
      <p className="session-note recovery-code-note">
        Si no recibes el mensaje, revisa la bandeja de entrada y la carpeta de correo no deseado.
      </p>
      <button
        className="forgot-password-link recovery-return-link"
        type="button"
        onClick={onBackToLogin}
        disabled={isSubmitting || isResending || isRequestingAgain}
      >
        Volver al inicio de sesión
      </button>
    </section>
  )
}
