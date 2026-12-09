import { Link } from 'react-router-dom'
import { routes } from '../../shared/constants/routes'

export function NotFoundPage() {
  return (
    <main className="not-found-page">
      <img src="/mycell-mark.png" alt="" />
      <h1>No encontramos esta página</h1>
      <Link to={routes.auth.login}>Volver al inicio de sesión</Link>
    </main>
  )
}
