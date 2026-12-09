import { useState } from 'react'
import { ButtonPrimary, LoginCard, Spinner } from '../../components/LoginComponents'
import { ThemeToggleButton } from '../../../../shared/components/ThemeToggleButton'
import { InputEmail } from '../components/InputEmail'
import { useRecoverPassword } from '../hooks/useRecoverPassword'
import { RecoverPasswordStep2 } from './RecoverPasswordStep2'
import { RecoverPasswordStep3 } from './RecoverPasswordStep3'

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
    resendCode,
    returnToEmailStep,
    clearRecoveryFlow,
    returnToCodeStep,
    continueToPasswordStep,
  } = useRecoverPassword()
  const [verifiedCode, setVerifiedCode] = useState('')
  const [isCodeExpired, setIsCodeExpired] = useState(false)

  const goBackToLogin = () => {
    returnToEmailStep()
    setVerifiedCode('')
    setIsCodeExpired(false)
    onBackToLogin()
  }

  const goBackToEmailStep = () => {
    returnToEmailStep()
    setVerifiedCode('')
    setIsCodeExpired(false)
  }

  const handleCodeVerified = (code: string) => {
    setVerifiedCode(code)
    setIsCodeExpired(false)
    continueToPasswordStep()
  }

  const handleCodeResend = async () => {
    const sent = await resendCode()
    if (sent) setIsCodeExpired(false)
    return sent
  }

  const handleCodeExpired = () => {
    setIsCodeExpired(true)
    returnToCodeStep()
  }

  const handlePasswordUpdated = () => {
    clearRecoveryFlow()
    setVerifiedCode('')
    setIsCodeExpired(false)
    onBackToLogin()
  }

  return (
    <LoginCard>
      <div className="login-card-tools">
        <ThemeToggleButton />
      </div>
      {step === 'request' && (
        <>
          <button
            className="recovery-back-link"
            type="button"
            onClick={goBackToLogin}
            disabled={isSubmitting}
          >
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
      )}
      {step === 'code' && (
        <RecoverPasswordStep2
          email={email}
          genericResponse={genericResponse}
          demoCode={demoCode}
          isResending={isSubmitting}
          initiallyExpired={isCodeExpired}
          onVerified={handleCodeVerified}
          onResendCode={handleCodeResend}
          onBackToEmail={goBackToEmailStep}
          onBackToLogin={goBackToLogin}
        />
      )}
      {step === 'password' && (
        <RecoverPasswordStep3
          email={email}
          code={verifiedCode}
          onSuccess={handlePasswordUpdated}
          onBackToCode={returnToCodeStep}
          onCodeExpired={handleCodeExpired}
        />
      )}
    </LoginCard>
  )
}
