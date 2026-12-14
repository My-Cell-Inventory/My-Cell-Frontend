import { useEffect, useMemo, useState } from 'react'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useLocalSelection } from '../../../shared/hooks/useLocalSelection'
import { useToast } from '../../../shared/ui/toast/useToast'
import { recordDemoAuditEntry } from '../../users/api/usersService'
import { findDemoAccountByDocument } from '../../identity/demo/demoCredentials'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { LocalesServiceError } from '../../locales/api/localesService'
import type { LocalRecord } from '../../locales/types'
import {
  closePhysicalInventory,
  createPhysicalInventory,
  getManagerPhysicalInventoryResult,
  getPhysicalInventoryResults,
  listPhysicalInventoryRecords,
  loadPhysicalInventoryCountData,
} from '../api/inventariosFisicosService'
import {
  PhysicalInventoryServiceError,
  type PhysicalInventoryCloseRequest,
  type PhysicalInventoryComparisonLine,
  type PhysicalInventoryCountRequest,
  type PhysicalInventoryField,
  type PhysicalInventoryLine,
  type PhysicalInventoryManagerResult,
  type PhysicalInventoryRecord,
  type PhysicalInventoryRequest,
} from '../types'
import { getPhysicalCountDifference, summarizePhysicalCount } from '../utils/physicalInventoryCalculations'

const inventoryPeriodDays = 180
const noRecords: PhysicalInventoryRecord[] = []

interface ActiveCount extends PhysicalInventoryCountRequest {
  lastInventoryDate?: string
}

interface ComparisonLoadState {
  key: string
  lines: PhysicalInventoryComparisonLine[]
  error: string
}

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

function addDays(value: string, days: number) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

function daysBetween(from: string, to: string) {
  const [fromYear, fromMonth, fromDay] = from.split('-').map(Number)
  const [toYear, toMonth, toDay] = to.split('-').map(Number)
  const fromDate = Date.UTC(fromYear, fromMonth - 1, fromDay)
  const toDate = Date.UTC(toYear, toMonth - 1, toDay)
  return Math.round((toDate - fromDate) / 86_400_000)
}

