import { useRef, useState, type FormEvent } from 'react'
import { useToast } from '../../../shared/ui/toast/useToast'
import { InventarioServiceError, normalizeSupplierName } from '../api/inventarioService'
import type {
  ManualEntryErrors,
  ManualEntryField,
  ManualEntryLine,
  ManualEntryRequest,
  ManualLoadRecord,
  SupplierRecord,
} from '../types'
import {
  normalizeManualProductName,
  validateManualEntryLine,
  type ManualEntryLineDraft,
} from '../utils/manualEntryValidation'
import type { LocalRecord } from '../../locales/types'
import type { ProductCategory, ProductRecord } from '../../productos/types'

interface ManualEntryFormProps {
  suppliers: SupplierRecord[]
  products: ProductRecord[]
  categories: ProductCategory[]
  locals: LocalRecord[]
  loads: ManualLoadRecord[]
  selectedLocalId: string
  isSubmitting: boolean
  onRegister: (request: ManualEntryRequest) => Promise<ManualLoadRecord>
  onRegistered: (load: ManualLoadRecord) => void
  onCancel: () => void
  onSelectCsv: () => void
  onSelectInitial: () => void
}

const initialErrors: ManualEntryErrors = { fields: {}, lines: {} }

function getToday() {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 10)
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

export function ManualEntryForm({
  suppliers,
  products,
  categories,
  locals,
  loads,
  selectedLocalId,
  isSubmitting,
  onRegister,
  onRegistered,
  onCancel,
  onSelectCsv,
  onSelectInitial,
}: ManualEntryFormProps) {
  const { showToast } = useToast()
  const nextLineKey = useRef(2)
  const [supplierId, setSupplierId] = useState('')
  const [supplierName, setSupplierName] = useState('')
  const [documentNumber, setDocumentNumber] = useState('')
  const [documentDate, setDocumentDate] = useState(getToday)
  const [localId, setLocalId] = useState(() => (
    locals.some((local) => local.id === selectedLocalId)
      ? selectedLocalId
      : locals[0]?.id ?? ''
  ))
  const [lines, setLines] = useState<ManualEntryLineDraft[]>([
    { key: 0, productName: '', categoryId: '', quantity: '', unitCost: '' },
    { key: 1, productName: '', categoryId: '', quantity: '', unitCost: '' },
  ])
  const [errors, setErrors] = useState<ManualEntryErrors>(initialErrors)
  const [formError, setFormError] = useState('')
  const [isPreviewing, setIsPreviewing] = useState(false)

  const changeField = (field: ManualEntryField, value: string) => {
    setErrors((current) => ({
      ...current,
      fields: { ...current.fields, [field]: undefined },
    }))
    setFormError('')
    if (field === 'documentNumber') setDocumentNumber(value)
    if (field === 'documentDate') setDocumentDate(value)
    if (field === 'localId') setLocalId(value)
  }

  const changeSupplier = (value: string) => {
    const matchedSupplier = suppliers.find((supplier) => (
      normalizeSupplierName(supplier.name) === normalizeSupplierName(value)
    ))
    setSupplierName(value)
    setSupplierId(matchedSupplier?.id ?? '')
    setErrors((current) => ({
      ...current,
      fields: { ...current.fields, supplierId: undefined },
    }))
    setFormError('')
  }

  const changeLine = (
    key: number,
    field: keyof Omit<ManualEntryLineDraft, 'key'>,
    value: string,
  ) => {
    const matchedProduct = field === 'productName'
      ? products.find((product) => (
        normalizeManualProductName(product.name) === normalizeManualProductName(value)
      ))
      : undefined
    setLines((current) => current.map((line) => {
      if (line.key !== key) return line
      return field === 'productName'
        ? { ...line, productName: value, categoryId: matchedProduct?.categoryId ?? '' }
        : { ...line, [field]: value }
    }))
    setErrors((current) => {
      const index = lines.findIndex((line) => line.key === key)
      const lineErrors = { ...current.lines }
      if (lineErrors[index]) {
        lineErrors[index] = { ...lineErrors[index], [field]: undefined }
        if (field === 'productName') lineErrors[index].categoryId = undefined
      }
      return { ...current, lines: lineErrors }
    })
    setFormError('')
  }

  const buildRequest = () => {
    const fieldErrors: ManualEntryErrors['fields'] = {}
    if (!supplierName.trim()) fieldErrors.supplierId = 'Escribe o selecciona un proveedor.'
    if (!documentDate || !Number.isFinite(Date.parse(`${documentDate}T00:00:00`))) {
      fieldErrors.documentDate = 'Selecciona una fecha válida.'
    }
    if (!locals.some((local) => local.id === localId)) fieldErrors.localId = 'Selecciona el local de destino.'

    const filledLines = lines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => (
        line.productName.trim() || line.categoryId || line.quantity || line.unitCost
      ))
    if (filledLines.length === 0) {
      setErrors({ fields: fieldErrors, lines: {} })
      setFormError('Agrega al menos un producto con cantidad y costo unitario.')
      return undefined
    }

    const lineErrors: ManualEntryErrors['lines'] = {}
    const seenNames = new Map<string, number>()
    const parsedLines = filledLines.map(({ line, index }) => {
      const parsed = validateManualEntryLine(line, products, categories)
      const normalizedName = normalizeManualProductName(line.productName)
      const previousIndex = seenNames.get(normalizedName)
      if (normalizedName && previousIndex !== undefined) {
        parsed.errors.productName = `El producto ya aparece en la línea ${previousIndex + 1}.`
      } else if (normalizedName) {
        seenNames.set(normalizedName, index)
      }
      if (Object.keys(parsed.errors).length) lineErrors[index] = parsed.errors
      return parsed.value
    })

    if (Object.keys(fieldErrors).length || Object.keys(lineErrors).length) {
      setErrors({ fields: fieldErrors, lines: lineErrors })
      setFormError('Revisa los campos y las líneas marcadas antes de continuar.')
      return undefined
    }

    const matchedSupplier = suppliers.find((candidate) => (
      normalizeSupplierName(candidate.name) === normalizeSupplierName(supplierName)
    ))
    const local = locals.find((candidate) => candidate.id === localId)
    if (!local || parsedLines.some((line) => !line)) return undefined

    return {
      supplierId: matchedSupplier?.id ?? supplierId,
      supplierName: matchedSupplier?.name ?? supplierName.trim(),
      documentNumber: documentNumber.trim(),
      documentDate,
      localId,
      localName: local.name,
      lines: parsedLines.filter((line): line is ManualEntryLine => line !== undefined),
    } satisfies ManualEntryRequest
  }

  const handlePreview = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const request = buildRequest()
    if (!request) return
    setErrors(initialErrors)
    setIsPreviewing(true)
  }

  const submitEntry = async () => {
    const request = buildRequest()
    if (!request || isSubmitting) return
    const requestLineIndexes = lines
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => (
        line.productName.trim() || line.categoryId || line.quantity || line.unitCost
      ))
      .map(({ index }) => index)
    const mapRequestLineErrors = (lineErrors: ManualEntryErrors['lines']) => (
      Object.fromEntries(Object.entries(lineErrors).map(([index, lineError]) => [
        requestLineIndexes[Number(index)] ?? Number(index),
        lineError,
      ]))
    )
    try {
      const created = await onRegister(request)
      onRegistered(created)
    } catch (error) {
      if (
        error instanceof InventarioServiceError
        && error.status === 409
        && error.message === 'Ya existe una carga con este documento para el proveedor.'
      ) {
        setErrors({
          fields: error.fieldErrors,
          lines: mapRequestLineErrors(error.lineErrors),
        })
        setIsPreviewing(false)
        setFormError(error.message)
        return
      }

      if (
        error instanceof InventarioServiceError
        && (error.status === 400 || error.status === 409)
      ) {
        setErrors({
          fields: error.fieldErrors,
          lines: mapRequestLineErrors(error.lineErrors),
        })
        setIsPreviewing(false)
        setFormError(error.message)
        return
      }

      const message = error instanceof InventarioServiceError
        ? error.message
        : 'No fue posible registrar la carga.'
      showToast(message, 'error', error instanceof InventarioServiceError && error.status >= 500
        ? { label: 'Reintentar', onClick: () => void submitEntry() }
        : undefined)
    }
  }

  const previewRequest = isPreviewing ? buildRequest() : undefined
  const totalCost = previewRequest?.lines.reduce(
    (total, line) => total + line.quantity * line.unitCost,
    0,
  ) ?? 0
  const possibleDuplicateWithoutNumber = previewRequest && !previewRequest.documentNumber
    ? loads.find((load) => (
      load.status !== 'cancelled'
      && normalizeSupplierName(load.supplierName) === normalizeSupplierName(previewRequest.supplierName)
      && load.documentDate === previewRequest.documentDate
      && Math.abs(load.totalCost - totalCost) < 0.01
    ))
    : undefined

  return (
    <div className="manual-entry-content">
      {isPreviewing && previewRequest ? (
        <section className="inventory-panel manual-entry-preview" aria-labelledby="entry-preview-title">
          <header className="inventory-panel-heading">
            <div>
              <h2 id="entry-preview-title">Vista previa de la carga</h2>
              <p>Verifica los datos antes de agregar las unidades al inventario.</p>
            </div>
          </header>
          <dl className="manual-entry-preview-details">
            <div><dt>Proveedor</dt><dd>{previewRequest.supplierName}</dd></div>
            <div><dt>Documento</dt><dd>{previewRequest.documentNumber || 'Sin número'}</dd></div>
            <div><dt>Fecha</dt><dd>{previewRequest.documentDate}</dd></div>
            <div><dt>Local destino</dt><dd>{previewRequest.localName}</dd></div>
          </dl>
          {!previewRequest.documentNumber && (
            <p className="inventory-csv-warning" role="status">
              {possibleDuplicateWithoutNumber
                ? 'Advertencia: coincide el proveedor, la fecha y el total con una carga registrada. Verifica antes de continuar.'
                : 'No hay número de documento. Se verificará una posible coincidencia por proveedor, fecha y total.'}
            </p>
          )}
          <div className="inventory-table-wrap">
            <table className="inventory-table">
              <thead>
                <tr><th>Producto</th><th>Categoría</th><th>Cantidad</th><th>Costo unitario</th><th>Subtotal</th></tr>
              </thead>
              <tbody>
                {previewRequest.lines.map((line, index) => (
                  <tr key={`${line.productId}-${index}`}>
                    <td>{line.productName}</td>
                    <td>{line.categoryName || 'Sin categoría'}</td>
                    <td>{line.quantity}</td>
                    <td>{formatCurrency(line.unitCost)}</td>
                    <td>{formatCurrency(line.quantity * line.unitCost)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><th colSpan={4}>Total de la carga</th><th>{formatCurrency(totalCost)}</th></tr></tfoot>
            </table>
          </div>
          <div className="manual-entry-preview-cards">
            {previewRequest.lines.map((line, index) => (
              <article className="inventory-product-card" key={`${line.productId}-${index}`}>
                <header><strong>{line.productName}</strong></header>
                <dl>
                  <div><dt>Categoría</dt><dd>{line.categoryName || 'Sin categoría'}</dd></div>
                  <div><dt>Cantidad</dt><dd>{line.quantity}</dd></div>
                  <div><dt>Costo unitario</dt><dd>{formatCurrency(line.unitCost)}</dd></div>
                  <div><dt>Subtotal</dt><dd>{formatCurrency(line.quantity * line.unitCost)}</dd></div>
                </dl>
              </article>
            ))}
            <p>Total de la carga: <strong>{formatCurrency(totalCost)}</strong></p>
          </div>
          <footer className="manual-entry-actions">
            <button className="button-secondary" type="button" onClick={() => setIsPreviewing(false)} disabled={isSubmitting}>
              Volver a editar
            </button>
            <button className="button-primary" type="button" onClick={() => void submitEntry()} disabled={isSubmitting}>
              {isSubmitting
                ? <><span className="spinner" aria-hidden="true" /> Registrando…</>
                : 'Confirmar y registrar carga'}
            </button>
          </footer>
        </section>
      ) : (
        <form className="manual-entry-form" onSubmit={handlePreview} noValidate>
          <section className="inventory-panel">
            <header className="inventory-panel-heading">
              <div>
                <h2>Datos del documento del proveedor</h2>
                <p>La carga se identifica por proveedor y número del documento; si no tiene, se revisa una posible coincidencia.</p>
              </div>
              <div className="inventory-entry-mode" role="tablist" aria-label="Método de registro de carga">
                <button className="is-active" type="button" role="tab" aria-selected="true">Manual</button>
                <button type="button" role="tab" aria-selected="false" onClick={onSelectCsv}>Archivo CSV</button>
                <button type="button" role="tab" aria-selected="false" onClick={onSelectInitial}>Inventario inicial</button>
              </div>
            </header>
            <div className="manual-entry-document-grid">
              <label className="manual-entry-field">
                <span>Proveedor</span>
                <input
                  value={supplierName}
                  list="manual-entry-supplier-suggestions"
                  onChange={(event) => changeSupplier(event.target.value)}
                  aria-invalid={Boolean(errors.fields.supplierId)}
                  aria-describedby={errors.fields.supplierId ? 'entry-supplier-error' : 'entry-supplier-help'}
                  placeholder="Escribe o busca un proveedor"
                  maxLength={120}
                  disabled={isSubmitting}
                />
                <datalist id="manual-entry-supplier-suggestions">
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.name} />
                  ))}
                </datalist>
                {errors.fields.supplierId
                  ? <small id="entry-supplier-error" className="users-field-error">{errors.fields.supplierId}</small>
                  : <small id="entry-supplier-help">Selecciona uno registrado o escribe el nombre para crearlo al registrar la carga.</small>}
              </label>
              <label className="manual-entry-field">
                <span>Número de documento (opcional)</span>
                <input
                  value={documentNumber}
                  onChange={(event) => changeField('documentNumber', event.target.value)}
                  aria-invalid={Boolean(errors.fields.documentNumber)}
                  placeholder="Ej. REM-2318 · déjalo vacío si no tiene"
                  maxLength={80}
                  disabled={isSubmitting}
                />
                {errors.fields.documentNumber && <small className="users-field-error">{errors.fields.documentNumber}</small>}
              </label>
              <label className="manual-entry-field">
                <span>Fecha del documento</span>
                <input
                  type="date"
                  value={documentDate}
                  onChange={(event) => changeField('documentDate', event.target.value)}
                  aria-invalid={Boolean(errors.fields.documentDate)}
                  disabled={isSubmitting}
                />
                {errors.fields.documentDate && <small className="users-field-error">{errors.fields.documentDate}</small>}
              </label>
              <label className="manual-entry-field">
                <span>Local de destino</span>
                <select
                  value={localId}
                  onChange={(event) => changeField('localId', event.target.value)}
                  aria-invalid={Boolean(errors.fields.localId)}
                  disabled={isSubmitting || locals.length === 0}
                >
                  <option value="">Selecciona un local</option>
                  {locals.map((local) => (
                    <option key={local.id} value={local.id}>{local.name}</option>
                  ))}
                </select>
                {errors.fields.localId && <small className="users-field-error">{errors.fields.localId}</small>}
              </label>
            </div>
          </section>

          <section className="inventory-panel manual-entry-lines-panel">
            <header className="inventory-panel-heading">
              <div>
                <h2>Productos del documento</h2>
                <p>Escribe el nombre del producto. La categoría es opcional; los productos nuevos quedan pendientes de completar.</p>
              </div>
              <button
                className="button-secondary manual-entry-add-line"
                type="button"
                onClick={() => {
                  const key = nextLineKey.current++
                  setLines((current) => [
                    ...current,
                    { key, productName: '', categoryId: '', quantity: '', unitCost: '' },
                  ])
                }}
                disabled={isSubmitting}
              >
                <span aria-hidden="true">＋</span> Agregar línea
              </button>
            </header>
            <datalist id="manual-entry-product-suggestions">
              {products.filter((product) => product.status === 'active').map((product) => (
                <option key={product.id} value={product.name} />
              ))}
            </datalist>
            <div className="manual-entry-lines">
              {lines.map((line, index) => {
                const lineErrors = errors.lines[index] ?? {}
                const normalizedName = normalizeManualProductName(line.productName)
                const selectedProduct = products.find((product) => (
                  normalizeManualProductName(product.name) === normalizedName
                ))
                return (
                    <div className="manual-entry-line" key={line.key}>
                      <label className="manual-entry-field manual-entry-product-field">
                        <span>Descripción / producto</span>
                        <input
                          value={line.productName}
                          list="manual-entry-product-suggestions"
                          placeholder="Nombre del producto"
                          maxLength={120}
                          onChange={(event) => changeLine(line.key, 'productName', event.target.value)}
                          aria-invalid={Boolean(lineErrors.productName)}
                          disabled={isSubmitting}
                        />
                        {lineErrors.productName
                          ? <small className="users-field-error">{lineErrors.productName}</small>
                          : <small>{selectedProduct ? 'Producto existente; se agregará stock.' : 'Si no existe, se creará como pendiente de completar.'}</small>}
                      </label>
                      <label className="manual-entry-field">
                        <span>Categoría (opcional)</span>
                        <select
                          value={selectedProduct?.categoryId ?? line.categoryId}
                          onChange={(event) => changeLine(line.key, 'categoryId', event.target.value)}
                          aria-invalid={Boolean(lineErrors.categoryId)}
                          disabled={isSubmitting || Boolean(selectedProduct)}
                        >
                          <option value="">Sin categoría por ahora</option>
                          {selectedProduct && !categories.some((category) => category.id === selectedProduct.categoryId) && (
                            <option value={selectedProduct.categoryId}>{selectedProduct.categoryName || 'Sin categoría'}</option>
                          )}
                          {categories.map((category) => (
                            <option
                              key={category.id}
                              value={category.id}
                              disabled={category.status !== 'active' && category.id !== selectedProduct?.categoryId}
                            >
                              {category.name}{category.status !== 'active' ? ' (Inactiva)' : ''}
                            </option>
                          ))}
                        </select>
                        {lineErrors.categoryId && <small className="users-field-error">{lineErrors.categoryId}</small>}
                      </label>
                      <label className="manual-entry-field">
                        <span>Cantidad</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="1"
                          step="1"
                          value={line.quantity}
                          onChange={(event) => changeLine(line.key, 'quantity', event.target.value)}
                          aria-invalid={Boolean(lineErrors.quantity)}
                          disabled={isSubmitting}
                        />
                        {lineErrors.quantity && <small className="users-field-error">{lineErrors.quantity}</small>}
                      </label>
                      <label className="manual-entry-field">
                        <span>Costo unitario</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0.01"
                          step="any"
                          value={line.unitCost}
                          onChange={(event) => changeLine(line.key, 'unitCost', event.target.value)}
                          aria-invalid={Boolean(lineErrors.unitCost)}
                          disabled={isSubmitting}
                        />
                        {lineErrors.unitCost && <small className="users-field-error">{lineErrors.unitCost}</small>}
                      </label>
                      {lines.length > 1 && (
                        <button
                          className="manual-entry-remove-line"
                          type="button"
                          aria-label={`Quitar línea ${index + 1}`}
                          title="Quitar línea"
                          onClick={() => {
                            setLines((current) => current.filter((candidate) => candidate.key !== line.key))
                            setErrors((current) => ({ ...current, lines: {} }))
                          }}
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
            <button className="button-secondary" type="button" onClick={onCancel} disabled={isSubmitting}>
              Cancelar
            </button>
            <button className="button-primary" type="submit" disabled={isSubmitting || locals.length === 0}>
              Validar y ver vista previa
            </button>
          </footer>
        </form>
      )}
    </div>
  )
}
