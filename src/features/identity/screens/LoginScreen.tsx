import { useState } from 'react'
import { useLoginScreen } from '../hooks/useLoginScreen'

export function LoginScreen() {
  const {
    documentNumber,
    setDocumentNumber,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    isSubmitting,
    error,
    fieldErrors,
    submit,
    submitDemo,
  } = useLoginScreen()
  const [sessionMessage] = useState(() =>
    sessionStorage.getItem('mycell_session_expired') === 'true'
      ? 'Tu sesión venció por inactividad.'
      : '',
  )
  const demoEnabled = import.meta.env.VITE_DEMO_AUTH !== 'false'

  return (
    <main className="auth-shell">
      <section className="auth-brand" aria-label="Presentacion de MY CELL">
        <img className="auth-logo" src="/mycell-logo.svg" alt="MY CELL Tecnología" />
        <div className="auth-brand-copy">
          <h1>Tu mercancía, ventas y caja, local por local.</h1>
          <p>Sistema de inventario de MY CELL Tecnología. Controla lo que entra y sale y conoce tus ganancias y pérdidas.</p>
          <ul className="auth-benefits">
            <li><span aria-hidden="true">✓</span>Stock calculado automáticamente con cada carga y venta</li>
            <li><span aria-hidden="true">✓</span>Cierre de caja diario con alertas de diferencia</li>
            <li><span aria-hidden="true">✓</span>Cambios, garantías y dañados con responsable</li>
          </ul>
        </div>
      </section>

      <section className="auth-form-area">
        <div className="auth-card">
          <div className="mobile-brand">
            <img className="auth-logo" src="/mycell-logo.svg" alt="MY CELL Tecnología" />
          </div>
          <h2>Inicia sesión</h2>
          <p className="auth-description">Ingresa con tu número de documento y contraseña.</p>

          {sessionMessage && <div className="form-alert info" role="status">{sessionMessage}</div>}
          {error && <div className="form-alert error" role="alert">{error}</div>}

          <form onSubmit={submit} className="auth-form" noValidate>
            <label htmlFor="document-number">
              Número de documento
              <div className={`input-with-icon${fieldErrors.documentNumber ? ' has-error' : ''}`}>
                <span aria-hidden="true">ID</span>
                <input
                  id="document-number"
                  name="documentNumber"
                  inputMode="numeric"
                  autoComplete="username"
                  placeholder="Ej. 52123456"
                  value={documentNumber}
                  onChange={(event) => setDocumentNumber(event.target.value)}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(fieldErrors.documentNumber)}
                  aria-describedby={fieldErrors.documentNumber ? 'document-number-error' : undefined}
                />
              </div>
              {fieldErrors.documentNumber && <span className="field-error" id="document-number-error">{fieldErrors.documentNumber}</span>}
            </label>

            <label htmlFor="password">
              Contraseña
              <div className={`input-with-icon${fieldErrors.password ? ' has-error' : ''}`}>
                <span aria-hidden="true">●</span>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                />
                <button
                  className="password-toggle"
                  type="button"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
              {fieldErrors.password && <span className="field-error" id="password-error">{fieldErrors.password}</span>}
            </label>

            <button className="primary-button login-button" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Ingresando...' : 'Ingresar'}
            </button>
          </form>

          {demoEnabled && (
            <div className="demo-panel">
              <p>Cuentas de demostración</p>
              <button type="button" onClick={() => submitDemo('DUEÑO_PRINCIPAL', '52123456')}>Dueño Principal <small>52123456</small></button>
              <button type="button" onClick={() => submitDemo('DUEÑO_SECUNDARIO', '1020304050')}>Dueño secundario <small>1020304050</small></button>
              <button type="button" onClick={() => submitDemo('ENCARGADO', '1032456789')}>Encargado <small>1032456789</small></button>
              <span>Contraseña de demostración: demo1234</span>
            </div>
          )}

          <p className="session-note">La sesión se cierra automáticamente por inactividad.</p>
        </div>
      </section>
    </main>
  )
}
