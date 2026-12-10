import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { routes } from '../constants/routes'
import { getNavigationModuleByPath } from '../layout/navigationConfig'

export function ModulePage() {
  const { user } = useAuth()
  const location = useLocation()
  const module = getNavigationModuleByPath(location.pathname)
  if (!user || !module) return null

  const title = user.role === 'ENCARGADO'
    ? module.managerLabel ?? module.label
    : module.label
  const homePath = user.role === 'ENCARGADO' ? routes.manager.root : routes.owner.root

  return (
    <section className="module-placeholder">
      <p className="eyebrow">MY CELL · MÓDULO</p>
      <h1>{title}</h1>
      <p>Esta sección se habilitará conforme se construyan las funciones del sistema.</p>
      <Link className="button-secondary" to={homePath}>Volver a inicio</Link>
    </section>
  )
}
