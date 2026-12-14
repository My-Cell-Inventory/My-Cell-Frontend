import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useLocalSelection } from '../../../shared/hooks/useLocalSelection'
import { createDemoAfterSalesNotification } from '../../../shared/notifications/notificationsService'
import { useNotifications } from '../../../shared/notifications/useNotifications'
import { recordDemoAuditEntry } from '../../users/api/usersService'
import { useToast } from '../../../shared/ui/toast/useToast'
import { findDemoAccountByDocument } from '../../identity/demo/demoCredentials'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { listProducts, ProductosServiceError } from '../../productos/api/productosService'
import type { ProductRecord } from '../../productos/types'
import { findSaleForAfterSales, VentasServiceError } from '../../ventas/api/ventasService'
import type { SaleRecord, SaleRecordLine } from '../../ventas/types'
import { AfterSalesOperationModal } from '../components/AfterSalesOperationModal'
import {
  getAfterSalesClaimCounts,
  isAfterSalesDemoEnabled,
  registerAfterSalesOperation,
} from '../api/postventaService'
import { AfterSalesServiceError } from '../types'
import type { AfterSalesOperationType, AfterSalesRecord } from '../types'
import { usePostventaList } from '../hooks/usePostventaList'

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

function dateOnlyInBogota(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => (
    parts.find((entry) => entry.type === type)?.value ?? ''
  )
  return `${part('year')}-${part('month')}-${part('day')}`
}

function addDays(value: string, days: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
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

function todayInBogota() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: Intl.DateTimeFormatPartTypes) => (
    parts.find((entry) => entry.type === type)?.value ?? ''
  )
  return `${part('year')}-${part('month')}-${part('day')}`
}

function dateDaysBefore(value: string, days: number) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10)
}

function warrantyExpiration(line: SaleRecordLine, soldAt: string) {
  return line.warrantyExpiresAt
    ?? (line.warrantyDays !== undefined
      ? addDays(dateOnlyInBogota(soldAt), line.warrantyDays)
      : '')
}

function isWarrantyActive(line: SaleRecordLine, soldAt: string) {
  if (line.warrantyDays !== undefined && line.warrantyDays <= 0) return false
  const expiration = warrantyExpiration(line, soldAt)
  if (line.warrantyCurrent !== undefined) return line.warrantyCurrent
  return Boolean(expiration && expiration >= dateOnlyInBogota(new Date().toISOString()))
}

function formatSaleDate(value: string) {
  return formatDate(dateOnlyInBogota(value))
}

function isCancelledSale(status: string) {
  const normalized = status.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return normalized.includes('anul') || normalized.includes('cancel')
}

