import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useLocalSelection } from '../../../shared/hooks/useLocalSelection'
import { createDemoDamagedNotification } from '../../../shared/notifications/notificationsService'
import { useNotifications } from '../../../shared/notifications/useNotifications'
import { useToast } from '../../../shared/ui/toast/useToast'
import { findDemoAccountByDocument } from '../../identity/demo/demoCredentials'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { listSellers, LocalesServiceError } from '../../locales/api/localesService'
import type { SellerRecord } from '../../locales/types'
import { listProducts, ProductosServiceError } from '../../productos/api/productosService'
import type { ProductRecord } from '../../productos/types'
import { recordDemoAuditEntry } from '../../users/api/usersService'
import {
  registerDamagedProduct,
} from '../api/danadosService'
import { useDamagedList } from '../hooks/useDamagedList'
import { DanadosServiceError } from '../types'
import type { DamagedField, DamagedRecord } from '../types'
import { PhysicalCountScreen } from '../../inventario-fisico/screens/PhysicalCountScreen'

function todayInBogota() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: Intl.DateTimeFormatPartTypes) => (
    parts.find((value) => value.type === type)?.value ?? ''
  )
  return `${part('year')}-${part('month')}-${part('day')}`
}

function dateDaysBefore(value: string, days: number) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10)
}

