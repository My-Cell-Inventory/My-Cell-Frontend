import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { dashboardPathForRole } from '../constants/routes'
import { routes } from '../constants/routes'

export function AccessDeniedPage() {
  const { user } = useAuth()
  const returnPath = user ? dashboardPathForRole(user.role) : routes.auth.login

  return (
    <main className="access-denied-page">
      <span className="access-denied-icon" aria-hidden="true">!</span>
      <p className="eyebrow">MY CELL · ACCESO</p>
      <h1>Acceso no autorizado</h1>
      <p>No tienes acceso a esta sección con tu rol o módulos habilitados.</p>
      <Link className="button-primary access-denied-button" to={returnPath}>
        Volver al inicio
      </Link>
    </main>
  )
}