function formatDate(value: string) {
  const date = new Date(`${value}T12:00:00-05:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'medium',
  }).format(date)
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

function getLatestRecord(records: PhysicalInventoryRecord[], localId: string) {
  return records
    .filter((record) => record.localId === localId)
    .sort((left, right) => right.date.localeCompare(left.date))[0]
}

function DifferenceBadge({ line }: { line: PhysicalInventoryLine }) {
  const difference = getPhysicalCountDifference(line)
  if (difference === null) return <span className="physical-count-status is-pending">Sin contar</span>
  if (difference < 0) return <span className="physical-count-status is-shortage">Faltan {Math.abs(difference)}</span>
  if (difference > 0) return <span className="physical-count-status is-surplus">Sobran {difference}</span>
  return <span className="physical-count-status is-balanced">Cuadra</span>
}

function ComparisonBadge({ line }: { line: PhysicalInventoryComparisonLine }) {
  if (line.difference < 0) {
    return <span className="physical-count-status is-shortage">Faltan {Math.abs(line.difference)}</span>
  }
  if (line.difference > 0) {
    return <span className="physical-count-status is-surplus">Sobran {line.difference}</span>
  }
  return <span className="physical-count-status is-balanced">Cuadra</span>
}

function getLineInputError(line: PhysicalInventoryLine) {
  if (line.countedQuantity === null) return undefined
  if (!Number.isInteger(line.countedQuantity) || line.countedQuantity < 0) {
    return 'Ingresa una cantidad entera igual o mayor a 0.'
  }
  return undefined
}

function ResultTypeBadge({ resultType }: { resultType: PhysicalInventoryRecord['resultType'] }) {
  return (
    <span className={`physical-result-badge ${resultType === 'charge' ? 'is-shortage' : 'is-balanced'}`}>
      {resultType === 'charge' ? 'A cargo del Encargado' : 'A favor del Encargado'}
    </span>
  )
}

function ResultTypeLabel({ record }: { record: PhysicalInventoryRecord }) {
  return <ResultTypeBadge resultType={record.resultType} />
}

function getDueLabel(lastDate: string | undefined, today: string) {
  if (!lastDate) return { text: 'Primer inventario pendiente', state: 'is-muted' }
  const daysUntil = daysBetween(today, addDays(lastDate, inventoryPeriodDays))
  if (daysUntil < 0) return { text: `Vencido hace ${Math.abs(daysUntil)} días`, state: 'is-shortage' }
  if (daysUntil <= 15) return { text: daysUntil === 0 ? 'Toca hoy' : `Toca en ${daysUntil} días`, state: 'is-warning' }
  return { text: `Faltan ${daysUntil} días`, state: 'is-muted' }
}

function getCountErrorMessage(error: unknown) {
  if (error instanceof PhysicalInventoryServiceError || error instanceof LocalesServiceError) {
    return error.message
  }
  return 'No fue posible cargar el conteo físico. Intenta de nuevo.'
}

function getManagerResultErrorMessage(error: unknown) {
  if (error instanceof PhysicalInventoryServiceError && error.status === 403) {
    return 'No tienes permiso para consultar el resultado del inventario.'
  }
  if (error instanceof PhysicalInventoryServiceError) return error.message
  return 'No fue posible cargar el resultado del inventario. Intenta de nuevo.'
}

function physicalInventoryCardLabel(record: PhysicalInventoryRecord) {
  return `${formatDate(record.date)} · ${record.shortageProducts} faltantes · ${record.surplusProducts} sobrantes`
}

function ManagerInventoryResultCard({ result }: { result: PhysicalInventoryManagerResult }) {
  return (
    <article className="physical-manager-result" aria-live="polite">
      <header>
        <div>
          <span className="physical-eyebrow">INVENTARIO CERRADO</span>
          {result.date && <p>Registrado el {formatDate(result.date)}</p>}
        </div>
        <ResultTypeBadge resultType={result.resultType} />
      </header>
      <div className="physical-manager-result-amount">
        <span>Monto resultante</span>
        <strong>{formatCurrency(result.finalAmount)}</strong>
      </div>
      <div className="physical-manager-result-observation">
        <span>Observación del Dueño</span>
        <p>{result.observation || 'Sin observación registrada.'}</p>
      </div>
    </article>
  )
}

export function PhysicalCountScreen() {
  const { user } = useAuth()
  const {
    locals,
    selectedLocalId,
    isLoadingLocals,
    localsError,
    reloadLocals,
  } = useLocalSelection()
  const { showToast } = useToast()
  const demoAccount = user && isDemoAuthEnabled
    ? findDemoAccountByDocument(user.documentNumber)
    : undefined
  const isOwner = user?.role !== 'ENCARGADO'
  const assignedLocalId = user?.assignedStoreId ?? demoAccount?.assignedStoreId ?? ''
  const assignedLocalName = user?.assignedStore ?? demoAccount?.assignedStore ?? 'Local asignado'
  const [records, setRecords] = useState<PhysicalInventoryRecord[]>(noRecords)
  const [isLoadingHistory, setIsLoadingHistory] = useState(
    isOwner || Boolean(assignedLocalId),
  )
  const [historyError, setHistoryError] = useState(
    !isOwner && !assignedLocalId
      ? 'No tienes un local asignado para consultar el resultado del inventario.'
      : '',
  )
  const [historyErrorStatus, setHistoryErrorStatus] = useState<number | null>(null)
  const [managerResult, setManagerResult] = useState<PhysicalInventoryManagerResult | null>(null)
  const [historyReload, setHistoryReload] = useState(0)
  const [activeCount, setActiveCount] = useState<ActiveCount | null>(null)
  const [pendingLocal, setPendingLocal] = useState<Pick<LocalRecord, 'id' | 'name'> | null>(null)
  const [isLoadingCount, setIsLoadingCount] = useState(false)
  const [countLoadError, setCountLoadError] = useState('')
  const [countError, setCountError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [createdInventoryId, setCreatedInventoryId] = useState('')
  const [submittedCount, setSubmittedCount] = useState<ActiveCount | null>(null)
  const [comparisonLoadState, setComparisonLoadState] = useState<ComparisonLoadState | null>(null)
  const [comparisonReload, setComparisonReload] = useState(0)
  const [workflowStep, setWorkflowStep] = useState<'results' | 'close'>('results')
  const [closeError, setCloseError] = useState('')
  const [finalAmount, setFinalAmount] = useState('')
  const [resultType, setResultType] = useState<PhysicalInventoryCloseRequest['resultType']>('charge')
  const [observation, setObservation] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<PhysicalInventoryField, string>>>({})
  const [countErrors, setCountErrors] = useState<Record<string, string>>({})
  const [completedRecord, setCompletedRecord] = useState<PhysicalInventoryRecord | null>(null)
  const today = todayInBogota()
  const amountValue = Number(finalAmount)
  const amountInvalid = !finalAmount.trim() || !Number.isInteger(amountValue) || amountValue < 0

  useEffect(() => {
    let active = true
    if (!isOwner && !assignedLocalId) {
      return () => { active = false }
    }

    const loadInventory = async () => {
      try {
        if (isOwner) {
          const loadedRecords = await listPhysicalInventoryRecords()
          if (active) setRecords(loadedRecords)
        } else {
          const loadedResult = await getManagerPhysicalInventoryResult(assignedLocalId)
          if (active) setManagerResult(loadedResult)
        }
        if (!active) return
        setHistoryError('')
        setHistoryErrorStatus(null)
      } catch (error: unknown) {
        if (!active) return
        if (error instanceof PhysicalInventoryServiceError) {
          setHistoryErrorStatus(error.status)
          if (!isOwner && error.status === 403) showToast('No tienes permiso', 'error')
        } else {
          setHistoryErrorStatus(500)
        }
        setHistoryError(isOwner ? getCountErrorMessage(error) : getManagerResultErrorMessage(error))
      } finally {
        if (active) setIsLoadingHistory(false)
      }
    }

    void loadInventory()
    return () => { active = false }
  }, [assignedLocalId, historyReload, isOwner, showToast])

  const comparisonRequestKey = `${createdInventoryId}:${comparisonReload}`
  const currentComparison = comparisonLoadState?.key === comparisonRequestKey
    ? comparisonLoadState
    : null

  useEffect(() => {
    if (!createdInventoryId) return
    let active = true
    void getPhysicalInventoryResults(createdInventoryId)
      .then((lines) => {
        if (active) {
          setComparisonLoadState({ key: comparisonRequestKey, lines, error: '' })
        }
      })
      .catch((error: unknown) => {
        if (!active) return
        const message = error instanceof Error
          ? error.message
          : 'No fue posible cargar los resultados del inventario físico.'
        setComparisonLoadState({ key: comparisonRequestKey, lines: [], error: message })
      })
    return () => { active = false }
  }, [comparisonRequestKey, createdInventoryId])

  const retryHistory = () => {
    setHistoryError('')
    setHistoryErrorStatus(null)
    setIsLoadingHistory(true)
    setHistoryReload((value) => value + 1)
  }

  const retryComparison = () => {
    setComparisonReload((value) => value + 1)
  }

  const visibleLocals = useMemo(() => {
    if (!isOwner) return assignedLocalId ? [{ id: assignedLocalId, name: assignedLocalName }] : []
    return locals
      .filter((local) => selectedLocalId === 'all' || local.id === selectedLocalId)
      .map(({ id, name }) => ({ id, name }))
  }, [assignedLocalId, assignedLocalName, isOwner, locals, selectedLocalId])

  const countTotals = useMemo(
    () => activeCount ? summarizePhysicalCount(activeCount.lines) : null,
    [activeCount],
  )

  const startCount = async (local: Pick<LocalRecord, 'id' | 'name'>) => {
    const lastInventoryDate = getLatestRecord(records, local.id)?.date
    setPendingLocal(local)
    setIsLoadingCount(true)
    setCountLoadError('')
    setCountError('')
    setCompletedRecord(null)
    try {
      const countData = await loadPhysicalInventoryCountData(local.id, lastInventoryDate)
      setActiveCount({
        localId: local.id,
        localName: local.name,
        lastInventoryDate,
        lines: countData.products.map((product) => ({
          productId: product.id,
          productName: product.name,
          systemStock: product.stockByLocal?.[local.id] ?? 0,
          averageCost: product.averageCost,
          countedQuantity: null,
        })),
        damagedUnits: countData.damagedUnits,
        damagedCost: countData.damagedCost,
      })
      setCreatedInventoryId('')
      setSubmittedCount(null)
      setComparisonLoadState(null)
      setComparisonReload(0)
      setWorkflowStep('results')
      setCloseError('')
      setFinalAmount('')
      setResultType('charge')
      setObservation('')
      setFieldErrors({})
      setCountErrors({})
    } catch (error) {
      setCountLoadError(getCountErrorMessage(error))
    } finally {
      setIsLoadingCount(false)
    }
  }

  const setLineCount = (productId: string, value: string) => {
    setActiveCount((current) => current && ({
      ...current,
      lines: current.lines.map((line) => (
        line.productId === productId
          ? { ...line, countedQuantity: value === '' ? null : Number(value) }
          : line
      )),
    }))
    setCountErrors((current) => ({ ...current, [productId]: '' }))
    setFieldErrors((current) => ({ ...current, lines: undefined }))
    setCountError('')
  }

  const fillExample = () => {
    setActiveCount((current) => current && ({
      ...current,
      lines: current.lines.map((line, index) => {
        const adjustment = index === 2 ? -5 : index === 4 ? -1 : index === 6 ? 1 : 0
        return {
          ...line,
          countedQuantity: Math.max(0, line.systemStock + adjustment),
        }
      }),
    }))
    setCountErrors({})
    setCountError('')
  }

  const submitCount = async () => {
    if (
      !activeCount
      || isSubmitting
      || !activeCount.lines.length
      || activeCount.lines.some((line) => (
        line.countedQuantity === null
        || !Number.isInteger(line.countedQuantity)
        || line.countedQuantity < 0
      ))
    ) {
      return
    }
    setIsSubmitting(true)
    setCountError('')
    setFieldErrors({})
    setCountErrors({})
    try {
      const inventoryId = await createPhysicalInventory(activeCount)
      setSubmittedCount(activeCount)
      setCreatedInventoryId(inventoryId)
      setComparisonLoadState(null)
      setComparisonReload(0)
      setWorkflowStep('results')
      setFinalAmount('')
      setResultType('charge')
      setObservation('')
      setActiveCount(null)
      showToast('Conteo guardado', 'success')
    } catch (error) {
      if (error instanceof PhysicalInventoryServiceError) {
        setCountError(error.status === 409 ? error.message : '')
        setFieldErrors(error.fieldErrors)
        setCountErrors(error.countErrors)
        if (error.status === 500) {
          showToast(error.message, 'error', { label: 'Reintentar', onClick: () => { void submitCount() } })
        } else {
          showToast(error.message, 'error')
        }
      } else {
        const message = 'No fue posible guardar el inventario físico. Intenta de nuevo.'
        setCountError(message)
        showToast(message, 'error', { label: 'Reintentar', onClick: () => { void submitCount() } })
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const submitClose = async () => {
    if (
      !createdInventoryId
      || !submittedCount
      || !currentComparison
      || currentComparison.error
      || amountInvalid
      || isClosing
    ) {
      return
    }

    const closeRequest: PhysicalInventoryCloseRequest = {
      finalAmount: amountValue,
      resultType,
      observation: observation.trim(),
    }
    setIsClosing(true)
    setCloseError('')
    setFieldErrors({})
    try {
      await closePhysicalInventory(createdInventoryId, closeRequest)
      const resultByProduct = new Map(
        currentComparison.lines.map((line) => [line.productId, line]),
      )
      const completedLines = submittedCount.lines.map((line) => {
        const result = resultByProduct.get(line.productId)
        return result
          ? {
              ...line,
              systemStock: result.systemStock,
              countedQuantity: result.countedQuantity,
            }
          : line
      })
      const completedRequest: PhysicalInventoryRequest = {
        ...submittedCount,
        ...closeRequest,
        lines: completedLines,
      }
      const totals = summarizePhysicalCount(completedLines)
      const record: PhysicalInventoryRecord = {
        id: createdInventoryId,
        localId: completedRequest.localId,
        localName: completedRequest.localName,
        date: today,
        shortageProducts: totals.shortageProducts,
        surplusProducts: totals.surplusProducts,
        missingValue: totals.missingValue,
        finalAmount: completedRequest.finalAmount,
        resultType: completedRequest.resultType,
        damagedUnits: completedRequest.damagedUnits,
        damagedCost: completedRequest.damagedCost,
        observation: completedRequest.observation.trim(),
      }
      try {
        await recordDemoAuditEntry({
          userName: user?.name ?? 'Dueño',
          userRole: user?.role ?? 'DUEÑO_PRINCIPAL',
          store: record.localName,
          action: 'Inventario físico',
          detail: `Cerró el conteo: ${record.shortageProducts} productos faltantes, ${record.surplusProducts} sobrantes; monto ${record.finalAmount}`,
        })
      } catch {
        showToast('Inventario cerrado, pero no se pudo actualizar la bitácora.', 'error')
      }
      setRecords((current) => [record, ...current.filter((item) => item.id !== record.id)])
      setCompletedRecord(record)
      setCreatedInventoryId('')
      setSubmittedCount(null)
      setComparisonLoadState(null)
      showToast('Inventario cerrado', 'success')
    } catch (error) {
      if (error instanceof PhysicalInventoryServiceError) {
        setFieldErrors(error.fieldErrors)
        setCloseError(error.status === 409 ? error.message : '')
        if (error.status === 500) {
          showToast(error.message, 'error', { label: 'Reintentar', onClick: () => { void submitClose() } })
        } else {
          showToast(error.message, 'error')
        }
      } else {
        const message = 'No fue posible cerrar el inventario físico. Intenta de nuevo.'
        setCloseError(message)
        showToast(message, 'error', { label: 'Reintentar', onClick: () => { void submitClose() } })
      }
    } finally {
      setIsClosing(false)
    }
  }

  if (!user) return null

  if (isOwner && isLoadingLocals && !locals.length) {
    return <div className="physical-inventory-loading" role="status">Cargando locales…</div>
  }

  if (isOwner && localsError) {
    return (
      <div className="physical-inventory-empty" role="alert">
        <EmptyState message={localsError} />
        <button className="button-secondary" type="button" onClick={() => void reloadLocals()}>
          Reintentar
        </button>
      </div>
    )
  }

  if (isLoadingCount) {
    return (
      <div className="physical-inventory-loading" role="status" aria-label="Cargando productos del conteo">
        <span className="spinner" />
        Cargando productos del local…
      </div>
    )
  }

  if (countLoadError && pendingLocal) {
    return (
      <div className="physical-inventory-empty" role="alert">
        <EmptyState message={countLoadError} />
        <div className="physical-inventory-actions">
          <button className="button-secondary" type="button" onClick={() => {
            setPendingLocal(null)
            setCountLoadError('')
          }}>
            Volver
          </button>
          <button className="button-primary" type="button" onClick={() => void startCount(pendingLocal)}>
            Reintentar
          </button>
        </div>
      </div>
    )
  }

  if (completedRecord) {
    return (
      <section className="physical-inventory-screen">
        <button className="button-secondary physical-back-button" type="button" onClick={() => setCompletedRecord(null)}>
          ← Volver a inventarios físicos
        </button>
        <section className="sales-activity-panel physical-result-panel" aria-live="polite">
          <header className="damaged-panel-heading">
            <h2>Resultado del inventario · {completedRecord.localName}</h2>
            <p>Conteo guardado el {formatDate(completedRecord.date)}</p>
          </header>
          <dl className="physical-result-summary">
            <div><dt>Productos con faltante</dt><dd>{completedRecord.shortageProducts}</dd></div>
            <div><dt>Productos con sobrante</dt><dd>{completedRecord.surplusProducts}</dd></div>
            <div><dt>Valor de faltantes (costo)</dt><dd className="is-shortage">{formatCurrency(completedRecord.missingValue)}</dd></div>
            <div><dt>Dañados del periodo</dt><dd>{completedRecord.damagedUnits} · {formatCurrency(completedRecord.damagedCost)}</dd></div>
            <div><dt>Monto final</dt><dd>{formatCurrency(completedRecord.finalAmount)}</dd></div>
            <div><dt>Resultado</dt><dd><ResultTypeLabel record={completedRecord} /></dd></div>
            <div className="is-wide"><dt>Observación</dt><dd>{completedRecord.observation || '—'}</dd></div>
          </dl>
        </section>
      </section>
    )
  }

  if (createdInventoryId && submittedCount) {
    if (!currentComparison) {
      return (
        <div className="damaged-skeleton" role="status" aria-label="Cargando resultados del conteo">
          <span /><span /><span />
        </div>
      )
    }

    if (currentComparison.error) {
      return (
        <div className="physical-inventory-empty" role="alert">
          <EmptyState message={currentComparison.error} />
          <button className="button-secondary" type="button" onClick={retryComparison}>
            Reintentar
          </button>
        </div>
      )
    }

    const comparisonLines = currentComparison.lines
    const hasDifferences = comparisonLines.some((line) => line.difference !== 0)
    const shortageProducts = comparisonLines.filter((line) => line.difference < 0).length
    const surplusProducts = comparisonLines.filter((line) => line.difference > 0).length

    if (workflowStep === 'results') {
      return (
        <section className="physical-inventory-screen">
          <header className="physical-overview-heading">
            <div>
              <span className="physical-eyebrow">RESULTADOS DEL CONTEO</span>
              <h2>{submittedCount.localName}</h2>
              <p>Compara las cantidades contadas con el stock registrado.</p>
            </div>
            <span className="physical-count-progress">{comparisonLines.length} productos comparados</span>
          </header>
          <section className="sales-activity-panel physical-count-sheet">
            <header className="physical-count-sheet-heading">
              <div>
                <span className="physical-eyebrow">CONTEO VS. STOCK DEL SISTEMA</span>
                <p>Revisa las diferencias antes de registrar el cierre.</p>
              </div>
            </header>
            {!hasDifferences ? (
              <div className="physical-inventory-empty">
                <EmptyState message="Inventario cuadrado" />
              </div>
            ) : (
              <>
                <div className="physical-count-table-wrap">
                  <table className="physical-count-table">
                    <thead>
                      <tr><th>Producto</th><th>Stock sistema</th><th>Contado</th><th>Diferencia</th></tr>
                    </thead>
                    <tbody>
                      {comparisonLines.map((line) => (
                        <tr key={line.productId}>
                          <td><strong>{line.productName}</strong></td>
                          <td>{line.systemStock}</td>
                          <td>{line.countedQuantity}</td>
                          <td><ComparisonBadge line={line} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="physical-count-cards">
                  {comparisonLines.map((line) => (
                    <article className="physical-count-card" key={line.productId}>
                      <header>
                        <strong>{line.productName}</strong>
                        <span>Stock: {line.systemStock}</span>
                      </header>
                      <span>Contado: {line.countedQuantity}</span>
                      <ComparisonBadge line={line} />
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
          <button
            className="button-primary physical-close-button"
            type="button"
            onClick={() => setWorkflowStep('close')}
          >
            Continuar al cierre
          </button>
        </section>
      )
    }

    return (
      <section className="physical-inventory-screen">
        <header className="physical-count-toolbar">
          <button
            className="button-secondary physical-back-button"
            type="button"
            onClick={() => setWorkflowStep('results')}
          >
            ← Volver a resultados
          </button>
          <div className="physical-count-title">
            <span className="physical-eyebrow">CIERRE DEL INVENTARIO</span>
            <h2>{submittedCount.localName}</h2>
          </div>
        </header>
        <div className="physical-count-layout">
          <section className="sales-activity-panel physical-count-summary">
            <div className="physical-summary-heading">
              <span className="physical-summary-icon" aria-hidden="true">✓</span>
              <div>
                <h3>Resumen de resultados</h3>
                <p>Los datos provienen de la comparación del servidor.</p>
              </div>
            </div>
            <dl className="physical-summary-values">
              <div><dt>Productos con faltante</dt><dd>{shortageProducts}</dd></div>
              <div><dt>Productos con sobrante</dt><dd>{surplusProducts}</dd></div>
              <div className="is-wide"><dt>Productos comparados</dt><dd>{comparisonLines.length}</dd></div>
            </dl>
          </section>
          <section className="sales-activity-panel physical-count-summary">
            <div className="physical-summary-heading">
              <span className="physical-summary-icon" aria-hidden="true">▣</span>
              <div>
                <h3>Registrar cierre</h3>
                <p>El inventario queda guardado en el historial al cerrarlo.</p>
              </div>
            </div>
            <div className="physical-summary-fields">
              <label className="damaged-field" htmlFor="physical-final-amount">
                Monto resultante
                <input
                  id="physical-final-amount"
                  type="number"
                  min="0"
                  step="1"
                  value={finalAmount}
                  aria-invalid={Boolean(fieldErrors.finalAmount || amountInvalid)}
                  onChange={(event) => {
                    setFinalAmount(event.target.value)
                    setFieldErrors((current) => ({ ...current, finalAmount: undefined }))
                  }}
                  disabled={isClosing}
                />
                <small>Ingresa el monto correspondiente al resultado.</small>
                {fieldErrors.finalAmount && <small className="form-error" role="alert">{fieldErrors.finalAmount}</small>}
                {amountInvalid && <small className="form-error" role="alert">Ingresa un monto entero igual o mayor a 0.</small>}
              </label>
              <label className="damaged-field" htmlFor="physical-result-type">
                Sentido
                <select
                  id="physical-result-type"
                  value={resultType}
                  aria-invalid={Boolean(fieldErrors.resultType)}
                  onChange={(event) => {
                    const value = event.target.value
                    if (value !== 'charge' && value !== 'favor') return
                    setResultType(value)
                    setFieldErrors((current) => ({ ...current, resultType: undefined }))
                  }}
                  disabled={isClosing}
                >
                  <option value="charge">A cargo del Encargado</option>
                  <option value="favor">A favor del Encargado (porcentaje pactado)</option>
                </select>
                {fieldErrors.resultType && <small className="form-error" role="alert">{fieldErrors.resultType}</small>}
              </label>
              <label className="damaged-field" htmlFor="physical-observation">
                Observación
                <textarea
                  id="physical-observation"
                  rows={2}
                  maxLength={500}
                  value={observation}
                  aria-invalid={Boolean(fieldErrors.observation)}
                  onChange={(event) => {
                    setObservation(event.target.value)
                    setFieldErrors((current) => ({ ...current, observation: undefined }))
                  }}
                  disabled={isClosing}
                />
                {fieldErrors.observation && <small className="form-error" role="alert">{fieldErrors.observation}</small>}
              </label>
              {closeError && <p className="physical-count-error" role="alert">{closeError}</p>}
              <button
                className="button-primary physical-close-button"
                type="button"
                disabled={amountInvalid || isClosing}
                onClick={() => void submitClose()}
              >
                {isClosing && <span className="spinner" aria-hidden="true" />}
                {isClosing ? 'Cerrando…' : 'Cerrar inventario'}
              </button>
            </div>
          </section>
        </div>
      </section>
    )
  }

  if (activeCount) {
    const isComplete = activeCount.lines.length > 0 && activeCount.lines.every((line) => (
      line.countedQuantity !== null
      && Number.isInteger(line.countedQuantity)
      && line.countedQuantity >= 0
    ))
    const countedProducts = countTotals?.countedProducts ?? 0
    const totalProducts = countTotals?.totalProducts ?? 0
    const countProgress = totalProducts ? Math.round((countedProducts / totalProducts) * 100) : 0

    return (
      <section className="physical-inventory-screen">
        <div className="physical-count-toolbar">
          <button className="button-secondary physical-back-button" type="button" onClick={() => setActiveCount(null)}>
            ← Volver a locales
          </button>
          <div className="physical-count-title">
            <span className="physical-eyebrow">CONTEO EN CURSO</span>
            <h2>{activeCount.localName}</h2>
          </div>
          <div className="physical-progress-card">
            <div>
              <strong>{countedProducts} <span>/ {totalProducts}</span></strong>
              <span>productos contados</span>
            </div>
            <div
              className="physical-progress-track"
              role="progressbar"
              aria-label="Progreso del conteo"
              aria-valuenow={countedProducts}
              aria-valuemin={0}
              aria-valuemax={totalProducts}
            >
              <span style={{ width: `${countProgress}%` }} />
            </div>
          </div>
        </div>

        <div className="physical-count-layout">
          <section className="sales-activity-panel physical-count-sheet">
            <header className="physical-count-sheet-heading">
              <div>
                <span className="physical-eyebrow">HOJA DE CONTEO</span>
                <p>Registra las unidades que encontraste en el local.</p>
              </div>
              {isDemoAuthEnabled && (
                <button className="button-secondary" type="button" onClick={fillExample}>
                  ✦ Rellenar ejemplo
                </button>
              )}
            </header>
            {activeCount.lines.length === 0 ? (
              <div className="physical-inventory-empty">
                <EmptyState message="No hay productos activos para contar en este local." />
              </div>
            ) : (
              <>
                <div className="physical-count-table-wrap">
                  <table className="physical-count-table">
                    <thead>
                      <tr><th>Producto</th><th>Stock sistema</th><th>Contado</th><th>Diferencia</th></tr>
                    </thead>
                    <tbody>
                      {activeCount.lines.map((line) => {
                        const inputError = countErrors[line.productId] || getLineInputError(line)
                        return (
                        <tr key={line.productId}>
                          <td><strong>{line.productName}</strong></td>
                          <td>{line.systemStock}</td>
                          <td>
                            <input
                              className="physical-count-input"
                              type="number"
                              min="0"
                              step="1"
                              value={line.countedQuantity ?? ''}
                              aria-label={`Cantidad contada de ${line.productName}`}
                              aria-invalid={Boolean(inputError)}
                              onChange={(event) => setLineCount(line.productId, event.target.value)}
                              disabled={isSubmitting}
                            />
                            {inputError && <small className="form-error" role="alert">{inputError}</small>}
                          </td>
                          <td><DifferenceBadge line={line} /></td>
                        </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="physical-count-cards">
                  {activeCount.lines.map((line) => {
                    const inputError = countErrors[line.productId] || getLineInputError(line)
                    return (
                      <article className="physical-count-card" key={line.productId}>
                        <header><strong>{line.productName}</strong><span>Stock: {line.systemStock}</span></header>
                        <label className="physical-count-card-input">
                          Contado
                          <input
                            className="physical-count-input"
                            type="number"
                            min="0"
                            step="1"
                            value={line.countedQuantity ?? ''}
                            aria-label={`Cantidad contada de ${line.productName}`}
                            aria-invalid={Boolean(inputError)}
                            onChange={(event) => setLineCount(line.productId, event.target.value)}
                            disabled={isSubmitting}
                          />
                        </label>
                        {inputError && <small className="form-error" role="alert">{inputError}</small>}
                        <DifferenceBadge line={line} />
                      </article>
                    )
                  })}
                </div>
              </>
            )}
          </section>

          <section className="sales-activity-panel physical-count-summary">
            <div className="physical-summary-heading">
              <span className="physical-summary-icon" aria-hidden="true">✓</span>
              <div>
                <h3>Resumen del conteo</h3>
                <p>La diferencia se calcula frente al stock del sistema.</p>
              </div>
            </div>
            <dl className="physical-summary-values">
              <div><dt>Productos con faltante</dt><dd>{countTotals?.shortageProducts ?? 0}</dd></div>
              <div><dt>Productos con sobrante</dt><dd>{countTotals?.surplusProducts ?? 0}</dd></div>
              <div><dt>Valor de faltantes (costo)</dt><dd className="is-shortage">{formatCurrency(countTotals?.missingValue ?? 0)}</dd></div>
              <div><dt>Dañados del periodo</dt><dd>{activeCount.damagedUnits} · {formatCurrency(activeCount.damagedCost)}</dd></div>
            </dl>
            {fieldErrors.localId && <p className="physical-count-error" role="alert">{fieldErrors.localId}</p>}
            {fieldErrors.lines && <p className="physical-count-error" role="alert">{fieldErrors.lines}</p>}
            {countError && <p className="physical-count-error" role="alert">{countError}</p>}
            <button
              className="button-primary physical-close-button"
              type="button"
              disabled={!isComplete || isSubmitting}
              onClick={() => void submitCount()}
            >
              {isSubmitting && <span className="spinner" aria-hidden="true" />}
              {isSubmitting ? 'Guardando…' : 'Guardar conteo'}
            </button>
            {!isComplete && <p className="physical-count-hint">Cuenta todos los productos para guardar el conteo.</p>}
          </section>
        </div>
      </section>
    )
  }

  if (!isOwner) {
    return (
      <section className="physical-inventory-screen">
        <section className="sales-activity-panel physical-history-panel physical-manager-result-panel">
          <header className="damaged-panel-heading physical-manager-result-heading">
            <div>
              <span className="physical-eyebrow">RESULTADO DEL INVENTARIO</span>
              <h2>{assignedLocalName}</h2>
              <p>Consulta el monto y la observación registrados por el Dueño.</p>
            </div>
          </header>
          {isLoadingHistory ? (
            <div className="damaged-skeleton" role="status" aria-label="Cargando resultado del inventario">
              <span /><span /><span />
            </div>
          ) : historyError ? (
            <div className="physical-inventory-empty" role="alert">
              <EmptyState message={historyError} />
              {historyErrorStatus !== 403 && (
                <button className="button-secondary" type="button" onClick={retryHistory}>
                  Reintentar
                </button>
              )}
            </div>
          ) : managerResult === null ? (
            <div className="physical-inventory-empty">
              <EmptyState message="Sin inventario cerrado" />
            </div>
          ) : (
            <ManagerInventoryResultCard result={managerResult} />
          )}
        </section>
      </section>
    )
  }

  const noLocalsMessage = isOwner && visibleLocals.length === 0
    ? 'No hay locales activos para iniciar un inventario físico.'
    : ''

  return (
    <section className="physical-inventory-screen">
      {countLoadError && (
        <div className="physical-inventory-inline-error" role="alert">{countLoadError}</div>
      )}
      {isLoadingHistory ? (
        <div className="physical-inventory-loading" role="status">
          <span className="spinner" />
          Cargando historial de inventarios…
        </div>
      ) : historyError ? (
        <section className="sales-activity-panel physical-inventory-empty" role="alert">
          <EmptyState message={historyError} />
          <button className="button-secondary" type="button" onClick={retryHistory}>
            Reintentar
          </button>
        </section>
      ) : (
        <>
          <header className="physical-overview-heading">
            <div>
              <span className="physical-eyebrow">CONTROL DE EXISTENCIAS</span>
              <h2>Inventario físico</h2>
              <p>Cuenta los productos en cada local y compáralos con el stock registrado.</p>
            </div>
            <div className="physical-period-card">
              <span aria-hidden="true">↻</span>
              <div>
                <strong>Cada 6 meses</strong>
                <small>Frecuencia recomendada</small>
              </div>
            </div>
          </header>
          <div className="physical-local-grid">
            {visibleLocals.map((local) => {
              const lastRecord = getLatestRecord(records, local.id)
              const due = getDueLabel(lastRecord?.date, today)
              return (
                <article className="sales-activity-panel physical-local-card" key={local.id}>
                  <span className="physical-local-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none">
                      <path d="M3.75 9.5 12 4l8.25 5.5v9a1.75 1.75 0 0 1-1.75 1.75h-13A1.75 1.75 0 0 1 3.75 18.5v-9Z" />
                      <path d="M8 20.25v-6.5h8v6.5M8 9.75h.01M12 9.75h.01M16 9.75h.01" />
                    </svg>
                  </span>
                  <div className="physical-local-details">
                    <h3>{local.name}</h3>
                    <p>
                      Último: {lastRecord ? formatDate(lastRecord.date) : 'Sin inventarios'}
                      {lastRecord && ` · Próximo: ${formatDate(addDays(lastRecord.date, inventoryPeriodDays))}`}
                    </p>
                    <span className={`physical-due-badge ${due.state}`}>{due.text}</span>
                  </div>
                  <button
                    className="button-primary physical-start-button"
                    type="button"
                    disabled={isLoadingCount || isLoadingHistory}
                    onClick={() => void startCount(local)}
                  >
                    {isLoadingCount && pendingLocal?.id === local.id
                      ? <><span className="spinner" aria-hidden="true" /> Cargando…</>
                      : '＋ Iniciar conteo'}
                  </button>
                </article>
              )
            })}
          </div>
          {noLocalsMessage && (
            <section className="sales-activity-panel physical-inventory-empty">
              <EmptyState message={noLocalsMessage} />
            </section>
          )}
          <section className="sales-activity-panel physical-history-panel">
            <header className="damaged-panel-heading physical-history-heading">
              <div>
                <h2>Historial de inventarios</h2>
                <p>Consulta los resultados guardados por local.</p>
              </div>
              <span className="physical-history-count">{records.length} {records.length === 1 ? 'registro' : 'registros'}</span>
            </header>
            {records.length === 0 ? (
              <div className="physical-inventory-empty">
                <EmptyState message="Todavía no hay inventarios físicos registrados." />
              </div>
            ) : (
              <HistoryRecords records={records} showLocal />
            )}
          </section>
        </>
      )}
    </section>
  )
}

function HistoryRecords({
  records,
  showLocal,
}: {
  records: PhysicalInventoryRecord[]
  showLocal: boolean
}) {
  return (
    <>
      <div className="physical-history-table-wrap">
        <table className="physical-history-table">
          <thead>
            <tr>
              <th>Fecha</th>
              {showLocal && <th>Local</th>}
              <th>Faltantes</th>
              <th>Sobrantes</th>
              {showLocal && <th>Valor faltante</th>}
              <th>Monto final</th>
              <th>Resultado</th>
              <th>Observación</th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.id}>
                <td>{formatDate(record.date)}</td>
                {showLocal && <td>{record.localName}</td>}
                <td>{record.shortageProducts}</td>
                <td>{record.surplusProducts}</td>
                {showLocal && <td>{formatCurrency(record.missingValue)}</td>}
                <td><strong>{formatCurrency(record.finalAmount)}</strong></td>
                <td><ResultTypeLabel record={record} /></td>
                <td>{record.observation || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="physical-history-cards">
        {records.map((record) => (
          <article className="physical-history-card" key={record.id}>
            <header><strong>{record.localName}</strong><span>{formatDate(record.date)}</span></header>
            <p>{physicalInventoryCardLabel(record)}</p>
            <dl>
              {showLocal && <div><dt>Valor faltante</dt><dd>{formatCurrency(record.missingValue)}</dd></div>}
              <div><dt>Monto final</dt><dd>{formatCurrency(record.finalAmount)}</dd></div>
            </dl>
            <ResultTypeLabel record={record} />
            <small>{record.observation || 'Sin observación'}</small>
          </article>
        ))}
      </div>
    </>
  )
}
