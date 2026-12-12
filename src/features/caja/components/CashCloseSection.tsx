import { useState, type FormEvent } from 'react'
import { EmptyState } from '../../../shared/layout/EmptyState'
import type { CashClosure } from '../types'
import type { useCashClose } from '../hooks/useCashClose'

type CashCloseState = ReturnType<typeof useCashClose>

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
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

function formatDifference(value: number) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${formatCurrency(Math.abs(value))}`
}

function differenceMessage(value: number) {
  if (value === 0) return { text: 'Sin diferencia', state: 'balanced' }
  return value > 0
    ? { text: `Sobran ${formatCurrency(value)}`, state: 'surplus' }
    : { text: `Faltan ${formatCurrency(Math.abs(value))}`, state: 'shortage' }
}

function ClosureResult({ closure }: { closure: CashClosure }) {
  const balanced = closure.difference === 0
  const message = differenceMessage(closure.difference)
  return (
    <div className={`cash-close-result${balanced ? ' is-balanced' : ' has-difference'}`}>
      <h3>{balanced ? 'Caja cuadrada' : 'Caja con diferencia'}</h3>
      <dl>
        <div><dt>Esperado</dt><dd>{formatCurrency(closure.expectedAmount)}</dd></div>
        <div><dt>Contado</dt><dd>{formatCurrency(closure.countedAmount)}</dd></div>
        <div>
          <dt>Diferencia</dt>
          <dd className={`cash-close-difference ${message.state}`}>
            {formatDifference(closure.difference)}
          </dd>
        </div>
      </dl>
      <p>Cerrado por {closure.closedBy}</p>
    </div>
  )
}

export function CashClosePanel({
  close,
  isLoadingDashboard,
}: {
  close: CashCloseState
  isLoadingDashboard: boolean
}) {
  const [counted, setCounted] = useState('')
  const countedAmount = Number(counted)
  const difference = counted === '' || !Number.isFinite(countedAmount)
    ? null
    : countedAmount - close.expectedAmount
  const canSubmit = counted !== ''
    && Number.isFinite(countedAmount)
    && countedAmount >= 0
    && !close.isLoadingExpected
    && !close.expectedError
    && !close.isLoadingHistory
    && !close.todayClosure
    && !isLoadingDashboard
    && !close.isSubmitting

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit) return
    void close.submit(countedAmount)
  }

  return (
    <section className="cash-close-panel" aria-labelledby="cash-close-title">
      <h2 id="cash-close-title">Cierre de caja del día</h2>
      <p className="cash-close-description">
        Registra el total de efectivo y transferencias contado al final de la jornada.
      </p>
      {close.todayClosure
        ? <ClosureResult closure={close.todayClosure} />
        : close.expectedError
          ? (
            <div className="cash-close-load-error" role="alert">
              <p>{close.expectedError}</p>
              <button type="button" className="button-secondary" onClick={close.reload}>Reintentar</button>
            </div>
          )
          : close.isLoadingExpected || isLoadingDashboard
            ? <div className="cash-close-loading" role="status">Calculando total esperado…</div>
            : (
              <form className="cash-close-form" onSubmit={handleSubmit} noValidate>
                <div className="cash-close-expected">
                  <span>Total esperado de caja</span>
                  <strong>{formatCurrency(close.expectedAmount)}</strong>
                </div>
                <p className="cash-close-form-note">
                  Incluye ventas en efectivo y transferencias, menos egresos del día.
                </p>
                <label className="cash-close-count-field" htmlFor="cash-close-counted">
                  Total contado
                  <input
                    id="cash-close-counted"
                    name="monto_contado"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    placeholder="$ 0"
                    value={counted}
                    disabled={close.isSubmitting || close.isLoadingHistory}
                    aria-invalid={Boolean(close.fieldErrors.countedAmount)}
                    aria-describedby={close.fieldErrors.countedAmount
                      ? 'cash-close-counted-error'
                      : 'cash-close-difference'}
                    onChange={(event) => {
                      setCounted(event.target.value)
                      close.clearErrors()
                    }}
                  />
                  {close.fieldErrors.countedAmount && (
                    <small id="cash-close-counted-error" className="form-error">
                      {close.fieldErrors.countedAmount}
                    </small>
                  )}
                </label>
                <div className="cash-close-difference-row" id="cash-close-difference" aria-live="polite">
                  <span>Diferencia</span>
                  {difference === null
                    ? <strong>—</strong>
                    : (
                      <strong>
                        <span className={`cash-close-badge ${differenceMessage(difference).state}`}>
                          {differenceMessage(difference).text}
                        </span>
                      </strong>
                    )}
                </div>
                {close.error && <p className="cash-close-error" role="alert">{close.error}</p>}
                <button className="button-primary cash-close-submit" type="submit" disabled={!canSubmit}>
                  {close.isSubmitting && <span className="spinner" aria-hidden="true" />}
                  {close.isSubmitting ? 'Registrando…' : 'Registrar cierre'}
                </button>
                {close.isLoadingHistory && (
                  <small className="cash-close-wait" role="status">Verificando cierres del día…</small>
                )}
              </form>
            )}
    </section>
  )
}

function CashClosureCards({ closures }: { closures: CashClosure[] }) {
  return (
    <div className="cash-closure-cards">
      {closures.map((closure) => {
        const balanced = closure.difference === 0
        return (
          <article className="cash-closure-card" key={`${closure.localId}-${closure.id}`}>
            <header>
              <strong>{formatDate(closure.closureDate)}</strong>
              <span className={`cash-close-badge ${balanced ? 'balanced' : 'difference'}`}>
                {balanced ? 'Cuadrada' : 'Con diferencia'}
              </span>
            </header>
            <span className="cash-closure-card-local">{closure.localName}</span>
            <dl>
              <div><dt>Esperado</dt><dd>{formatCurrency(closure.expectedAmount)}</dd></div>
              <div><dt>Contado</dt><dd>{formatCurrency(closure.countedAmount)}</dd></div>
              <div>
                <dt>Diferencia</dt>
                <dd className={closure.difference === 0 ? '' : 'has-difference'}>
                  {formatDifference(closure.difference)}
                </dd>
              </div>
            </dl>
            <footer>Cerró {closure.closedBy}</footer>
          </article>
        )
      })}
    </div>
  )
}

export function CashCloseHistory({
  close,
}: {
  close: CashCloseState
}) {
  return (
    <section className="cash-close-history" aria-labelledby="cash-close-history-title">
      <header>
        <h2 id="cash-close-history-title">Historial de cierres</h2>
      </header>
      {close.isLoadingHistory
        ? <div className="cash-close-history-loading" role="status">Cargando historial…</div>
        : close.historyError
          ? (
            <div className="cash-close-history-error" role="alert">
              <EmptyState message={close.historyError} />
              <button type="button" className="button-secondary" onClick={close.reload}>Reintentar</button>
            </div>
          )
          : close.closures.length
            ? (
              <>
                <div className="cash-close-history-table-wrap">
                  <table className="cash-close-history-table">
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Local</th>
                        <th>Esperado</th>
                        <th>Contado</th>
                        <th>Diferencia</th>
                        <th>Cerró</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {close.closures.map((closure) => {
                        const balanced = closure.difference === 0
                        return (
                          <tr key={`${closure.localId}-${closure.id}`}>
                            <td>{formatDate(closure.closureDate)}</td>
                            <td>{closure.localName}</td>
                            <td>{formatCurrency(closure.expectedAmount)}</td>
                            <td>{formatCurrency(closure.countedAmount)}</td>
                            <td className={balanced ? '' : 'has-difference'}>
                              {formatDifference(closure.difference)}
                            </td>
                            <td>{closure.closedBy}</td>
                            <td>
                              <span className={`cash-close-badge ${balanced ? 'balanced' : 'difference'}`}>
                                {balanced ? 'Cuadrada' : 'Con diferencia'}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <CashClosureCards closures={close.closures} />
              </>
            )
            : <EmptyState message="Aún no hay cierres registrados para este local." />}
    </section>
  )
}
