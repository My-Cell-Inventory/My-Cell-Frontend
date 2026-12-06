import { Link } from 'react-router-dom'
import { routes } from '../../shared/constants/routes'

export function NotFoundPage() {
  return (
    <main className="not-found">
      <p className="eyebrow">Error 404</p>
      <h1>Pagina no encontrada</h1>
      <Link to={routes.auth.login}>Volver al inicio</Link>
    </main>
  )
}