function SaleLineCard({
  sale,
  line,
  lineIndex,
  claimedQuantity,
  changeEnabled,
  warrantyEnabled,
  onAction,
}: {
  sale: SaleRecord
  line: SaleRecordLine
  lineIndex: number
  claimedQuantity: number
  changeEnabled: boolean
  warrantyEnabled: boolean
  onAction: (type: AfterSalesOperationType, lineIndex: number) => void
}) {
  const expiration = warrantyExpiration(line, sale.soldAt)
  const remainingDays = expiration
    ? Math.ceil((Date.parse(`${expiration}T12:00:00Z`) - Date.parse(`${dateOnlyInBogota(new Date().toISOString())}T12:00:00Z`)) / 86_400_000)
    : undefined
  const hasWarranty = line.warrantyDays !== undefined
    ? line.warrantyDays > 0
    : Boolean(line.warrantyExpiresAt || line.warrantyCurrent !== undefined)
  const warrantyActive = isWarrantyActive(line, sale.soldAt)
  const remainingUnits = Math.max(0, line.quantity - claimedQuantity)
  const canClaim = (changeEnabled || warrantyEnabled)
    && !isCancelledSale(sale.status)
    && warrantyActive
    && remainingUnits > 0

  return (
    <article className="after-sales-product-card">
      <div className="after-sales-product-description">
        <strong>{line.quantity} × {line.productName}</strong>
        <p>
          Vendido el {formatSaleDate(sale.soldAt)}
          {line.unitPrice !== undefined && ` · ${formatCurrency(line.unitPrice)} c/u`}
        </p>
        <p>
          {line.warrantyDays !== undefined
            ? line.warrantyDays > 0
              ? `Garantía de ${line.warrantyDays} días`
              : 'Sin garantía'
            : 'Plazo de garantía no informado'}
          {expiration && hasWarranty && ` · vence ${formatDate(expiration)}`}
        </p>
        <span className={`after-sales-badge ${
          remainingUnits === 0 || isCancelledSale(sale.status)
            ? 'is-locked'
            : !hasWarranty
              ? 'is-locked'
            : warrantyActive
              ? 'is-active'
              : 'is-expired'
        }`}>
          {isCancelledSale(sale.status)
            ? 'Venta anulada'
            : remainingUnits === 0
              ? 'Ya reclamada'
              : !hasWarranty
                ? 'Sin garantía'
              : !warrantyActive
              ? `Plazo vencido${remainingDays !== undefined && remainingDays <= 0 ? ` hace ${Math.abs(remainingDays)} días` : ''}`
                : `Plazo vigente · ${remainingDays ?? 0} días`}
        </span>
        {remainingUnits > 0 && claimedQuantity > 0 && !isCancelledSale(sale.status) && (
          <small>{claimedQuantity} de {line.quantity} unidades reclamadas</small>
        )}
      </div>
      <div className="after-sales-product-actions">
        <button
          className="button-secondary"
          type="button"
          disabled={!changeEnabled || !canClaim}
          onClick={() => onAction('Cambio', lineIndex)}
        >
          ⇄ Cambio
        </button>
        <button
          className="button-secondary"
          type="button"
          disabled={!warrantyEnabled || !canClaim}
          title={!warrantyEnabled ? 'El registro de garantías requiere configurar su API.' : undefined}
          onClick={() => onAction('Garantía', lineIndex)}
        >
          ◈ Garantía
        </button>
      </div>
      {!warrantyActive && hasWarranty && remainingUnits > 0 && !isCancelledSale(sale.status) && (
        <p className="after-sales-expired-message" role="status">
          No se puede reclamar: el plazo de garantía de este producto ya venció.
        </p>
      )}
      {!hasWarranty && remainingUnits > 0 && !isCancelledSale(sale.status) && (
        <p className="after-sales-expired-message" role="status">
          No se puede reclamar: este producto no tiene garantía.
        </p>
      )}
    </article>
  )
}

function AfterSalesHistory({ records }: { records: AfterSalesRecord[] }) {
  if (!records.length) {
    return <div className="sales-activity-empty"><EmptyState message="Aún no hay cambios o garantías registrados." /></div>
  }
  return (
    <>
      <div className="after-sales-history-table-wrap">
        <table className="after-sales-history-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Tipo</th>
              <th>Venta</th>
              <th>Local</th>
              <th>Devuelto</th>
              <th>Entregado</th>
              <th>Estado / defecto</th>
              <th>Diferencia</th>
              <th>Registró</th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.id}>
                <td>{formatDate(record.recordedAt)}</td>
                <td><span className={`after-sales-history-type ${record.type === 'Cambio' ? 'is-change' : 'is-warranty'}`}>{record.type}</span></td>
                <td>#{record.saleNumber}</td>
                <td>{record.localName}</td>
                <td>{record.returnedProductName}</td>
                <td>{record.deliveredProductName || '—'}</td>
                <td>
                  {(record.type === 'Garantía' || record.returnedCondition === 'defective') && (
                    <strong>En garantía · </strong>
                  )}
                  {record.defectDescription || record.detail}
                </td>
                <td className={record.priceDifference < 0 ? 'is-negative' : ''}>
                  {record.priceDifference === 0
                    ? formatCurrency(0)
                    : `${record.priceDifference > 0 ? '+' : '−'}${formatCurrency(Math.abs(record.priceDifference))}`}
                </td>
                <td>{record.registeredBy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="after-sales-history-cards">
        {records.map((record) => (
          <article className="after-sales-history-card" key={record.id}>
            <header>
              <span className={`after-sales-history-type ${record.type === 'Cambio' ? 'is-change' : 'is-warranty'}`}>{record.type}</span>
              <strong>Venta #{record.saleNumber}</strong>
            </header>
            <p>{formatDate(record.recordedAt)} · {record.localName}</p>
            <dl>
              <div><dt>Devuelto</dt><dd>{record.returnedProductName}</dd></div>
              <div><dt>Entregado</dt><dd>{record.deliveredProductName || '—'}</dd></div>
              <div>
                <dt>Estado / defecto</dt>
                <dd>
                  {(record.type === 'Garantía' || record.returnedCondition === 'defective') && (
                    <strong>En garantía · </strong>
                  )}
                  {record.defectDescription || record.detail}
                </dd>
              </div>
              <div><dt>Diferencia</dt><dd>{formatCurrency(record.priceDifference)}</dd></div>
              <div><dt>Registró</dt><dd>{record.registeredBy}</dd></div>
            </dl>
          </article>
        ))}
      </div>
    </>
  )
}

