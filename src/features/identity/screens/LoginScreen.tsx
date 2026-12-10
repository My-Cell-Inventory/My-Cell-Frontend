import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ButtonPrimary,
  InputDocumento,
  InputPassword,
  LoginCard,
  Spinner,
  Toast,
} from '../components/LoginComponents'
import { useLoginScreen } from '../hooks/useLoginScreen'
import { ThemeToggleButton } from '../../../shared/components/ThemeToggleButton'
import { useAuth } from '../../../shared/hooks/useAuth'
import { RecoverPasswordStep1 } from '../recovery/screens/RecoverPasswordStep1'

const productHighlights = [
  'Stock calculado automáticamente con cada carga y venta',
  'Cierre de caja diario con alertas de diferencia',
  'Cambios, garantías y dañados con responsable',
]

export function LoginScreen() {
  const [isRecoveryOpen, setIsRecoveryOpen] = useState(false)
  const [carouselHeight, setCarouselHeight] = useState<number>()
  const loginSlideRef = useRef<HTMLDivElement>(null)
  const recoverySlideRef = useRef<HTMLDivElement>(null)
  const { logoutNotice, clearLogoutNotice } = useAuth()
  const {
    documentNumber,
    setDocumentNumber,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    isSubmitting,
    error,
    toast,
    fieldErrors,
    passwordInputRef,
    submit,
    chooseDemoAccount,
    demoAccounts,
  } = useLoginScreen()

  useEffect(() => {
    if (!logoutNotice) return
    const timeout = window.setTimeout(clearLogoutNotice, 4000)
    return () => window.clearTimeout(timeout)
  }, [clearLogoutNotice, logoutNotice])

  useLayoutEffect(() => {
    const activeSlide = isRecoveryOpen ? recoverySlideRef.current : loginSlideRef.current
    if (!activeSlide) return

    const updateHeight = () => setCarouselHeight(activeSlide.scrollHeight)
    updateHeight()
    const observer = new ResizeObserver(updateHeight)
    observer.observe(activeSlide)
    return () => observer.disconnect()
  }, [isRecoveryOpen])

  return (
    <main className="login-page">
      {logoutNotice && (
        <Toast message={logoutNotice.message} variant={logoutNotice.variant} />
      )}
      {toast && <Toast message={toast} />}
      <section className="login-intro" aria-label="Información de MY CELL">
        <a className="brand-lockup" href="/" aria-label="MY CELL Tecnología">
          <img src="/mycell-mark.png" alt="" />
          <span className="brand-wordmark">
            <strong>MY CELL</strong>
            <small>TECNOLOGÍA</small>
          </span>
        </a>

        <div className="intro-copy">
          <p className="intro-kicker">INVENTARIO Y OPERACIÓN</p>
          <h1>Tu mercancía,<br />ventas y caja,<br />local por local.</h1>
          <p className="intro-description">
            Sistema de inventario de MY CELL Tecnología. Controla lo que entra
            y sale, y conoce tus ganancias y pérdidas.
          </p>
          <ul className="intro-highlights">
            {productHighlights.map((highlight) => (
              <li key={highlight}>
                <span aria-hidden="true">✓</span>
                {highlight}
              </li>
            ))}
          </ul>
        </div>
        <p className="intro-footer">MY CELL Tecnología · Gestión clara para crecer</p>
      </section>

      <section className="login-panel" aria-label="Acceso al sistema">
        <div
          className="auth-card-carousel"
          style={carouselHeight ? { height: `${carouselHeight}px` } : undefined}
        >
          <div className={`auth-card-track${isRecoveryOpen ? ' is-recovery-open' : ''}`}>
            <div
              ref={loginSlideRef}
              className="auth-card-slide"
              aria-hidden={isRecoveryOpen}
              inert={isRecoveryOpen}
            >
              <LoginCard>
                <div className="login-card-tools">
                  <ThemeToggleButton />
                </div>
                <header className="login-heading">
                  <p className="login-eyebrow">BIENVENIDO DE NUEVO</p>
                  <h2>Inicia sesión</h2>
                  <p>Ingresa con tu número de documento y contraseña.</p>
                </header>

                <form className="login-form" onSubmit={submit} noValidate>
                  <InputDocumento
                    value={documentNumber}
                    onChange={(event) => setDocumentNumber(event.target.value)}
                    placeholder="Ej. 52123456"
                    error={fieldErrors.documentNumber}
                    disabled={isSubmitting}
                  />
                  <InputPassword
                    inputRef={passwordInputRef}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Ingresa tu contraseña"
                    error={fieldErrors.password}
                    visible={showPassword}
                    onToggleVisibility={() => setShowPassword((visible) => !visible)}
                    disabled={isSubmitting}
                  />
                  {error && <p className="form-error" role="alert">{error}</p>}
                  <ButtonPrimary disabled={isSubmitting}>
                    {isSubmitting
                      ? <><Spinner label="Ingresando" />Ingresando...</>
                      : <><span aria-hidden="true">↪</span>Ingresar</>}
                  </ButtonPrimary>
                </form>

                <div className="login-helper-row">
                  <button
                    className="forgot-password-link"
                    type="button"
                    onClick={() => setIsRecoveryOpen(true)}
                    disabled={isSubmitting}
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>

                <section className="demo-accounts" aria-labelledby="demo-heading">
                  <h3 id="demo-heading"><span aria-hidden="true">✦</span> MODO DEMO · CUENTAS DE PRUEBA</h3>
                  <div className="demo-account-list">
                    {demoAccounts.map((account) => (
                      <button
                        className="demo-account"
                        key={account.id}
                        type="button"
                        onClick={() => chooseDemoAccount(account.documentNumber)}
                        disabled={isSubmitting}
                        aria-label={`Usar cuenta ${account.displayRole}, documento ${account.documentNumber}`}
                      >
                        <span>{account.displayRole}</span>
                        <code>{account.documentNumber}</code>
                      </button>
                    ))}
                  </div>
                  <p>Contraseña inicial: <strong>demo1234</strong>. Si ya la cambiaste, usa la nueva.</p>
                </section>

                <p className="session-note">
                  <span aria-hidden="true">◈</span>
                  En esta versión demo, la sesión se conserva en este navegador.
                </p>
              </LoginCard>
            </div>
            <div
              ref={recoverySlideRef}
              className="auth-card-slide"
              aria-hidden={!isRecoveryOpen}
              inert={!isRecoveryOpen}
            >
              <RecoverPasswordStep1 onBackToLogin={() => setIsRecoveryOpen(false)} />
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
