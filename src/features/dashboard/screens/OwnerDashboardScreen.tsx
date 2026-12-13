import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { routes } from '../../../shared/constants/routes'
import { useLocalSelection } from '../../../shared/hooks/useLocalSelection'
import { useAuth } from '../../../shared/hooks/useAuth'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { useNotifications } from '../../../shared/notifications/useNotifications'
import { usePendingProducts } from '../../productos/hooks/usePendingProducts'
import { useProductos } from '../../productos/hooks/useProductos'
import { useLowStockReport } from '../../reportes/hooks/useLowStockReport'
import { useDailySales } from '../../ventas/hooks/useDailySales'
import { useInventoryReminder } from '../hooks/useInventoryReminder'

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

function formatDate(value: string) {
  const date = new Date(`${value}T12:00:00-05:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'short',
  }).format(date)
}

function formatLongDate(value: Date) {
  const formatted = new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'full',
  }).format(value)
  return formatted.charAt(0).toLocaleUpperCase('es-CO') + formatted.slice(1)
}

function formatRelativeDays(days: number) {
  if (days < 0) {
    const overdue = Math.abs(days)
    return `Vencido hace ${overdue} ${overdue === 1 ? 'día' : 'días'}`
  }
  if (days === 0) return 'Toca hoy'
  return `En ${days} ${days === 1 ? 'día' : 'días'}`
}

function StatCard({
  label,
  value,
  detail,
  icon,
  tone,
}: {
  label: string
  value: string
  detail: string
  icon: string
  tone: 'blue' | 'purple' | 'amber' | 'red'
}) {
  return (
    <article className={`owner-dashboard-stat tone-${tone}`}>
      <div>
        <span className="owner-dashboard-stat-label">{label}</span>
        <strong className="owner-dashboard-stat-value">{value}</strong>
        <small>{detail}</small>
      </div>
      <span className="owner-dashboard-stat-icon" aria-hidden="true">{icon}</span>
    </article>
  )
}

export function OwnerDashboardScreen() {
  const { user } = useAuth()
  const {
    locals,
    selectedLocalId,
    isLoadingLocals,
    localsError,
    reloadLocals,
  } = useLocalSelection()
  const {
    notifications,
    isLoading: isLoadingNotifications,
    error: notificationError,
    reload: reloadNotifications,
  } = useNotifications()
  const {
    products: pendingProducts,
    isLoading: isLoadingPendingProducts,
    error: pendingProductsError,
    reload: reloadPendingProducts,
  } = usePendingProducts(selectedLocalId)
  const {
    products,
    isLoadingProducts,
    error: productsError,
    reloadProducts,
  } = useProductos(selectedLocalId, { includeCategories: false })
  const {
    reminders,
    isLoading: isLoadingReminders,
    error: reminderError,
    retry: retryReminders,
  } = useInventoryReminder()

  const visibleLocals = useMemo(
    () => selectedLocalId === 'all'
      ? locals
      : locals.filter((local) => local.id === selectedLocalId),
    [locals, selectedLocalId],
  )
  const localIds = useMemo(() => visibleLocals.map((local) => local.id), [visibleLocals])
  const localNames = useMemo(
    () => Object.fromEntries(visibleLocals.map((local) => [local.id, local.name])),
    [visibleLocals],
  )
  const salesLocals = useMemo(
    () => visibleLocals.map(({ id, name }) => ({ id, name })),
    [visibleLocals],
  )
  const {
    sales,
    isLoading: isLoadingSales,
    error: salesError,
    reload: reloadSales,
  } = useDailySales(salesLocals)
  const {
    products: lowStockProducts,
    isLoading: isLoadingLowStock,
    error: lowStockError,
    reload: reloadLowStock,
  } = useLowStockReport(localIds, localNames)
  const sortedLowStockProducts = useMemo(
    () => [...lowStockProducts].sort((left, right) => (
      left.stock / left.minimumStock - right.stock / right.minimumStock
    )),
    [lowStockProducts],
  )

  const selectedLocal = locals.find((local) => local.id === selectedLocalId)
  const activeReminders = useMemo(
    () => selectedLocalId === 'all'
      ? reminders
      : reminders.filter((reminder) => reminder.localId === selectedLocalId),
    [reminders, selectedLocalId],
  )
  const recentNotifications = useMemo(
    () => notifications
      .filter((notification) => (
        selectedLocalId === 'all'
        || (!notification.storeId && !notification.store)
        || notification.storeId === selectedLocalId
        || notification.store === selectedLocal?.name
      ))
      .sort((left, right) => (
        (Date.parse(right.createdAt) || 0) - (Date.parse(left.createdAt) || 0)
      ))
      .slice(0, 4),
    [notifications, selectedLocal?.name, selectedLocalId],
  )
  const unreadCount = useMemo(
    () => notifications.filter((notification) => (
      !notification.read
      && (
        selectedLocalId === 'all'
        || (!notification.storeId && !notification.store)
        || notification.storeId === selectedLocalId
        || notification.store === selectedLocal?.name
      )
    )).length,
    [notifications, selectedLocal?.name, selectedLocalId],
  )
  const inventoryValue = useMemo(
    () => products
      .filter((product) => product.status === 'active')
      .reduce((total, product) => {
        const stock = selectedLocalId === 'all'
          ? product.stockTotal
          : product.stockByLocal?.[selectedLocalId] ?? product.stockTotal
        return total + product.averageCost * stock
      }, 0),
    [products, selectedLocalId],
  )
  const salesTotal = sales.reduce((total, sale) => total + sale.total, 0)
  const hasCompleteProfit = sales.length > 0 && sales.every((sale) => sale.profit !== undefined)
  const salesProfit = hasCompleteProfit
    ? sales.reduce((total, sale) => total + (sale.profit ?? 0), 0)
    : undefined
  const allDashboardTasksLoaded = (
    !isLoadingLocals
    && !localsError
    && !isLoadingPendingProducts
    && !pendingProductsError
    && !isLoadingLowStock
    && !lowStockError
    && !isLoadingReminders
    && !reminderError
  )
  const hasDashboardTasks = (
    pendingProducts.length > 0
    || sortedLowStockProducts.length > 0
    || activeReminders.length > 0
  )
  const salesByLocal = useMemo(
    () => visibleLocals.map((local) => {
      const localSales = sales.filter((sale) => sale.localId === local.id)
      return {
        ...local,
        count: localSales.length,
        total: localSales.reduce((sum, sale) => sum + sale.total, 0),
      }
    }),
    [sales, visibleLocals],
  )
  const greetingName = user?.name.split(' ')[0] ?? 'Dueño'
  const dateLabel = formatLongDate(new Date())
  const locationSummary = selectedLocal?.name ?? 'todos los locales'

  if (!user || user.role !== 'DUEÑO_PRINCIPAL') return null

  return (
    <section className="owner-dashboard" aria-labelledby="owner-dashboard-title">
      <header className="owner-dashboard-welcome">
        <div>
          <span className="owner-dashboard-eyebrow">RESUMEN OPERATIVO</span>
          <h1 id="owner-dashboard-title">Hola, {greetingName}</h1>
          <p>Resumen de {locationSummary} · {dateLabel}</p>
        </div>
        <Link className="owner-dashboard-primary-action" to={`${routes.owner.modules.inventory}?tab=register`}>
          <span aria-hidden="true">↥</span>
          Registrar carga
        </Link>
      </header>

      <div className="owner-dashboard-stat-grid">
        <StatCard
          label="Ventas de hoy"
          value={isLoadingSales ? 'Cargando…' : salesError ? '—' : formatCurrency(salesTotal)}
          detail={isLoadingSales
            ? 'Consultando ventas del día…'
            : salesError
              ? 'No fue posible consultar las ventas'
              : `${sales.length} ${sales.length === 1 ? 'venta' : 'ventas'} registradas${salesProfit === undefined ? '' : ` · Ganancia ${formatCurrency(salesProfit)}`}`}
          icon="▤"
          tone="blue"
        />
        <StatCard
          label="Valor del inventario"
          value={isLoadingProducts ? 'Cargando…' : productsError ? '—' : formatCurrency(inventoryValue)}
          detail={productsError ? 'No fue posible consultar el inventario' : 'Valorizado a costo promedio'}
          icon="◈"
          tone="purple"
        />
        <StatCard
          label="Stock bajo"
          value={isLoadingLowStock || isLoadingLocals ? 'Cargando…' : lowStockError ? '—' : String(sortedLowStockProducts.length)}
          detail={lowStockError ? 'No fue posible consultar el stock' : 'Productos y locales bajo mínimo'}
          icon="⌁"
          tone="amber"
        />
        <StatCard
          label="Alertas sin leer"
          value={isLoadingNotifications ? 'Cargando…' : notificationError ? '—' : String(unreadCount)}
          detail={notificationError ? 'No fue posible cargar las alertas' : 'Pendientes en el panel'}
          icon="♟"
          tone="red"
        />
      </div>

      <div className="owner-dashboard-columns">
        <section className="owner-dashboard-panel owner-dashboard-low-stock" aria-labelledby="owner-low-stock-title">
          <header className="owner-dashboard-panel-header">
            <div>
              <h2 id="owner-low-stock-title">Stock bajo</h2>
              <p>Productos por debajo del stock mínimo</p>
            </div>
            <Link to={routes.owner.modules.catalog}>Ver inventario <span aria-hidden="true">→</span></Link>
          </header>
          {isLoadingLowStock || isLoadingLocals ? (
            <div className="owner-dashboard-skeleton owner-dashboard-table-skeleton" role="status" aria-label="Cargando stock bajo">
              <span /><span /><span /><span />
            </div>
          ) : lowStockError ? (
            <div className="owner-dashboard-state" role="alert">
              <EmptyState message={lowStockError} />
              <button className="button-secondary" type="button" onClick={reloadLowStock}>Reintentar</button>
            </div>
          ) : sortedLowStockProducts.length === 0 ? (
            <div className="owner-dashboard-state">
              <EmptyState message="No hay productos por debajo del mínimo." />
            </div>
          ) : (
            <div className="owner-dashboard-table-scroll">
              <table className="owner-dashboard-stock-table">
                <thead>
                  <tr>
                    <th scope="col">Producto</th>
                    <th scope="col">Local</th>
                    <th scope="col">Stock</th>
                    <th scope="col">Mínimo</th>
                    <th scope="col">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedLowStockProducts.slice(0, 6).map((product) => (
                    <tr key={`${product.localId}-${product.productId}`}>
                      <td data-label="Producto">{product.productName}</td>
                      <td data-label="Local">{product.localName}</td>
                      <td data-label="Stock"><strong>{product.stock}</strong></td>
                      <td data-label="Mínimo">{product.minimumStock}</td>
                      <td data-label="Estado">
                        <span className={`owner-dashboard-stock-badge${product.stock === 0 ? ' is-empty' : ''}`}>
                          {product.stock === 0 ? 'Agotado' : 'Stock bajo'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="owner-dashboard-panel owner-dashboard-alerts" aria-labelledby="owner-alerts-title">
          <header className="owner-dashboard-panel-header">
            <div>
              <h2 id="owner-alerts-title">Alertas</h2>
              <p>{unreadCount} sin leer</p>
            </div>
            <Link to={routes.owner.modules.audit}>Ver todas</Link>
          </header>
          {isLoadingNotifications ? (
            <div className="owner-dashboard-skeleton owner-dashboard-alerts-skeleton" role="status" aria-label="Cargando alertas">
              <span /><span /><span /><span />
            </div>
          ) : notificationError ? (
            <div className="owner-dashboard-state" role="alert">
              <EmptyState message={notificationError} />
              <button className="button-secondary" type="button" onClick={() => void reloadNotifications()}>Reintentar</button>
            </div>
          ) : recentNotifications.length === 0 ? (
            <div className="owner-dashboard-state">
              <EmptyState message="No hay alertas para mostrar." />
            </div>
          ) : (
            <ul className="owner-dashboard-alert-list">
              {recentNotifications.map((notification) => {
                const normalizedType = notification.type
                  .normalize('NFD')
                  .replace(/[\u0300-\u036f]/g, '')
                  .toLocaleLowerCase()
                const icon = normalizedType === 'caja'
                  ? '⚖'
                  : normalizedType === 'stock'
                    ? '▣'
                    : normalizedType === 'danado'
                      ? '▲'
                      : normalizedType === 'cambio'
                        ? '⇄'
                        : normalizedType === 'inventario'
                          ? '▣'
                          : '•'
                return (
                  <li key={notification.id}>
                    <span className={`owner-dashboard-alert-icon${notification.read ? '' : ' is-unread'}`} aria-hidden="true">
                      {icon}
                    </span>
                    <Link to={routes.owner.modules.audit}>
                      <strong>{notification.message}</strong>
                      <small>{formatDate(notification.createdAt.slice(0, 10))} · {notification.read ? 'Leída' : 'Nueva'}</small>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="owner-dashboard-panel owner-dashboard-sales" aria-labelledby="owner-sales-title">
          <header className="owner-dashboard-panel-header">
            <div>
              <h2 id="owner-sales-title">Ventas de hoy por local</h2>
              <p>Ingresos registrados durante el día</p>
            </div>
            <Link to={routes.owner.modules.sales}>Ver ventas <span aria-hidden="true">→</span></Link>
          </header>
          {isLoadingSales || isLoadingLocals ? (
            <div className="owner-dashboard-skeleton owner-dashboard-sales-skeleton" role="status" aria-label="Cargando ventas">
              <span /><span />
            </div>
          ) : salesError ? (
            <div className="owner-dashboard-state" role="alert">
              <EmptyState message={salesError} />
              <button className="button-secondary" type="button" onClick={reloadSales}>Reintentar</button>
            </div>
          ) : salesByLocal.length === 0 ? (
            <div className="owner-dashboard-state">
              <EmptyState message={localsError || 'No hay locales activos para mostrar.'} />
              {localsError && <button className="button-secondary" type="button" onClick={() => void reloadLocals()}>Reintentar</button>}
            </div>
          ) : (
            <ul className="owner-dashboard-sales-list">
              {salesByLocal.map((local) => (
                <li key={local.id}>
                  <span className="owner-dashboard-local-mark" aria-hidden="true">▦</span>
                  <div>
                    <strong>{local.name}</strong>
                    <small>{local.count} {local.count === 1 ? 'venta' : 'ventas'}</small>
                  </div>
                  <strong>{formatCurrency(local.total)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="owner-dashboard-panel owner-dashboard-tasks" aria-labelledby="owner-tasks-title">
          <header className="owner-dashboard-panel-header">
            <div>
              <h2 id="owner-tasks-title">Para hacer</h2>
              <p>Tareas que requieren tu atención</p>
            </div>
          </header>
          <div className="owner-dashboard-task-list">
            {isLoadingPendingProducts ? (
              <div className="owner-dashboard-skeleton owner-dashboard-task-skeleton" role="status" aria-label="Cargando tareas">
                <span /><span />
              </div>
            ) : pendingProductsError ? (
              <div className="owner-dashboard-task-error" role="alert">
                <span>{pendingProductsError}</span>
                <button className="button-secondary" type="button" onClick={reloadPendingProducts}>Reintentar</button>
              </div>
            ) : pendingProducts.length > 0 ? (
              <Link className="owner-dashboard-task" to={routes.owner.modules.catalog}>
                <span className="owner-dashboard-task-icon is-amber" aria-hidden="true">⌛</span>
                <span><strong>{pendingProducts.length} {pendingProducts.length === 1 ? 'producto pendiente' : 'productos pendientes'} de precio</strong></span>
                <span className="owner-dashboard-task-arrow" aria-hidden="true">›</span>
              </Link>
            ) : null}

            {!isLoadingLowStock && !lowStockError && sortedLowStockProducts.length > 0 && (
              <Link className="owner-dashboard-task" to={routes.owner.modules.catalog}>
                <span className="owner-dashboard-task-icon is-red" aria-hidden="true">!</span>
                <span><strong>Revisar {sortedLowStockProducts.length} alertas de stock bajo</strong></span>
                <span className="owner-dashboard-task-arrow" aria-hidden="true">›</span>
              </Link>
            )}

            {localsError && (
              <div className="owner-dashboard-task-error" role="alert">
                <span>{localsError}</span>
                <button className="button-secondary" type="button" onClick={() => void reloadLocals()}>Reintentar</button>
              </div>
            )}

            {isLoadingReminders ? (
              <div className="owner-dashboard-skeleton owner-dashboard-task-skeleton" role="status" aria-label="Cargando fechas de inventario">
                <span /><span />
              </div>
            ) : reminderError ? (
              <div className="owner-dashboard-task-error" role="alert">
                <span>{reminderError}</span>
                <button className="button-secondary" type="button" onClick={retryReminders}>Reintentar</button>
              </div>
            ) : activeReminders.length > 0 ? (
              activeReminders.map((reminder) => (
                <Link
                  className="owner-dashboard-task"
                  key={reminder.localId}
                  to={routes.owner.modules.stockControl}
                >
                  <span className="owner-dashboard-task-icon is-purple" aria-hidden="true">▣</span>
                  <span>
                    <strong>Inventario físico {reminder.localName}</strong>
                    <small>{formatRelativeDays(reminder.daysRemaining)} · {formatDate(reminder.nextInventoryDate)}</small>
                  </span>
                  <span className="owner-dashboard-task-arrow" aria-hidden="true">›</span>
                </Link>
              ))
            ) : null}
            {allDashboardTasksLoaded && !hasDashboardTasks && (
              <p className="owner-dashboard-no-tasks">No hay tareas pendientes por ahora.</p>
            )}
          </div>
        </section>
      </div>

      {productsError && (
        <div className="owner-dashboard-footnote" role="alert">
          No se pudo actualizar el valor del inventario.
          <button type="button" onClick={() => void reloadProducts()}>Reintentar</button>
        </div>
      )}
    </section>
  )
}