export function SaleSearchScreen() {
  const { user } = useAuth()
  const localSelection = useLocalSelection()
  const { reload: reloadNotifications } = useNotifications()
  const { showToast } = useToast()
  const demoAccount = user && isDemoAuthEnabled
    ? findDemoAccountByDocument(user.documentNumber)
    : undefined
  const isOwner = user?.role !== 'ENCARGADO'
  const assignedLocalId = user?.assignedStoreId ?? demoAccount?.assignedStoreId ?? ''
  const assignedLocalName = user?.assignedStore ?? demoAccount?.assignedStore ?? 'Local asignado'
  const selectedLocal = localSelection.locals.find(
    (local) => local.id === localSelection.selectedLocalId,
  )
  const localOptions = useMemo(() => {
    if (!isOwner) {
      return assignedLocalId ? [{ id: assignedLocalId, name: assignedLocalName }] : []
    }
    if (localSelection.selectedLocalId === 'all') {
      return localSelection.locals.map(({ id, name }) => ({ id, name }))
    }
    return selectedLocal ? [{ id: selectedLocal.id, name: selectedLocal.name }] : []
  }, [
    assignedLocalId,
    assignedLocalName,
    isOwner,
    localSelection.locals,
    localSelection.selectedLocalId,
    selectedLocal,
  ])
  const localKey = localOptions.map(({ id }) => id).join('|')
  const localIds = useMemo(() => localOptions.map(({ id }) => id), [localOptions])
  const [saleNumberInput, setSaleNumberInput] = useState('')
  const [sale, setSale] = useState<SaleRecord | null>(null)
  const [saleResultLocalKey, setSaleResultLocalKey] = useState('')
  const [searchError, setSearchError] = useState('')
  const [searchStatus, setSearchStatus] = useState<number | null>(null)
  const [searchResultLocalKey, setSearchResultLocalKey] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const [claimedCounts, setClaimedCounts] = useState<Map<number, number>>(new Map())
  const today = todayInBogota()
  const [historyFrom, setHistoryFrom] = useState(() => dateDaysBefore(todayInBogota(), 30))
  const [historyTo, setHistoryTo] = useState(today)
  const [historyRangeError, setHistoryRangeError] = useState('')
  const [appliedHistoryRange, setAppliedHistoryRange] = useState({
    from: dateDaysBefore(todayInBogota(), 30),
    to: todayInBogota(),
  })
  const [operation, setOperation] = useState<{
    type: AfterSalesOperationType
    lineIndex: number
  } | null>(null)
  const [productReloadVersion, setProductReloadVersion] = useState(0)
  const [productResult, setProductResult] = useState<{
    key: string
    products: ProductRecord[]
    error: string
  }>({ key: '', products: [], error: '' })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [operationError, setOperationError] = useState('')
  const [operationFieldErrors, setOperationFieldErrors] = useState<
    Partial<Record<'newProductId' | 'returnedCondition' | 'defectDescription', string>>
  >({})
  const [notificationError, setNotificationError] = useState('')

  const postventaList = usePostventaList(
    localIds,
    appliedHistoryRange.from,
    appliedHistoryRange.to,
  )

  useEffect(() => {
    let active = true
    if (!operation || !sale || saleResultLocalKey !== localKey) {
      return () => { active = false }
    }
    const requestKey = `${localKey}:${sale.saleNumber}:${operation.lineIndex}:${operation.type}:${productReloadVersion}`
    listProducts(sale.localId)
      .then((loadedProducts) => {
        if (active) setProductResult({ key: requestKey, products: loadedProducts, error: '' })
      })
      .catch((error: unknown) => {
        if (active) {
          setProductResult({
            key: requestKey,
            products: [],
            error: error instanceof ProductosServiceError
              ? error.message
              : 'No fue posible cargar los productos disponibles.',
          })
        }
      })
    return () => { active = false }
  }, [localKey, operation, productReloadVersion, sale, saleResultLocalKey])

  const productRequestKey = operation && sale && saleResultLocalKey === localKey
    ? `${localKey}:${sale.saleNumber}:${operation.lineIndex}:${operation.type}:${productReloadVersion}`
    : ''
  const products = productResult.key === productRequestKey ? productResult.products : []
  const productsError = productResult.key === productRequestKey ? productResult.error : ''
  const isLoadingProducts = Boolean(productRequestKey && productResult.key !== productRequestKey)
  const isLoadingHistory = postventaList.isLoading
  const historyError = postventaList.error
  const records = postventaList.records
  const visibleSale = saleResultLocalKey === localKey ? sale : null
  const visibleSearchError = searchResultLocalKey === localKey ? searchError : ''

  if (!user) return null

  const handleSearch = async (event?: FormEvent<HTMLFormElement>, requestedNumber?: string) => {
    event?.preventDefault()
    const number = (requestedNumber ?? saleNumberInput).replace(/\D/g, '')
    if (!number || !localOptions.length || isSearching) return
    setSaleNumberInput(number)
    setSale(null)
    setSaleResultLocalKey('')
    setSearchError('')
    setSearchStatus(null)
    setSearchResultLocalKey(localKey)
    setOperation(null)
    setIsSearching(true)
    try {
      const results = await Promise.allSettled(localOptions.map((local) => (
        findSaleForAfterSales(number, local.id, local.name)
      )))
      const found = results.flatMap((result) => (
        result.status === 'fulfilled' ? [result.value] : []
      ))
      if (found.length) {
        const selectedSale = found[0]
        setSale(selectedSale)
        setSaleResultLocalKey(localKey)
        const savedCounts = getAfterSalesClaimCounts(number)
        setClaimedCounts(new Map(selectedSale.lines.map((line, index) => [
          index,
          Math.max(line.claimedQuantity ?? 0, savedCounts.get(index) ?? 0),
        ])))
        return
      }
      const failures = results.flatMap((result) => (
        result.status === 'rejected' ? [result.reason] : []
      ))
      const notFoundOnly = failures.length > 0 && failures.every((error) => (
        error instanceof VentasServiceError && error.status === 404
      ))
      const expiredError = failures.find((error) => (
        error instanceof VentasServiceError && error.status === 410
      ))
      const failure = failures.find((error) => (
        !(error instanceof VentasServiceError && error.status === 404)
      ))
      if (expiredError instanceof VentasServiceError) {
        setSearchError(expiredError.message)
        setSearchStatus(410)
      } else if (notFoundOnly) {
        setSearchError('Venta no encontrada.')
        setSearchStatus(404)
      } else {
        setSearchError(failure instanceof Error
          ? failure.message
          : 'No fue posible buscar la venta. Intenta de nuevo.')
        setSearchStatus(failure instanceof VentasServiceError ? failure.status : 500)
      }
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : 'No fue posible buscar la venta.')
      setSearchStatus(500)
    } finally {
      setIsSearching(false)
    }
  }

  const openOperation = (type: AfterSalesOperationType, lineIndex: number) => {
    setOperationError('')
    setOperation({ type, lineIndex })
  }

  const registerOperation = async (details: {
    newProductId?: string
    returnedCondition?: 'good' | 'defective'
    defectDescription?: string
    deliverReplacement?: boolean
  }) => {
    if (!sale || !operation || isSubmitting) return
    setIsSubmitting(true)
    setOperationError('')
    setOperationFieldErrors({})
    setNotificationError('')
    try {
      const record = await registerAfterSalesOperation({
        type: operation.type,
        sale,
        lineIndex: operation.lineIndex,
        actorName: user.name,
        ...(details.newProductId
          ? {
            newProductName: products.find((product) => product.id === details.newProductId)?.name,
          }
          : {}),
        ...details,
      })
      setNotificationError('')
      try {
        await recordDemoAuditEntry({
          userName: user.name,
          userRole: user.role,
          store: record.localName,
          action: record.type,
          detail: `${record.type} registrada en venta #${record.saleNumber}: ${record.returnedProductName}`,
        })
      } catch {
        setNotificationError('La operación quedó registrada, pero no se pudo actualizar la bitácora.')
      }
      try {
        if (isAfterSalesDemoEnabled()) {
          createDemoAfterSalesNotification({
            type: record.type,
            saleNumber: record.saleNumber,
            localId: record.localId,
            localName: record.localName,
          })
          if (record.type === 'Cambio' && record.returnedCondition === 'defective') {
            createDemoAfterSalesNotification({
              type: 'Garantía',
              saleNumber: record.saleNumber,
              localId: record.localId,
              localName: record.localName,
            })
          }
        }
        await reloadNotifications()
      } catch (error) {
        setNotificationError((current) => [
          current,
          error instanceof Error
            ? `No se pudo confirmar la notificación en el panel: ${error.message}`
            : 'No se pudo confirmar la notificación en el panel.',
        ].filter(Boolean).join(' '))
      }
      showToast(
        operation.type === 'Cambio' ? 'Cambio registrado' : 'Garantía registrada',
        'success',
      )
      setOperation(null)
      const refreshedCounts = getAfterSalesClaimCounts(sale.saleNumber)
      setClaimedCounts(new Map(sale.lines.map((line, index) => [
        index,
        Math.max(
          line.claimedQuantity ?? 0,
          refreshedCounts.get(index) ?? 0,
          (claimedCounts.get(index) ?? 0) + Number(index === operation.lineIndex),
        ),
      ])))
      setProductReloadVersion((version) => version + 1)
      postventaList.reload()
    } catch (error) {
      const message = error instanceof AfterSalesServiceError
        ? error.message
        : 'No fue posible registrar el cambio o la garantía.'
      setOperationError(message)
      setOperationFieldErrors(error instanceof AfterSalesServiceError ? error.fieldErrors : {})
      if (error instanceof AfterSalesServiceError && error.status >= 500) {
        showToast(message, 'error', {
          label: 'Reintentar',
          onClick: () => { void registerOperation(details) },
        })
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isOwner && localSelection.isLoadingLocals && !localOptions.length) {
    return <div className="sales-activity-content"><div className="sales-activity-skeleton"><span /></div></div>
  }

  if (isOwner && localSelection.localsError) {
    return (
      <div className="sales-activity-content">
        <div className="sales-activity-error" role="alert">
          <EmptyState message={localSelection.localsError} />
          <button className="button-secondary" type="button" onClick={() => void localSelection.reloadLocals()}>
            Reintentar
          </button>
        </div>
      </div>
    )
  }

  if (!localOptions.length) {
    return (
      <div className="sales-activity-content">
        <div className="sales-activity-empty">
          <EmptyState message="No hay un local asignado o seleccionado para consultar ventas." />
        </div>
      </div>
    )
  }

  const activeLocalName = isOwner
    ? localSelection.selectedLocalId === 'all'
      ? 'Todos los locales'
      : selectedLocal?.name ?? 'el local seleccionado'
    : assignedLocalName
  const changeEnabled = true
  const warrantyEnabled = true

  return (
    <section className="after-sales-screen">
      <header className="sales-activity-heading">
        <div>
          <h1>Cambios y garantías</h1>
          <p>El plazo es el tiempo de garantía del producto, contado desde la fecha de venta.</p>
        </div>
      </header>

      <div className="after-sales-intro-grid">
        <section className="sales-activity-panel after-sales-search-panel">
          <h2>1. Busca la venta</h2>
          <p>Usa el número del recibo del cliente. Consultando: {activeLocalName}.</p>
          <form className="after-sales-search-form" onSubmit={(event) => { void handleSearch(event) }}>
            <label>
              <span aria-hidden="true">#</span>
              <span className="sr-only">Número de venta</span>
              <input
                inputMode="numeric"
                value={saleNumberInput}
                onChange={(event) => setSaleNumberInput(event.target.value)}
                placeholder="Número de venta"
                aria-label="Número de venta"
              />
            </label>
            <button className="button-primary" type="submit" disabled={!saleNumberInput.replace(/\D/g, '') || isSearching}>
              {isSearching ? 'Buscando…' : '⌕ Buscar'}
            </button>
          </form>
          <div className="after-sales-search-examples">
            <span>Prueba:</span>
            {['1048', '1012', '987'].map((number) => (
              <button
                key={number}
                type="button"
                onClick={() => { void handleSearch(undefined, number) }}
                disabled={isSearching}
              >
                #{number}
              </button>
            ))}
          </div>

          {isSearching && <div className="sales-activity-skeleton" role="status" aria-label="Buscando venta"><span /><span /></div>}
          {visibleSearchError && (
            <div className={searchStatus === 500 ? 'sales-activity-error' : 'after-sales-search-message'} role="alert">
              <EmptyState message={visibleSearchError} />
              {searchStatus === 410 && (
                <span className="after-sales-badge is-expired">Garantía vencida</span>
              )}
              {searchStatus !== 404 && searchStatus !== 410 && (
                <button className="button-secondary" type="button" onClick={() => { void handleSearch(undefined) }}>
                  Reintentar
                </button>
              )}
            </div>
          )}
          {visibleSale && (
            <div className="after-sales-sale-result">
              <header className="after-sales-sale-heading">
                <strong>Venta #{visibleSale.saleNumber}</strong>
                <span>Fecha: <b>{formatSaleDate(visibleSale.soldAt)}</b> · {visibleSale.localName || 'Local'}</span>
              </header>
              <h3>2. Elige el producto</h3>
              {isCancelledSale(visibleSale.status) && (
                <p className="after-sales-expired-message" role="alert">
                  No se pueden registrar cambios ni garantías para una venta anulada.
                </p>
              )}
              <div className="after-sales-product-list">
                {visibleSale.lines.map((line, index) => (
                  <SaleLineCard
                    key={`${line.productId ?? line.productName}-${index}`}
                    sale={visibleSale}
                    line={line}
                    lineIndex={index}
                    claimedQuantity={claimedCounts.get(index) ?? line.claimedQuantity ?? 0}
                    changeEnabled={changeEnabled}
                    warrantyEnabled={warrantyEnabled}
                    onAction={openOperation}
                  />
                ))}
              </div>
            </div>
          )}
        </section>

        <aside className="sales-activity-panel after-sales-how-it-works">
          <h2>Cómo funciona</h2>
          <ul>
            <li><span>⇄</span><p><strong>Cambio:</strong> si el nuevo producto vale más, el cliente paga la diferencia; si vale menos, se le devuelve.</p></li>
            <li><span>▣</span><p>El producto devuelto en buen estado vuelve al stock; si tiene defecto, se registra como garantía.</p></li>
            <li><span>◈</span><p><strong>Garantía:</strong> defecto de fábrica. El reemplazo sale del stock disponible sin generar ingreso.</p></li>
            <li><span>♟</span><p>El Dueño recibe un aviso por cada cambio y garantía.</p></li>
          </ul>
        </aside>
      </div>

      <section className="sales-activity-panel after-sales-history-panel">
        <header>
          <h2>{isOwner ? 'Cambios y garantías registrados' : `Registrados en ${assignedLocalName}`}</h2>
          <form
            className="postventa-history-filters"
            onSubmit={(event) => {
              event.preventDefault()
              if (!historyFrom || !historyTo || historyFrom > historyTo) {
                setHistoryRangeError('Selecciona un rango de fechas válido.')
                return
              }
              setHistoryRangeError('')
              setAppliedHistoryRange({ from: historyFrom, to: historyTo })
            }}
          >
            <label>
              Desde
              <input type="date" value={historyFrom} max={historyTo || undefined} onChange={(event) => setHistoryFrom(event.target.value)} />
            </label>
            <label>
              Hasta
              <input type="date" value={historyTo} min={historyFrom || undefined} max={today} onChange={(event) => setHistoryTo(event.target.value)} />
            </label>
            <button className="button-primary" type="submit">Consultar</button>
          </form>
          {historyRangeError && <p className="form-error" role="alert">{historyRangeError}</p>}
        </header>
        {notificationError && <p className="sales-activity-error" role="status">{notificationError}</p>}
        {isLoadingHistory ? (
          <div className="sales-activity-skeleton" role="status" aria-label="Cargando historial"><span /><span /></div>
        ) : historyError ? (
          <div className="sales-activity-error" role="alert">
            <EmptyState message={historyError} />
            {historyError.includes('disponible') ? null : (
              <button className="button-secondary" type="button" onClick={postventaList.reload}>
                Reintentar
              </button>
            )}
          </div>
        ) : (
          <AfterSalesHistory records={records} />
        )}
      </section>

      {operation && visibleSale && (
        <AfterSalesOperationModal
          type={operation.type}
          sale={visibleSale}
          lineIndex={operation.lineIndex}
          products={products}
          isLoadingProducts={isLoadingProducts}
          productsError={productsError}
          error={operationError}
          fieldErrors={operationFieldErrors}
          isSubmitting={isSubmitting}
          onRetryProducts={() => setProductReloadVersion((version) => version + 1)}
          onClose={() => {
            if (isSubmitting) return
            setOperation(null)
            setOperationError('')
          }}
          onSubmit={(details) => { void registerOperation(details) }}
        />
      )}
    </section>
  )
}
