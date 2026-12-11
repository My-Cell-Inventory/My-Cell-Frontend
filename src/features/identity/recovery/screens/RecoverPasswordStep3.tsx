import {
  ButtonPrimary,
  ErrorMessage,
  InputPassword,
  Spinner,
} from '../../components/LoginComponents'
import { PasswordRequirementsChecklist } from '../components/PasswordRequirementsChecklist'
import { useNewPassword } from '../hooks/useNewPassword'

interface RecoverPasswordStep3Props {
  email: string
  code: string
  onSuccess: () => void
  onBackToCode: () => void
  onCodeExpired: () => void
}

export function RecoverPasswordStep3({
  email,
  code,
  onSuccess,
  onBackToCode,
  onCodeExpired,
}: RecoverPasswordStep3Props) {
  const {
    password,
    setPassword,
    confirmPassword,
    setConfirmPassword,
    showPassword,
    setShowPassword,
    showConfirmation,
    setShowConfirmation,
    requirements,
    isValidPassword,
    passwordsMatch,
    isSubmitting,
    error,
    submit,
  } = useNewPassword({ email, code, onSuccess, onCodeExpired })
  const confirmationError = confirmPassword && !passwordsMatch
    ? 'Las contraseñas no coinciden.'
    : ''

  return (
    <section className="recovery-password-step" aria-labelledby="new-password-title">
      <button
        className="recovery-back-link"
        type="button"
        onClick={onBackToCode}
        disabled={isSubmitting}
      >
        <span aria-hidden="true">←</span> Volver al código
      </button>
      <header className="login-heading">
        <p className="login-eyebrow">RECUPERACIÓN DE CUENTA · PASO 3</p>
        <h2 id="new-password-title">Define tu nueva contraseña</h2>
        <p>Usa entre 8 y 15 caracteres, con mayúscula, minúscula y número.</p>
      </header>
      <form className="login-form recovery-form" onSubmit={submit} noValidate>
        <InputPassword
          id="new-password"
          label="Nueva contraseña"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Ingresa tu nueva contraseña"
          autoComplete="new-password"
          required
          visible={showPassword}
          onToggleVisibility={() => setShowPassword((visible) => !visible)}
          disabled={isSubmitting}
        />
        <PasswordRequirementsChecklist requirements={requirements} />
        <InputPassword
          id="confirm-new-password"
          label="Confirmar contraseña"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          placeholder="Confirma tu nueva contraseña"
          autoComplete="new-password"
          required
          error={confirmationError}
          visible={showConfirmation}
          onToggleVisibility={() => setShowConfirmation((visible) => !visible)}
          disabled={isSubmitting}
        />
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <ButtonPrimary
          disabled={!isValidPassword || !passwordsMatch || isSubmitting}
        >
          {isSubmitting
            ? <><Spinner label="Guardando contraseña" />Guardando...</>
            : 'Guardar contraseña'}
        </ButtonPrimary>
      </form>
      <p className="session-note">
        <span aria-hidden="true">◈</span>
        Al guardar, podrás iniciar sesión con tu nueva contraseña.
      </p>
    </section>
  )
}
