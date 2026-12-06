import { useNavigate } from 'react-router-dom'
import { routes } from '../../../shared/constants/routes'
import { useAuth } from '../../../shared/hooks/useAuth'

export function NotificationsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const back = user?.role === 'STORE_MANAGER' ? routes.manager.root : routes.owner.root

  return (
    <main className="feature-page" style={{ padding: 32 }}>
      <div className="page-heading">
        <div><p className="eyebrow">Centro de alertas</p><h1>Notificaciones</h1></div>
        <button className="primary-button compact" type="button" onClick={() => navigate(back)}>Volver</button>
      </div>
      <div className="panel">
        <ul className="alert-list">
          <li><b>Stock bajo</b><span>Hay productos que requieren reposicion.</span></li>
          {user?.role !== 'STORE_MANAGER' && <li><b>Cambio registrado</b><span>Un cambio o garantia requiere revision.</span></li>}
        </ul>
      </div>
    </main>
  )
}
