import { useState } from 'react'
import { Link } from 'react-router-dom'
import { routes } from '../../../../shared/constants/routes'
import { setSlideDirection } from '../../../../shared/utils/slideTransition'
import { demoAccounts } from '../../../identity'
import { usePasswordRecoveryFlow } from '../hooks/usePasswordRecoveryFlow'

export function PasswordRecoveryScreen() {
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const {
    step,
    email,
    setEmail,
    code,
    setCode,
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    attempts,
    remainingSeconds,
    passwordRequirements,
    error,
    fieldErrors,
    isSubmitting,
    isDemoEnabled,
    demoRecoveryCode,
    requestCode,
    verifyCode,
    savePassword,
    backToEmail,
  } = usePasswordRecoveryFlow()

  const stepIndex = step === 'email' ? 1 : step === 'code' ? 2 : 3
  const remainingTimeLabel = `${String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:${String(remainingSeconds % 60).padStart(2, '0')}`

  return (
    <main className="auth-shell recovery-shell">
      <section className="auth-brand" aria-label="Recuperación de acceso">
        <img className="auth-logo" src="/mycell-logo.png" alt="MY CELL Tecnología" />
        <div className="auth-brand-copy">
          <h1>Recupera el acceso a tu cuenta.</h1>
          <p>Verifica tu correo y crea una nueva contraseña para volver a ingresar de forma segura.</p>
        </div>
      </section>

      <section className="auth-form-area">
        <div className="auth-card recovery-card">
          <div className="mobile-brand">
            <img className="auth-logo" src="/mycell-logo.png" alt="MY CELL Tecnología" />
          </div>
          {step === 'email' && (
            <Link
              className="recovery-back"
              to={routes.auth.login}
              viewTransition
              onClick={() => setSlideDirection('back')}
            >
              ← Volver a iniciar sesión
            </Link>
          )}
          {step !== 'email' && step !== 'success' && (
            <button className="recovery-back recovery-back-button" type="button" onClick={backToEmail}>
              ← Volver a ingresar correo
            </button>
          )}

          {step !== 'success' && (
            <div className="recovery-progress" aria-label={`Paso ${stepIndex} de 3`}>
              {['Correo', 'Código', 'Contraseña'].map((label, index) => (
                <div className={`recovery-progress-step${stepIndex >= index + 1 ? ' active' : ''}`} key={label}>
                  <span>{index + 1}</span>{label}
                </div>
              ))}
            </div>
          )}

          {step === 'email' && (
            <>
              <h2>Recupera tu contraseña</h2>
              <p className="auth-description">Por favor, ingresa el correo electrónico registrado en el sistema. Te enviaremos un código único de 6 dígitos.</p>
              {error && <div className="form-alert error" role="alert">{error}</div>}
              <form className="auth-form recovery-form" onSubmit={requestCode} noValidate>
                <label htmlFor="recovery-email">
                  Correo electrónico
                  <input
                    className={fieldErrors.email ? 'recovery-input has-error' : 'recovery-input'}
                    id="recovery-email"
                    type="email"
                    autoComplete="email"
                    placeholder="nombre@correo.com"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value)
                    }}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'recovery-email-error' : undefined}
                    disabled={isSubmitting}
                  />
                  {fieldErrors.email && <span className="field-error" id="recovery-email-error">{fieldErrors.email}</span>}
                </label>
                <button className="primary-button login-button" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Procesando...' : 'Continuar'}
                </button>
              </form>
            </>
          )}

          {step === 'code' && (
            <>
              <p className="eyebrow">Verificación</p>
              <h2>Ingresa el código</h2>
              <p className="auth-description">Escribe el código de 6 dígitos para continuar.</p>
              {remainingSeconds > 0
                ? <p className="recovery-countdown" aria-live="polite">El código vence en <strong>{remainingTimeLabel}</strong>.</p>
                : <p className="recovery-countdown expired" role="status">El código venció. Reenvía para obtener uno nuevo.</p>}
              {isDemoEnabled && (
                <div className="recovery-demo-note">
                  <strong>Modo demo: no se envió ningún correo.</strong>
                  <span>Código temporal de prueba: <b>{demoRecoveryCode}</b></span>
                  <small>Correos demo: {demoAccounts.map((account) => account.email).join(', ')}</small>
                  <small>Intentos de prueba: {attempts} de 5</small>
                </div>
              )}
              {error && <div className="form-alert error" role="alert">{error}</div>}
              <form className="auth-form recovery-form" onSubmit={verifyCode} noValidate>
                <label htmlFor="recovery-code">
                  Código de verificación
                  <input
                    className={`recovery-input code-input${fieldErrors.code ? ' has-error' : ''}`}
                    id="recovery-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    aria-invalid={Boolean(fieldErrors.code)}
                    aria-describedby={fieldErrors.code ? 'recovery-code-error' : undefined}
                    disabled={isSubmitting}
                  />
                  {fieldErrors.code && <span className="field-error" id="recovery-code-error">{fieldErrors.code}</span>}
                </label>
                <button className="primary-button login-button" type="submit" disabled={isSubmitting || (isDemoEnabled && attempts >= 5)}>
                  {isSubmitting ? 'Verificando...' : 'Verificar código'}
                </button>
              </form>
              <div className="recovery-secondary-actions">
                <button type="button" onClick={() => void requestCode()} disabled={isSubmitting}>Reenviar código</button>
              </div>
            </>
          )}

          {step === 'password' && (
            <>
              <p className="eyebrow">Nueva contraseña</p>
              <h2>Define tu contraseña</h2>
              <p className="auth-description">Cumple estos requisitos para crear tu contraseña:</p>
              {error && <div className="form-alert error" role="alert">{error}</div>}
              <form className="auth-form recovery-form" onSubmit={savePassword} noValidate>
                <label htmlFor="new-password">
                  Nueva contraseña
                  <div className="recovery-password-field">
                    <input
                      className={`recovery-input${fieldErrors.newPassword ? ' has-error' : ''}`}
                      id="new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      maxLength={15}
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      aria-invalid={Boolean(fieldErrors.newPassword)}
                      aria-describedby={fieldErrors.newPassword ? 'new-password-error' : undefined}
                      disabled={isSubmitting}
                    />
                    <button
                      className="recovery-password-toggle"
                      type="button"
                      aria-label={showNewPassword ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'}
                      aria-pressed={showNewPassword}
                      onClick={() => setShowNewPassword(!showNewPassword)}
                    >
                      {showNewPassword ? 'Ocultar' : 'Mostrar'}
                    </button>
                  </div>
                  {fieldErrors.newPassword && <span className="field-error" id="new-password-error">{fieldErrors.newPassword}</span>}
                </label>
                <ul className="password-requirements" aria-label="Requisitos de contraseña" aria-live="polite">
                  <li className={passwordRequirements.length ? 'met' : ''}><span aria-hidden="true">{passwordRequirements.length ? '✓' : '○'}</span> Entre 8 y 15 caracteres</li>
                  <li className={passwordRequirements.uppercase ? 'met' : ''}><span aria-hidden="true">{passwordRequirements.uppercase ? '✓' : '○'}</span> Al menos una mayúscula</li>
                  <li className={passwordRequirements.lowercase ? 'met' : ''}><span aria-hidden="true">{passwordRequirements.lowercase ? '✓' : '○'}</span> Al menos una minúscula</li>
                  <li className={passwordRequirements.number ? 'met' : ''}><span aria-hidden="true">{passwordRequirements.number ? '✓' : '○'}</span> Al menos un número</li>
                </ul>
                <label htmlFor="confirm-password">
                  Confirmar contraseña
                  <div className="recovery-password-field">
                    <input
                      className={`recovery-input${fieldErrors.confirmPassword ? ' has-error' : ''}`}
                      id="confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      maxLength={15}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      aria-invalid={Boolean(fieldErrors.confirmPassword)}
                      aria-describedby={fieldErrors.confirmPassword ? 'confirm-password-error' : undefined}
                      disabled={isSubmitting}
                    />
                    <button
                      className="recovery-password-toggle"
                      type="button"
                      aria-label={showConfirmPassword ? 'Ocultar confirmación de contraseña' : 'Mostrar confirmación de contraseña'}
                      aria-pressed={showConfirmPassword}
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    >
                      {showConfirmPassword ? 'Ocultar' : 'Mostrar'}
                    </button>
                  </div>
                  {fieldErrors.confirmPassword && <span className="field-error" id="confirm-password-error">{fieldErrors.confirmPassword}</span>}
                </label>
                <button className="primary-button login-button" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Guardando...' : 'Guardar contraseña'}
                </button>
              </form>
            </>
          )}

          {step === 'success' && (
            <div className="recovery-success" role="status">
              <span className="recovery-success-mark" aria-hidden="true">✓</span>
              <p className="eyebrow">Proceso completado</p>
              <h2>Contraseña actualizada</h2>
              <p className="auth-description">
                {isDemoEnabled
                  ? 'La contraseña demo se actualizó temporalmente en esta sesión del navegador.'
                  : 'La API confirmó el cambio. Ya puedes iniciar sesión con tu nueva contraseña.'}
              </p>
              <Link
                className="primary-button recovery-login-link"
                to={routes.auth.login}
                viewTransition
                onClick={() => setSlideDirection('back')}
              >
                Volver a iniciar sesión
              </Link>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}