function formatDate(value: string) {
  if (!value) return '—'
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00-05:00`)
    : new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'short',
  }).format(date)
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

function getLocalStock(product: ProductRecord, localId: string) {
  return product.stockByLocal?.[localId] ?? 0
}

const noProducts: ProductRecord[] = []
const noSellers: SellerRecord[] = []

export function DamagedScreen() {
  const { user } = useAuth()
  const {
    locals,
    selectedLocalId,
    setSelectedLocalId,
    isLoadingLocals,
    localsError,
    reloadLocals,
  } = useLocalSelection()
  const { showToast } = useToast()
  const { reload: reloadNotifications } = useNotifications()
  const demoAccount = user && isDemoAuthEnabled
    ? findDemoAccountByDocument(user.documentNumber)
    : undefined
  const isOwner = user?.role !== 'ENCARGADO'
  const assignedLocalId = user?.assignedStoreId ?? demoAccount?.assignedStoreId ?? ''
  const assignedLocalName = user?.assignedStore ?? demoAccount?.assignedStore ?? 'Local asignado'
  const [ownerLocalId, setOwnerLocalId] = useState('')
  const selectedSharedLocal = locals.find((local) => local.id === selectedLocalId)
  const selectedOwnerLocal = locals.find((local) => local.id === ownerLocalId)
  const localId = isOwner
    ? selectedSharedLocal?.id ?? selectedOwnerLocal?.id ?? locals[0]?.id ?? ''
    : assignedLocalId
  const [reloadVersion, setReloadVersion] = useState(0)
  const today = todayInBogota()
  const [damagedFrom, setDamagedFrom] = useState(() => dateDaysBefore(todayInBogota(), 30))
  const [damagedTo, setDamagedTo] = useState(today)
  const [appliedDamagedRange, setAppliedDamagedRange] = useState({
    from: dateDaysBefore(todayInBogota(), 30),
    to: todayInBogota(),
  })
  const [damagedRangeError, setDamagedRangeError] = useState('')
  const requestKey = `${localId}:${reloadVersion}`
  const [loadResult, setLoadResult] = useState<{
    key: string
    products: ProductRecord[]
    sellers: SellerRecord[]
    records: DamagedRecord[]
    error: string
  }>({ key: '', products: [], sellers: [], records: [], error: '' })
  const [productId, setProductId] = useState('')
  const [sellerId, setSellerId] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [damageDate, setDamageDate] = useState(todayInBogota)
  const [observation, setObservation] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<DamagedField, string>>>({})
  const [submitError, setSubmitError] = useState('')
  const [notificationError, setNotificationError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [activeTab, setActiveTab] = useState<'damaged' | 'physical'>('damaged')
  const visibleTab = isOwner ? activeTab : 'damaged'
  const damagedList = useDamagedList(
    localId,
    appliedDamagedRange.from,
    appliedDamagedRange.to,
  )

  useEffect(() => {
    if (!localId) return
    let active = true
    Promise.all([
      listProducts(localId),
      listSellers(localId),
    ])
      .then(([loadedProducts, loadedSellers]) => {
        if (!active) return
        setLoadResult({
          key: requestKey,
          products: loadedProducts,
          sellers: loadedSellers.filter((seller) => (
            seller.status === 'active' && seller.localId === localId
          )),
          records: [],
          error: '',
        })
      })
      .catch((error: unknown) => {
        if (!active) return
        setLoadResult({
          key: requestKey,
          products: [],
          sellers: [],
          records: [],
          error: error instanceof DanadosServiceError
            || error instanceof ProductosServiceError
            || error instanceof LocalesServiceError
            ? error.message
            : 'No fue posible cargar los datos de productos dañados.',
        })
      })
    return () => { active = false }
  }, [localId, requestKey])

  const isCurrentResult = loadResult.key === requestKey
  const isLoading = Boolean(localId) && (!isCurrentResult || damagedList.isLoading)
  const loadError = isCurrentResult
    ? (loadResult.error || damagedList.error)
    : damagedList.error
  const products = isCurrentResult ? loadResult.products : noProducts
  const sellers = isCurrentResult ? loadResult.sellers : noSellers
  const records = damagedList.records
  const localName = isOwner
    ? locals.find((local) => local.id === localId)?.name ?? ''
    : assignedLocalName
  const availableProducts = useMemo(() => products.filter((product) => (
    product.status === 'active' && getLocalStock(product, localId) > 0
  )), [localId, products])
  const selectedProduct = products.find((product) => product.id === productId)
  const availableQuantity = selectedProduct ? getLocalStock(selectedProduct, localId) : 0
  const parsedQuantity = Number(quantity)
  const quantityInvalid = Boolean(
    productId && (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0),
  )
  const quantityExceedsStock = Boolean(
    productId && Number.isInteger(parsedQuantity) && parsedQuantity > availableQuantity,
  )
  const canSubmit = Boolean(
    localId
    && productId
    && sellerId
    && Number.isInteger(parsedQuantity)
    && parsedQuantity > 0
    && parsedQuantity <= availableQuantity
    && damageDate
    && !loadError
    && !isSubmitting
    && !isLoading,
  )

  if (!user) return null

  const submitDamage = async () => {
    if (!canSubmit || !localId) return
    setIsSubmitting(true)
    setFieldErrors({})
    setSubmitError('')
    setNotificationError('')
    try {
      const product = products.find((candidate) => candidate.id === productId)
      const seller = sellers.find((candidate) => candidate.id === sellerId)
      if (!product || !seller) {
        setFieldErrors({
          ...(!product ? { productId: 'Selecciona un producto disponible.' } : {}),
          ...(!seller ? { sellerId: 'Selecciona el vendedor responsable.' } : {}),
        })
        return
      }
      await registerDamagedProduct({
        localId,
        localName,
        productId,
        productName: product.name,
        sellerId,
        sellerName: seller.name,
        quantity: parsedQuantity,
        date: damageDate,
        observation,
        unitCost: product.averageCostByLocal?.[localId] ?? product.averageCost,
      })
      setNotificationError('')
      try {
        await recordDemoAuditEntry({
          userName: user.name,
          userRole: user.role,
          store: localName,
          action: 'Dañado',
          detail: `${parsedQuantity} × ${product.name}; vendedor responsable: ${seller.name}`,
        })
      } catch {
        setNotificationError('El dañado quedó registrado, pero no se pudo actualizar la bitácora.')
      }
      try {
        if (isDemoAuthEnabled) {
          createDemoDamagedNotification({
            productName: product.name,
            sellerName: seller.name,
            localId,
            localName,
          })
        }
        await reloadNotifications()
      } catch (error) {
        setNotificationError((current) => [
          current,
          error instanceof Error
            ? `No se pudieron actualizar las notificaciones: ${error.message}`
            : 'No se pudieron actualizar las notificaciones.',
        ].filter(Boolean).join(' '))
      }
      showToast('Dañado registrado.', 'success')
      setProductId('')
      setSellerId('')
      setQuantity('1')
      setDamageDate(todayInBogota())
      setObservation('')
      setReloadVersion((version) => version + 1)
    } catch (error) {
      const serviceError = error instanceof DanadosServiceError ? error : undefined
      const message = serviceError?.message ?? 'No fue posible registrar el daño. Intenta de nuevo.'
      const nextFieldErrors = serviceError?.fieldErrors ?? {}
      setFieldErrors(nextFieldErrors)
      setSubmitError(Object.keys(nextFieldErrors).length ? '' : message)
      if (serviceError?.status === 500) {
        showToast(message, 'error', { label: 'Reintentar', onClick: () => { void submitDamage() } })
      }
      if (serviceError?.status === 422) showToast(message, 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void submitDamage()
  }

  if (isOwner && isLoadingLocals && !locals.length) {
    return <div className="sales-activity-content"><div className="damaged-skeleton" role="status">Cargando locales…</div></div>
  }

  if (isOwner && localsError) {
    return (
      <div className="sales-activity-content">
        <div className="sales-activity-panel damaged-error" role="alert">
          <EmptyState message={localsError} />
          <button className="button-secondary" type="button" onClick={() => void reloadLocals()}>
            Reintentar
          </button>
        </div>
      </div>
    )
  }

  if (!localId) {
    return (
      <div className="sales-activity-content">
        <div className="sales-activity-panel"><EmptyState message="No hay un local asignado para registrar productos dañados." /></div>
      </div>
    )
  }

  return (
    <section className="sales-activity-content damaged-screen">
      <header className="sales-activity-heading">
        <h1>{isOwner ? 'Dañados e inventario físico' : 'Productos dañados'}</h1>
        <p>
          {isOwner
            ? 'Los productos dañados descuentan unidades del stock del local seleccionado.'
            : 'Registra los productos dañados y el vendedor responsable de tu local.'}
        </p>
      </header>

      {isOwner && (
        <div className="damaged-tabs" role="tablist" aria-label="Control de inventario">
          <button
            type="button"
            role="tab"
            aria-selected={visibleTab === 'damaged'}
            aria-controls="damaged-products-panel"
            className={visibleTab === 'damaged' ? 'is-active' : ''}
            onClick={() => setActiveTab('damaged')}
          >
            Productos dañados
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={visibleTab === 'physical'}
            aria-controls="physical-inventory-panel"
            className={visibleTab === 'physical' ? 'is-active' : ''}
            onClick={() => setActiveTab('physical')}
          >
            Inventario físico
          </button>
        </div>
      )}

      <div
        id="damaged-products-panel"
        role="tabpanel"
        className="damaged-tab-panel damaged-layout"
        hidden={visibleTab !== 'damaged'}
      >
        <section className="sales-activity-panel damaged-form-panel">
          <header className="damaged-panel-heading">
            <h2>Registrar producto dañado</h2>
            <p>Registra el producto, la cantidad y el vendedor responsable.</p>
          </header>
          {isOwner ? (
            <label className="damaged-field" htmlFor="damaged-local">
              Local
              <select
                id="damaged-local"
                value={localId}
                aria-invalid={Boolean(fieldErrors.localId)}
                onChange={(event) => {
                  setOwnerLocalId(event.target.value)
                  setSelectedLocalId(event.target.value)
                  setFieldErrors((current) => ({ ...current, localId: undefined }))
                  setProductId('')
                  setSellerId('')
                }}
                disabled={isLoading}
              >
                {locals.map((local) => (
                  <option key={local.id} value={local.id}>{local.name}</option>
                ))}
              </select>
              {fieldErrors.localId && <small className="form-error" role="alert">{fieldErrors.localId}</small>}
            </label>
          ) : (
            <div className="damaged-local-banner">▣ {localName}</div>
          )}

          <form className="damaged-form" onSubmit={handleSubmit} noValidate>
            <label className="damaged-field" htmlFor="damaged-product">
              Producto
              <select
                id="damaged-product"
                value={productId}
                onChange={(event) => {
                  setProductId(event.target.value)
                  setFieldErrors((current) => ({ ...current, productId: undefined }))
                }}
                disabled={isLoading || isSubmitting}
                aria-invalid={Boolean(fieldErrors.productId)}
              >
                <option value="">Elegir producto…</option>
                {availableProducts.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
              {fieldErrors.productId && <small className="form-error" role="alert">{fieldErrors.productId}</small>}
            </label>

            <div className="damaged-field-row">
              <label className="damaged-field" htmlFor="damaged-quantity">
                Cantidad
                <input
                  id="damaged-quantity"
                  type="number"
                  min="1"
                  max={availableQuantity || undefined}
                  step="1"
                  value={quantity}
                  aria-invalid={Boolean(fieldErrors.quantity || quantityInvalid || quantityExceedsStock)}
                  onChange={(event) => {
                    setQuantity(event.target.value)
                    setFieldErrors((current) => ({ ...current, quantity: undefined }))
                  }}
                  disabled={isSubmitting}
                />
                {fieldErrors.quantity && <small className="form-error" role="alert">{fieldErrors.quantity}</small>}
                {!fieldErrors.quantity && quantityExceedsStock && (
                  <small className="form-error" role="alert">No hay suficiente stock para esa cantidad.</small>
                )}
                {!fieldErrors.quantity && !quantityExceedsStock && quantityInvalid && (
                  <small className="form-error" role="alert">Ingresa un número entero mayor a 0.</small>
                )}
              </label>
              <label className="damaged-field" htmlFor="damaged-date">
                Fecha
                <input
                  id="damaged-date"
                  type="date"
                  value={damageDate}
                  onChange={(event) => {
                    setDamageDate(event.target.value)
                    setFieldErrors((current) => ({ ...current, date: undefined }))
                  }}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(fieldErrors.date)}
                />
                {fieldErrors.date && <small className="form-error" role="alert">{fieldErrors.date}</small>}
              </label>
            </div>

            <label className="damaged-field" htmlFor="damaged-seller">
              Vendedor responsable <span className="damaged-required">*</span>
              <select
                id="damaged-seller"
                value={sellerId}
                onChange={(event) => {
                  setSellerId(event.target.value)
                  setFieldErrors((current) => ({ ...current, sellerId: undefined }))
                }}
                disabled={isLoading || isSubmitting}
                aria-invalid={Boolean(fieldErrors.sellerId)}
              >
                <option value="">Elegir vendedor…</option>
                {sellers.map((seller) => (
                  <option key={seller.id} value={seller.id}>{seller.name}</option>
                ))}
              </select>
              <small>Obligatorio. Solo vendedores activos del local.</small>
              {fieldErrors.sellerId && <small className="form-error" role="alert">{fieldErrors.sellerId}</small>}
            </label>

            <label className="damaged-field" htmlFor="damaged-observation">
              Observación
              <textarea
                id="damaged-observation"
                rows={3}
                maxLength={500}
                value={observation}
                onChange={(event) => {
                  setObservation(event.target.value)
                  setFieldErrors((current) => ({ ...current, observation: undefined }))
                }}
                placeholder="¿Qué pasó?"
                disabled={isSubmitting}
                aria-invalid={Boolean(fieldErrors.observation)}
              />
              {fieldErrors.observation && <small className="form-error" role="alert">{fieldErrors.observation}</small>}
            </label>

            {loadError && <p className="damaged-error" role="alert">{loadError}</p>}
            {submitError && <p className="damaged-error" role="alert">{submitError}</p>}
            {!availableProducts.length && !isLoading && !loadError && (
              <p className="damaged-empty-note">No hay productos con stock disponible en este local.</p>
            )}
            {!sellers.length && !isLoading && !loadError && (
              <p className="damaged-empty-note">No hay vendedores activos en este local.</p>
            )}
            <button className="button-primary damaged-submit" type="submit" disabled={!canSubmit}>
              {isSubmitting && <span className="spinner" aria-hidden="true" />}
              {isSubmitting ? 'Registrando…' : '♡ Registrar dañado'}
            </button>
          </form>
        </section>

        <section className="sales-activity-panel damaged-report-panel">
          <header className="damaged-panel-heading">
            <h2>Dañados del periodo</h2>
            <p>
              {isOwner ? localName : `Tu local · ${localName}`}
              {isOwner ? ' · pérdida valorizada al costo' : ' · sin costos'}
            </p>
            <form
              className="damaged-history-filters"
              onSubmit={(event) => {
                event.preventDefault()
                if (!damagedFrom || !damagedTo || damagedFrom > damagedTo) {
                  setDamagedRangeError('Selecciona un rango de fechas válido.')
                  return
                }
                setDamagedRangeError('')
                setAppliedDamagedRange({ from: damagedFrom, to: damagedTo })
              }}
            >
              <label>
                Desde
                <input type="date" value={damagedFrom} max={damagedTo || undefined} onChange={(event) => setDamagedFrom(event.target.value)} />
              </label>
              <label>
                Hasta
                <input type="date" value={damagedTo} min={damagedFrom || undefined} max={today} onChange={(event) => setDamagedTo(event.target.value)} />
              </label>
              <button className="button-primary" type="submit">Consultar</button>
            </form>
            {damagedRangeError && <p className="form-error" role="alert">{damagedRangeError}</p>}
          </header>
          {notificationError && <p className="damaged-error" role="status">{notificationError}</p>}
          {isLoading ? (
            <div className="damaged-skeleton" role="status" aria-label="Cargando informe de daños">
              <span /><span /><span /><span />
            </div>
          ) : loadError ? (
            <div className="damaged-error" role="alert">
              <EmptyState message={loadError} />
              <button className="button-secondary" type="button" onClick={damagedList.reload}>
                Reintentar
              </button>
            </div>
          ) : records.length === 0 ? (
            <div className="damaged-empty">
              <EmptyState message="Sin productos dañados registrados en este local." />
            </div>
          ) : (
            <>
              <div className="damaged-table-wrap">
                <table className="damaged-table">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Producto</th>
                      <th>Cant.</th>
                      <th>Responsable</th>
                      <th>Observación</th>
                      {isOwner && <th>Pérdida al costo</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((record) => (
                      <tr key={record.id}>
                        <td>{formatDate(record.date)}</td>
                        <td><strong>{record.productName}</strong></td>
                        <td>{record.quantity}</td>
                        <td>{record.sellerName}</td>
                        <td>{record.observation || '—'}</td>
                        {isOwner && (
                          <td>{record.lossValue === undefined ? '—' : formatCurrency(record.lossValue)}</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="damaged-record-cards">
                {records.map((record) => (
                  <article className="damaged-record-card" key={record.id}>
                    <header><strong>{record.productName}</strong><span>× {record.quantity}</span></header>
                    <p>{formatDate(record.date)} · {record.sellerName}</p>
                    <small>{record.observation || 'Sin observación'}</small>
                    {isOwner && (
                      <small>
                        Pérdida al costo: {record.lossValue === undefined ? '—' : formatCurrency(record.lossValue)}
                      </small>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {isOwner && (
        <div
          id="physical-inventory-panel"
          role="tabpanel"
          className="damaged-tab-panel"
          hidden={visibleTab !== 'physical'}
        >
          {visibleTab === 'physical' && <PhysicalCountScreen />}
        </div>
      )}
    </section>
  )
}
