import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../../shared/hooks/useAuth'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { canViewAudit } from '../../users/access/userAccess'
import { listAuditEntries } from '../../users/api/usersService'
import type { AuditEntry } from '../../users/types'
import { NotificationPanel } from '../../../shared/notifications/NotificationPanel'
import { useNotifications } from '../../../shared/notifications/useNotifications'

function formatColombiaDateTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible'

  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}

export function AuditLogScreen() {
  const { user } = useAuth()
  const { unreadCount } = useNotifications()
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [activeTab, setActiveTab] = useState<'notifications' | 'audit'>('notifications')
  const [selectedUser, setSelectedUser] = useState('all')
  const [selectedAction, setSelectedAction] = useState('all')
  const [selectedStore, setSelectedStore] = useState('all')
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const loadEntries = useCallback(async () => {
    setIsLoading(true)
    setLoadError('')
    try {
      setEntries(await listAuditEntries())
    } catch {
      setLoadError('No fue posible cargar la bitácora. Intenta de nuevo.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    listAuditEntries()
      .then((loadedEntries) => {
        if (active) setEntries(loadedEntries)
      })
      .catch(() => {
        if (active) setLoadError('No fue posible cargar la bitácora. Intenta de nuevo.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const users = useMemo(
    () => Array.from(new Set(entries.map((entry) => entry.userName))).sort(),
    [entries],
  )
  const actions = useMemo(
    () => Array.from(new Set(entries.map((entry) => entry.action))).sort(),
    [entries],
  )
  const stores = useMemo(
    () => Array.from(new Set(entries.map((entry) => entry.store))).sort(),
    [entries],
  )
  const filteredEntries = entries.filter((entry) => (
    (selectedUser === 'all' || entry.userName === selectedUser)
    && (selectedAction === 'all' || entry.action === selectedAction)
    && (selectedStore === 'all' || entry.store === selectedStore)
  )).sort((left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp))

  if (!user || !canViewAudit(user)) {
    return (
      <section className="audit-page">
        <EmptyState message="No tienes permiso para consultar la bitácora." />
      </section>
    )
  }

  return (
    <section className="audit-page" aria-labelledby="audit-page-title">
      <div className="audit-page-heading">
        <h1 id="audit-page-title">Notificaciones y bitácora</h1>
        <p>Avisos importantes y registro de quién hizo qué, en qué local y cuándo.</p>
      </div>

      <div className="audit-tabs" role="tablist" aria-label="Actividad del sistema">
        <button
          className={activeTab === 'notifications' ? 'is-active' : ''}
          type="button"
          role="tab"
          aria-selected={activeTab === 'notifications'}
          onClick={() => setActiveTab('notifications')}
        >
          Notificaciones
          <span>{unreadCount}</span>
        </button>
        <button
          className={activeTab === 'audit' ? 'is-active' : ''}
          type="button"
          role="tab"
          aria-selected={activeTab === 'audit'}
          onClick={() => setActiveTab('audit')}
        >
          Bitácora
          <span>{entries.length}</span>
        </button>
        <button type="button" role="tab" aria-selected="false" disabled>
          Configuración de correo
        </button>
      </div>

      {activeTab === 'notifications' ? <NotificationPanel /> : (
      <>
      {loadError && (
        <div className="users-load-error" role="alert">
          <p>{loadError}</p>
          <button className="button-secondary" type="button" onClick={() => void loadEntries()}>
            Reintentar
          </button>
        </div>
      )}

      <div className="audit-table-card">
        <div className="audit-filters">
          <label>
            <span className="sr-only">Filtrar por usuario</span>
            <select
              value={selectedUser}
              onChange={(event) => setSelectedUser(event.target.value)}
            >
              <option value="all">Todos los usuarios</option>
              {users.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Filtrar por acción</span>
            <select
              value={selectedAction}
              onChange={(event) => setSelectedAction(event.target.value)}
            >
              <option value="all">Todas las acciones</option>
              {actions.map((action) => <option key={action} value={action}>{action}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Filtrar por local</span>
            <select
              value={selectedStore}
              onChange={(event) => setSelectedStore(event.target.value)}
            >
              <option value="all">Todos los locales</option>
              {stores.map((store) => <option key={store} value={store}>{store}</option>)}
            </select>
          </label>
        </div>

        {isLoading
          ? <div className="users-loading" role="status">Cargando bitácora…</div>
          : filteredEntries.length
            ? (
              <div className="users-table-scroll">
                <table className="audit-table">
                  <thead>
                    <tr>
                      <th scope="col">Fecha y hora</th>
                      <th scope="col">Usuario</th>
                      <th scope="col">Local</th>
                      <th scope="col">Acción</th>
                      <th scope="col">Detalle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td>{formatColombiaDateTime(entry.timestamp)}</td>
                        <td>
                          <strong>{entry.userName}</strong>
                          <small className="audit-role">
                            {entry.userRole === 'ENCARGADO'
                              ? 'Encargado'
                              : entry.userRole === 'DUEÑO_SECUNDARIO'
                                ? 'Dueño secundario'
                                : 'Dueño Principal'}
                          </small>
                        </td>
                        <td>{entry.store}</td>
                        <td><span className="audit-action-badge">{entry.action}</span></td>
                        <td>{entry.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
            : <EmptyState message="No hay movimientos que coincidan con los filtros." />}
      </div>
      </>
      )}
    </section>
  )
}
