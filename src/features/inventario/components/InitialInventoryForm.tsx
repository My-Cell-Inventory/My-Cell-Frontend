import { useRef, useState, type FormEvent } from 'react'
import { useToast } from '../../../shared/ui/toast/useToast'
import type { LocalRecord } from '../../locales/types'
import type { ProductRecord } from '../../productos/types'
import { InventarioServiceError } from '../api/inventarioService'
import type { InitialInventoryRecord, InitialInventoryRequest, InitialInventoryLine } from '../types'

interface InitialInventoryFormProps {
  products: ProductRecord[]
  locals: LocalRecord[]
  selectedLocalId: string
  isSubmitting: boolean
  onRegister: (request: InitialInventoryRequest) => Promise<InitialInventoryRecord>
  onRegistered: (record: InitialInventoryRecord) => void
  onCancel: () => void
  onSelectManual: () => void
  onSelectCsv: () => void
}

interface LineDraft {
  key: number
  productId: string
  quantity: string
  unitCost: string
}

export function InitialInventoryForm({
  products,
  locals,
  selectedLocalId,
  isSubmitting,
  onRegister,
  onRegistered,
  onCancel,
  onSelectManual,
  onSelectCsv,
}: InitialInventoryFormProps) {
  const { showToast } = useToast()
  const nextLineKey = useRef(1)
  const [localId, setLocalId] = useState(() => (
    locals.some((local) => local.id === selectedLocalId)
      ? selectedLocalId
      : locals[0]?.id ?? ''
  ))
  const [lines, setLines] = useState<LineDraft[]>([
    { key: 0, productId: '', quantity: '', unitCost: '' },
  ])
  const [localError, setLocalError] = useState('')
  const [lineErrors, setLineErrors] = useState<Record<number, Partial<Record<'productId' | 'quantity' | 'unitCost', string>>>>({})
  const [formError, setFormError] = useState('')

  const activeProducts = products.filter((product) => product.status === 'active')
  const selectedLocal = locals.find((local) => local.id === localId)

  const validate = () => {
    const nextLineErrors: typeof lineErrors = {}
    if (!selectedLocal) setLocalError('Selecciona el local.')
    else setLocalError('')

    if (!lines.length) setFormError('Agrega al menos un producto.')
    lines.forEach((line, index) => {
      const product = activeProducts.find((candidate) => candidate.id === line.productId)
      const quantity = Number(line.quantity)
      const unitCost = Number(line.unitCost)
      const errors: typeof nextLineErrors[number] = {}
      if (!product) errors.productId = 'Selecciona un producto.'
      if (!line.quantity || !Number.isInteger(quantity) || quantity <= 0) {
        errors.quantity = 'Ingresa una cantidad mayor que cero.'
      }
      if (!line.unitCost || !Number.isFinite(unitCost) || unitCost <= 0) {
        errors.unitCost = 'Ingresa un costo mayor que cero.'
      }
      if (Object.keys(errors).length) nextLineErrors[index] = errors
    })

    const duplicate = new Map<string, number>()
    lines.forEach((line, index) => {
      if (!line.productId) return
      if (duplicate.has(line.productId)) {
        nextLineErrors[index] = {
          ...nextLineErrors[index],
          productId: `El producto ya aparece en la línea ${duplicate.get(line.productId)! + 1}.`,
        }
      } else duplicate.set(line.productId, index)
    })

    setLineErrors(nextLineErrors)
    if (!selectedLocal || !lines.length || Object.keys(nextLineErrors).length) {
      setFormError('Revisa los campos y las líneas marcadas antes de registrar.')
      return undefined
    }
    setFormError('')
    return {
      localId,
      localName: selectedLocal.name,
      lines: lines.map((line): InitialInventoryLine => {
        const product = activeProducts.find((candidate) => candidate.id === line.productId)!
        return {
          productId: product.id,
          productName: product.name,
          categoryName: product.categoryName,
          quantity: Number(line.quantity),
          unitCost: Number(line.unitCost),
        }
      }),
    } satisfies InitialInventoryRequest
  }

  const submit = async (event?: FormEvent) => {
    event?.preventDefault()
    const request = validate()
    if (!request || isSubmitting) return
    try {
      onRegistered(await onRegister(request))
    } catch (error) {
      if (error instanceof InventarioServiceError && (error.status === 400 || error.status === 409)) {
        setFormError(error.status === 409
          ? 'Este local ya tiene inventario inicial.'
          : error.message)
        setLineErrors(error.lineErrors as typeof lineErrors)
        if (error.status === 400) setLocalError(error.fieldErrors.localId ?? '')
        return
      }
      showToast(
        error instanceof InventarioServiceError
          ? error.message
          : 'No fue posible registrar el inventario inicial.',
        'error',
        { label: 'Reintentar', onClick: () => void submit(event) },
      )
    }
  }

  const changeLine = (key: number, field: 'productId' | 'quantity' | 'unitCost', value: string) => {
    setLines((current) => current.map((line) => line.key === key ? { ...line, [field]: value } : line))
    setFormError('')
  }

  return (
    <form className="manual-entry-form" onSubmit={(event) => void submit(event)} noValidate>
      <section className="inventory-panel">
        <header className="inventory-panel-heading">
          <div>
            <h2>Inventario inicial</h2>
            <p>Establece las cantidades y costos de partida para un local.</p>
          </div>
          <div className="inventory-entry-mode" role="tablist" aria-label="Método de registro de carga">
            <button type="button" role="tab" aria-selected="false" onClick={onSelectManual}>Manual</button>
            <button type="button" role="tab" aria-selected="false" onClick={onSelectCsv}>Archivo CSV</button>
            <button className="is-active" type="button" role="tab" aria-selected="true">Inventario inicial</button>
          </div>
        </header>
        <div className="manual-entry-document-grid">
          <label className="manual-entry-field">
            <span>Local</span>
            <select value={localId} onChange={(event) => { setLocalId(event.target.value); setLocalError('') }} aria-invalid={Boolean(localError)} disabled={isSubmitting}>
              <option value="">Selecciona un local</option>
              {locals.map((local) => (
                <option key={local.id} value={local.id}>{local.name}</option>
              ))}
            </select>
            {localError && <small className="users-field-error">{localError}</small>}
          </label>
        </div>
      </section>

      <section className="inventory-panel manual-entry-lines-panel">
        <header className="inventory-panel-heading">
          <div>
            <h2>Productos iniciales</h2>
            <p>Agrega cada producto con su cantidad y costo unitario de partida.</p>
          </div>
          <button
            className="button-secondary manual-entry-add-line"
            type="button"
            onClick={() => setLines((current) => [
              ...current,
              { key: nextLineKey.current++, productId: '', quantity: '', unitCost: '' },
            ])}
            disabled={isSubmitting}
          >
            ＋ Agregar línea
          </button>
        </header>
        <div className="manual-entry-lines">
          {lines.map((line, index) => {
            const errors = lineErrors[index] ?? {}
            return (
              <div className="manual-entry-line" key={line.key}>
                <label className="manual-entry-field manual-entry-product-field">
                  <span>Producto</span>
                  <select
                    value={line.productId}
                    onChange={(event) => changeLine(line.key, 'productId', event.target.value)}
                    aria-invalid={Boolean(errors.productId)}
                    disabled={isSubmitting}
                  >
                    <option value="">Selecciona un producto</option>
                    {activeProducts.map((product) => (
                      <option key={product.id} value={product.id}>{product.name} · {product.categoryName || 'Sin categoría'}</option>
                    ))}
                  </select>
                  {errors.productId && <small className="users-field-error">{errors.productId}</small>}
                </label>
                <label className="manual-entry-field">
                  <span>Cantidad inicial</span>
                  <input type="number" inputMode="numeric" min="1" step="1" value={line.quantity} onChange={(event) => changeLine(line.key, 'quantity', event.target.value)} aria-invalid={Boolean(errors.quantity)} disabled={isSubmitting} />
                  {errors.quantity && <small className="users-field-error">{errors.quantity}</small>}
                </label>
                <label className="manual-entry-field">
                  <span>Costo unitario</span>
                  <input type="number" inputMode="decimal" min="0.01" step="any" value={line.unitCost} onChange={(event) => changeLine(line.key, 'unitCost', event.target.value)} aria-invalid={Boolean(errors.unitCost)} disabled={isSubmitting} />
                  {errors.unitCost && <small className="users-field-error">{errors.unitCost}</small>}
                </label>
                {lines.length > 1 && (
                  <button
                    className="manual-entry-remove-line"
                    type="button"
                    aria-label={`Quitar línea ${index + 1}`}
                    onClick={() => setLines((current) => current.filter((candidate) => candidate.key !== line.key))}
                    disabled={isSubmitting}
                  >
                    ×
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>
      {formError && <p className="form-error" role="alert">{formError}</p>}
      <footer className="manual-entry-actions">
        <button className="button-secondary" type="button" onClick={onCancel} disabled={isSubmitting}>Cancelar</button>
        <button className="button-primary" type="submit" disabled={isSubmitting || locals.length === 0}>
          {isSubmitting
            ? <><span className="spinner" aria-hidden="true" /> Registrando…</>
            : 'Registrar inventario inicial'}
        </button>
      </footer>
    </form>
  )
}
