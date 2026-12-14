import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../../shared/hooks/useAuth'
import { recordDemoAuditEntry } from '../../users/api/usersService'
import { useLocalSelection } from '../../../shared/hooks/useLocalSelection'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { useToast } from '../../../shared/ui/toast/useToast'
import { findDemoAccountByDocument } from '../../identity/demo/demoCredentials'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { listPaymentMethods, VentasServiceError } from '../../ventas/api/ventasService'
import type { PaymentMethodRecord } from '../../ventas/types'
import { CashCloseHistory, CashClosePanel } from '../components/CashCloseSection'
import { useCashDashboard } from '../hooks/useCashDashboard'
import { useCashClose } from '../hooks/useCashClose'
import { useWithdrawal } from '../hooks/useWithdrawal'
import { WithdrawalModal } from '../components/WithdrawalModal'
import type { CashMovement, WithdrawalMetadata, WithdrawalRequest } from '../types'

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

function formatTime(movement: CashMovement) {
  if (movement.time) return movement.time
  const date = new Date(movement.recordedAt)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function CashSkeleton() {
  return (
    <div className="cash-skeleton" role="status" aria-label="Cargando caja">
      {Array.from({ length: 4 }, (_, index) => <span key={index} />)}
    </div>
  )
}

function MovementList({ movements }: { movements: CashMovement[] }) {
  return (
    <>
      <div className="cash-movements-table-wrap">
        <table className="cash-movements-table">
          <thead>
            <tr>
              <th>Hora</th>
              <th>Movimiento</th>
              <th>Detalle</th>
              <th>Medio de pago</th>
              <th className="cash-amount-cell">Monto</th>
            </tr>
          </thead>
          <tbody>
            {movements.map((movement) => (
              <tr key={movement.id}>
                <td>{formatTime(movement)}</td>
                <td>
                  <span className={`cash-movement-badge ${movement.direction}`}>
                    {movement.direction === 'expense' ? 'Egreso' : 'Ingreso'}
                  </span>
                </td>
                <td>{movement.concept}</td>
                <td>{movement.paymentMethodName}</td>
                <td className={`cash-amount-cell ${movement.direction === 'expense' ? 'is-expense' : ''}`}>
                  <strong>{movement.direction === 'expense' ? '−' : ''}{formatCurrency(movement.amount)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="cash-movement-cards">
        {movements.map((movement) => (
          <article className="cash-movement-card" key={movement.id}>
            <header>
              <span className={`cash-movement-badge ${movement.direction}`}>
                {movement.direction === 'expense' ? 'Egreso' : 'Ingreso'}
              </span>
              <time>{formatTime(movement)}</time>
            </header>
            <strong className="cash-movement-card-concept">{movement.concept}</strong>
            <span className="cash-movement-card-payment">{movement.paymentMethodName}</span>
            <footer className={movement.direction === 'expense' ? 'is-expense' : ''}>
              {movement.direction === 'expense' ? '−' : ''}{formatCurrency(movement.amount)}
            </footer>
          </article>
        ))}
      </div>
    </>
  )
}

export function WithdrawalScreen() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const localSelection = useLocalSelection()
  const isOwner = user?.role !== 'ENCARGADO'
  const demoAccount = user && isDemoAuthEnabled
    ? findDemoAccountByDocument(user.documentNumber)
    : undefined
  const assignedLocalId = user?.assignedStoreId ?? demoAccount?.assignedStoreId ?? ''
  const assignedLocalName = user?.assignedStore ?? demoAccount?.assignedStore ?? 'Local asignado'
  const [isWithdrawalOpen, setIsWithdrawalOpen] = useState(false)
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodRecord[]>([])
  const [isLoadingPaymentMethods, setIsLoadingPaymentMethods] = useState(true)
  const [paymentMethodsError, setPaymentMethodsError] = useState('')
  const cashLocals = useMemo(
    () => localSelection.locals.filter((local) => local.status === 'active'),
    [localSelection.locals],
  )
  const globalLocalId = cashLocals.some((local) => local.id === localSelection.selectedLocalId)
    ? localSelection.selectedLocalId
    : ''
  const selectedLocalId = isOwner
    ? globalLocalId || cashLocals[0]?.id || ''
    : assignedLocalId
  const selectedLocal = cashLocals.find((local) => local.id === selectedLocalId)
  const localName = isOwner ? selectedLocal?.name ?? '' : assignedLocalName
  const cash = useCashDashboard(selectedLocalId, localName)
  const cashClose = useCashClose(
    selectedLocalId,
    localName || assignedLocalName,
    user?.name ?? 'Usuario',
    cash.dashboard.cashSales + cash.dashboard.transfers - cash.dashboard.expenses,
  )
  const withdrawal = useWithdrawal()

  const loadPaymentMethods = useCallback(async () => {
    try {
      setPaymentMethods(await listPaymentMethods())
    } catch (error) {
      setPaymentMethodsError(error instanceof VentasServiceError
        ? error.message
        : 'No fue posible cargar los medios de pago.')
    } finally {
      setIsLoadingPaymentMethods(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    listPaymentMethods()
      .then((methods) => {
        if (active) setPaymentMethods(methods)
      })
      .catch((error: unknown) => {
        if (active) {
          setPaymentMethodsError(error instanceof VentasServiceError
            ? error.message
            : 'No fue posible cargar los medios de pago.')
        }
      })
      .finally(() => {
        if (active) setIsLoadingPaymentMethods(false)
      })
    return () => {
      active = false
    }
  }, [])

  const retryPaymentMethods = () => {
    setIsLoadingPaymentMethods(true)
    setPaymentMethodsError('')
    void loadPaymentMethods()
  }

  const handleOwnerLocalChange = (nextLocalId: string) => {
    localSelection.setSelectedLocalId(nextLocalId)
  }

  const handleWithdrawal = async (
    request: WithdrawalRequest,
    metadata: WithdrawalMetadata,
  ) => {
    const movement = await withdrawal.submit(
      request,
      metadata,
      cash.dashboard.expectedCash,
    )
    if (!movement) return
    cash.addMovement(movement)
    try {
      await recordDemoAuditEntry({
        userName: user?.name ?? 'Usuario',
        userRole: user?.role ?? 'DUEÑO_PRINCIPAL',
        store: localName || assignedLocalName,
        action: 'Caja',
        detail: `Registró un retiro de $${request.amount.toLocaleString('es-CO')} por ${metadata.paymentMethodName}`,
      })
    } catch {
      showToast('Retiro registrado, pero no se pudo actualizar la bitácora.', 'error')
    }
    setIsWithdrawalOpen(false)
    showToast('Retiro registrado', 'success')
  }

  if (isOwner && localSelection.isLoadingLocals) return <CashSkeleton />
  if (isOwner && localSelection.localsError) {
    return (
      <section className="cash-page">
        <EmptyState message={localSelection.localsError} />
        <button className="button-secondary" type="button" onClick={() => void localSelection.reloadLocals()}>
          Reintentar
        </button>
      </section>
    )
  }
  if (!selectedLocalId) {
    return (
      <section className="cash-page">
        <EmptyState message={isOwner
          ? 'No hay locales disponibles para consultar la caja.'
          : 'No tienes un local asignado para consultar la caja.'}
        />
      </section>
    )
  }
  if (cash.isLoading && !cash.dashboard.movements.length) return <CashSkeleton />

  return (
    <section className="cash-page" aria-labelledby="cash-page-title">
      <header className="cash-page-heading">
        <div>
          <h1 id="cash-page-title">Caja</h1>
          <p>Resumen y movimientos del día en {localName || 'el local asignado'}.</p>
        </div>
        <div className="cash-page-actions">
          {isOwner
            ? (
              <label className="cash-local-select">
                <span>Local</span>
                <select
                  aria-label="Seleccionar local de caja"
                  value={selectedLocalId}
                  onChange={(event) => handleOwnerLocalChange(event.target.value)}
                >
                  {cashLocals.map((local) => (
                    <option key={local.id} value={local.id}>{local.name}</option>
                  ))}
                </select>
              </label>
            )
            : <span className="cash-assigned-local">{localName}</span>}
          <button
            className="button-primary cash-withdrawal-open-button"
            type="button"
            disabled={cash.isLoading || Boolean(cash.error)}
            onClick={() => {
              withdrawal.clearErrors()
              setIsWithdrawalOpen(true)
            }}
          >
            Registrar retiro
          </button>
        </div>
      </header>

      {!cash.error && (
        <div className="cash-summary-grid" aria-label="Resumen de caja">
          <article className="cash-summary-card">
            <span>Ventas en efectivo</span>
            <strong>{formatCurrency(cash.dashboard.cashSales)}</strong>
            <small>Dinero recibido en efectivo hoy</small>
          </article>
          <article className="cash-summary-card">
            <span>Ventas por transferencia</span>
            <strong>{formatCurrency(cash.dashboard.transfers)}</strong>
            <small>No incrementan el efectivo físico</small>
          </article>
          <article className="cash-summary-card">
            <span>Egresos de hoy</span>
            <strong className="is-expense">{formatCurrency(cash.dashboard.expenses)}</strong>
            <small>Incluye los retiros registrados</small>
          </article>
          <article className="cash-summary-card cash-summary-card-emphasis">
            <span>Efectivo esperado en caja</span>
            <strong>{formatCurrency(cash.dashboard.expectedCash)}</strong>
            <small>Efectivo recibido menos retiros en efectivo</small>
          </article>
        </div>
      )}

      <div className="cash-content-grid">
        <section className="cash-movements-panel" aria-labelledby="cash-movements-title">
          <header>
            <div>
              <h2 id="cash-movements-title">Movimientos de hoy</h2>
              <p>Ingresos y egresos registrados en este local.</p>
            </div>
            {cash.isLoading && <span className="cash-refresh-indicator" role="status">Actualizando…</span>}
          </header>
          {cash.error
            ? (
              <div className="cash-load-error" role="alert">
                <EmptyState message={cash.error} />
                <button className="button-secondary" type="button" onClick={cash.reload}>Reintentar</button>
              </div>
            )
            : cash.dashboard.movements.length
              ? <MovementList movements={cash.dashboard.movements} />
              : <EmptyState message="Sin movimientos registrados hoy" />}
        </section>
        <CashClosePanel close={cashClose} isLoadingDashboard={cash.isLoading} />
      </div>

      {isOwner && <CashCloseHistory close={cashClose} />}

      {isWithdrawalOpen && (
        <WithdrawalModal
          localId={selectedLocalId}
          localName={localName || assignedLocalName}
          availableCash={cash.dashboard.expectedCash}
          actorLabel={isOwner ? 'Dueño' : 'Encargado'}
          paymentMethods={paymentMethods}
          isLoadingPaymentMethods={isLoadingPaymentMethods}
          paymentMethodsError={paymentMethodsError}
          isSubmitting={withdrawal.isSubmitting}
          error={withdrawal.error}
          fieldErrors={withdrawal.fieldErrors}
          onRetryPaymentMethods={retryPaymentMethods}
          onClose={() => setIsWithdrawalOpen(false)}
          onSubmit={(request, metadata) => void handleWithdrawal(request, metadata)}
          onClearErrors={withdrawal.clearErrors}
        />
      )}
    </section>
  )
}
