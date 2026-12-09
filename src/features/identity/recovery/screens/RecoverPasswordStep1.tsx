import { useState } from 'react'
import {
  ButtonPrimary,
  LoginCard,
  Spinner,
} from '../../components/LoginComponents'
import { ThemeToggleButton } from '../../../../shared/components/ThemeToggleButton'
import { InputEmail } from '../components/InputEmail'
import { useRecoverPassword } from '../hooks/useRecoverPassword'

interface RecoverPasswordStep1Props {
  onBackToLogin: () => void
}

export function RecoverPasswordStep1({ onBackToLogin }: RecoverPasswordStep1Props) {
  const {
    email,
    setEmail,
    emailError,
    isSubmitting,
    step,
    demoCode,
    genericResponse,
    requestCode,
    returnToEmailStep,
  } = useRecoverPassword()
  const [verificationCode, setVerificationCode] = useState('')

  const goBackToLogin = () => {
    returnToEmailStep()
    setVerificationCode('')
    onBackToLogin()
  }

  const goBackToEmailStep = () => {
    returnToEmailStep()
    setVerificationCode('')
  }

  return (
    <LoginCard>
      <div className="login-card-tools">
        <ThemeToggleButton />
      </div>
      {step === 'request' ? (
        <>
          <button className="recovery-back-link" type="button" onClick={goBackToLogin}>
            <span aria-hidden="true">←</span> Volver
          </button>
          <header className="login-heading">
            <p className="login-eyebrow">RECUPERACIÓN DE CUENTA · PASO 1</p>
            <h2>Recupera tu contraseña</h2>
            <p>Escribe el correo registrado. Te enviaremos un código de 6 dígitos.</p>
          </header>
          <form className="login-form recovery-form" onSubmit={requestCode} noValidate>
            <InputEmail
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="laura.gomez@mycell.co"
              error={emailError}
              disabled={isSubmitting}
              required
            />
            <ButtonPrimary disabled={isSubmitting}>
              {isSubmitting
                ? <><Spinner label="Enviando código" />Enviando...</>
                : <><span aria-hidden="true">➤</span>Enviar código</>}
            </ButtonPrimary>
          </form>
          <p className="session-note">
            <span aria-hidden="true">◈</span>
            Si el correo está registrado, recibirás instrucciones para continuar.
          </p>
        </>
      ) : (
        <section className="recovery-code-step" aria-labelledby="recovery-code-title">
          <button
            className="recovery-back-link"
            type="button"
            onClick={goBackToEmailStep}
          >
            <span aria-hidden="true">←</span> Cambiar correo
          </button>
          <header className="login-heading">
            <p className="login-eyebrow">RECUPERACIÓN DE CUENTA · PASO 2</p>
            <h2 id="recovery-code-title">Valida tu código</h2>
            <p>{genericResponse}</p>
          </header>
          <div className="form-field">
            <label htmlFor="recovery-code">Código de verificación</label>
            <div className="input-shell">
              <span className="input-icon" aria-hidden="true">#</span>
              <input
                id="recovery-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="000000"
                value={verificationCode}
                onChange={(event) => setVerificationCode(
                  event.target.value.replace(/\D/g, '').slice(0, 6),
                )}
                autoComplete="one-time-code"
                aria-label="Código de verificación de seis dígitos"
              />
            </div>
          </div>
          {demoCode && (
            <div className="recovery-demo-code" role="status">
              <span>CÓDIGO DEMO · VÁLIDO POR 10 MINUTOS</span>
              <strong>{demoCode}</strong>
            </div>
          )}
          <p className="session-note recovery-code-note">
            Si no recibes el mensaje, revisa la bandeja de entrada y la carpeta de correo no deseado.
          </p>
          <button
            className="forgot-password-link recovery-return-link"
            type="button"
            onClick={goBackToLogin}
          >
            Volver al inicio de sesión
          </button>
        </section>
      )}
    </LoginCard>
  )
}
