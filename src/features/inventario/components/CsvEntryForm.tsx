import { useRef, useState, type DragEvent, type FormEvent } from 'react'
import { useToast } from '../../../shared/ui/toast/useToast'
import type { LocalRecord } from '../../locales/types'
import type { ProductCategory, ProductRecord } from '../../productos/types'
import {
  confirmCsvLoad,
  InventarioServiceError,
  normalizeSupplierName,
  type CsvUploadPreview,
} from '../api/inventarioService'
import { useCsvUpload } from '../hooks/useCsvUpload'
import type { SupplierRecord } from '../types'
import { DownloadTemplateButton } from './DownloadTemplateButton'
import { parseInventoryLoadCsv, type CsvLoadDraft } from '../utils/inventoryCsv'
import type { ManualEntryRequest, ManualLoadRecord } from '../types'

interface CsvEntryFormProps {
  suppliers: SupplierRecord[]
  products: ProductRecord[]
  categories: ProductCategory[]
  locals: LocalRecord[]
  selectedLocalId: string
  loads: ManualLoadRecord[]
  isSubmitting: boolean
  onRegister: (request: ManualEntryRequest) => Promise<ManualLoadRecord>
  onRegistered: (load: ManualLoadRecord) => void
  onSelectManual: () => void
  onSelectInitial: () => void
}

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

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  return bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-CO', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date)
}

function normalizeDocumentNumber(value: string) {
  return normalizeSupplierName(value)
}

export function CsvEntryForm({
  suppliers,
  products,
  categories,
  locals,
  selectedLocalId,
  loads,
  isSubmitting,
  onRegister,
  onRegistered,
  onSelectManual,
  onSelectInitial,
}: CsvEntryFormProps) {
  const { showToast } = useToast()
  const { upload, isUploading, progress } = useCsvUpload()
  const fileInput = useRef<HTMLInputElement>(null)
  const [localId, setLocalId] = useState(() => (
    locals.some((local) => local.id === selectedLocalId)
      ? selectedLocalId
      : locals[0]?.id ?? ''
  ))
  const [supplierName, setSupplierName] = useState('')
  const [documentNumber, setDocumentNumber] = useState('')
  const [documentDate, setDocumentDate] = useState(getToday)
  const [fileName, setFileName] = useState('')
  const [selectedFile, setSelectedFile] = useState<File>()
  const [draft, setDraft] = useState<CsvLoadDraft>()
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const [apiErrors, setApiErrors] = useState<string[]>([])
  const [apiPreview, setApiPreview] = useState<CsvUploadPreview>()
  const [formError, setFormError] = useState('')
  const [confirmationError, setConfirmationError] = useState('')
  const [isReading, setIsReading] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [isPreviewing, setIsPreviewing] = useState(false)

  const duplicateLoad = draft && documentNumber.trim()
    ? loads.find((load) => (
      load.status !== 'cancelled'
      && normalizeSupplierName(load.supplierName) === normalizeSupplierName(supplierName)
      && normalizeDocumentNumber(load.documentNumber) === normalizeDocumentNumber(documentNumber)
    ))
    : undefined
  const possibleDuplicateWithoutNumber = draft && !documentNumber.trim()
    ? loads.find((load) => (
      load.status !== 'cancelled'
      && normalizeSupplierName(load.supplierName) === normalizeSupplierName(supplierName)
      && load.documentDate === documentDate
      && Math.abs(load.totalCost - draft.totalCost) < 0.01
    ))
    : undefined
  const selectedLocal = locals.find((local) => local.id === localId)
  const existingProductCount = apiPreview?.existingProductCount
    ?? draft?.lines.filter((line) => line.productId).length
    ?? 0
  const pendingProductCount = apiPreview?.newProductCount
    ?? ((draft?.lines.length ?? 0) - existingProductCount)
  const fileTotal = apiPreview?.total ?? draft?.totalCost ?? 0
  const displayedFileErrors = [...fileErrors, ...apiErrors]
  const previewNewLines = draft?.lines.filter((line) => !line.productId) ?? []
  const previewExistingLines = draft?.lines.filter((line) => line.productId) ?? []
  const previewErrors = apiPreview?.errors ?? apiErrors

  const readFile = async (file?: File) => {
    if (!file) return
    setFileName(file.name)
    setSelectedFile(file)
    setDraft(undefined)
    setFileErrors([])
    setApiErrors([])
    setApiPreview(undefined)
    setFormError('')
    setIsPreviewing(false)

    if (!file.name.toLocaleLowerCase().endsWith('.csv')) {
      setFileErrors(['Selecciona un archivo con extensión .csv.'])
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setFileErrors(['El archivo excede el tamaño permitido (máximo 5 MB).'])
      return
    }

    setIsReading(true)
    try {
      const result = parseInventoryLoadCsv(await file.text(), products, categories)
      setDraft(result.draft)
      setFileErrors(result.errors)
      if (result.draft) {
        setSupplierName(result.draft.supplierName)
        setDocumentNumber(result.draft.documentNumber)
        setDocumentDate(result.draft.documentDate)
      }
    } catch {
      setFileErrors(['No se pudo leer el archivo. Intenta guardarlo nuevamente como CSV UTF-8.'])
    } finally {
      setIsReading(false)
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    void readFile(event.dataTransfer.files[0])
  }

  const uploadAndPreview = async () => {
    if (!selectedFile || !selectedLocal || isUploading) return
    setFormError('')
    setConfirmationError('')
    setApiErrors([])
    try {
      const result = await upload(selectedFile, selectedLocal.id)
      setApiPreview(result)
      if (result?.errors.length) setApiErrors(result.errors)
      setIsPreviewing(true)
    } catch (error) {
      const serviceError = error instanceof InventarioServiceError
        ? error
        : new InventarioServiceError('No fue posible validar el archivo CSV. Intenta de nuevo.', 500)
      if ([400, 413].includes(serviceError.status)) {
        setApiErrors([serviceError.message])
        return
      }
      showToast(serviceError.message, 'error', {
        label: 'Reintentar',
        onClick: () => void uploadAndPreview(),
      })
    }
  }

  const handlePreview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError('')
    if (!selectedFile || !draft || fileErrors.length) {
      setFormError('Selecciona un archivo CSV válido antes de continuar.')
      return
    }
    if (apiErrors.length) setApiErrors([])
    if (!selectedLocal) {
      setFormError('Selecciona el local de destino.')
      return
    }
    if (!supplierName.trim()) {
      setFormError('Escribe el proveedor de la carga.')
      return
    }
    if (!documentDate || !Number.isFinite(Date.parse(`${documentDate}T00:00:00`))) {
      setFormError('Selecciona una fecha válida para la carga.')
      return
    }
    if (duplicateLoad) {
      setFormError('Ya existe una carga con este documento para el proveedor.')
      return
    }
    await uploadAndPreview()
  }

  const submitEntry = async () => {
    if (!draft || !selectedLocal || duplicateLoad || isSubmitting || displayedFileErrors.length > 0) return
    const request: ManualEntryRequest = {
      supplierId: '',
      supplierName: supplierName.trim(),
      documentNumber: documentNumber.trim(),
      documentDate,
      localId: selectedLocal.id,
      localName: selectedLocal.name,
      lines: draft.lines,
    }
    try {
      let created: ManualLoadRecord
      if (apiPreview) {
        if (!apiPreview.fileToken) {
          setConfirmationError('La vista previa venció o no tiene token. Vuelve a validar el archivo.')
          return
        }
        created = await confirmCsvLoad(request, apiPreview.fileToken)
      } else {
        created = await onRegister(request)
      }
      setConfirmationError('')
      onRegistered(created)
    } catch (error) {
      if (error instanceof InventarioServiceError && [400, 409].includes(error.status)) {
        if (error.status === 400) {
          setApiErrors([error.message])
          setConfirmationError('Corrige los errores resaltados en las filas antes de confirmar.')
        } else {
          setConfirmationError('Esta carga ya fue registrada.')
        }
        return
      }
      showToast(
        error instanceof InventarioServiceError
          ? error.message
          : 'No fue posible registrar la carga.',
        'error',
        { label: 'Reintentar', onClick: () => void submitEntry() },
      )
    }
  }

  const clearFile = () => {
    setFileName('')
    setSelectedFile(undefined)
    setDraft(undefined)
    setFileErrors([])
    setApiErrors([])
    setApiPreview(undefined)
    setFormError('')
    setConfirmationError('')
    setIsPreviewing(false)
    setSupplierName('')
    setDocumentNumber('')
    setDocumentDate(getToday())
    if (fileInput.current) fileInput.current.value = ''
  }

  const isBusy = isSubmitting || isReading || isUploading

  return (
    <div className="manual-entry-content">
      {isPreviewing && draft && selectedLocal ? (
        <section className="inventory-panel manual-entry-preview" aria-labelledby="csv-preview-title">
          <header className="inventory-panel-heading">
            <div>
              <h2 id="csv-preview-title">Vista previa de la carga CSV</h2>
              <p>Verifica los datos antes de agregar las unidades al inventario.</p>
            </div>
          </header>
          <dl className="manual-entry-preview-details">
            <div><dt>Proveedor</dt><dd>{supplierName}</dd></div>
            <div><dt>Documento</dt><dd>{documentNumber || 'Sin número'}</dd></div>
            <div><dt>Fecha</dt><dd>{formatDate(documentDate)}</dd></div>
            <div><dt>Local destino</dt><dd>{selectedLocal.name}</dd></div>
          </dl>
          {!documentNumber.trim() && (
            <p className="inventory-csv-warning" role="status">
              {possibleDuplicateWithoutNumber
                ? 'Advertencia: coincide el proveedor, la fecha y el total con una carga registrada. Verifica antes de continuar.'
                : 'No hay número de documento. Se verificará una posible coincidencia por proveedor, fecha y total.'}
            </p>
          )}
          <div className="inventory-summary-grid inventory-csv-summary-grid" aria-label="Resumen del archivo CSV">
            <article className="inventory-summary-card is-success">
              <span>Filas válidas</span>
              <strong>{apiPreview ? existingProductCount + pendingProductCount : draft.lines.length}</strong>
            </article>
            <article className="inventory-summary-card is-existing">
              <span>Productos existentes</span>
              <strong>{existingProductCount}</strong>
            </article>
            <article className="inventory-summary-card is-warning">
              <span>Productos nuevos pendientes</span>
              <strong>{pendingProductCount}</strong>
            </article>
            <article className="inventory-summary-card is-error">
              <span>Filas con error</span>
              <strong>{apiPreview?.errors.length ?? 0}</strong>
            </article>
            <article className="inventory-summary-card is-total">
              <span>Total del documento</span>
              <strong>{formatCurrency(fileTotal)}</strong>
            </article>
          </div>
          {confirmationError && (
            <p className="form-error inventory-csv-confirm-error" role="alert">{confirmationError}</p>
          )}
          {previewErrors.length > 0 && (
            <p className="inventory-csv-confirm-instructions" role="status">
              Hay errores en el archivo. Corrige el CSV y vuelve a validarlo antes de confirmar.
            </p>
          )}
          <div className="inventory-csv-preview-sections" aria-label="Detalle de la vista previa">
            <details className="inventory-csv-preview-section is-new" open>
              <summary>
                <span>Productos nuevos</span>
                <strong>{previewNewLines.length}</strong>
              </summary>
              {previewNewLines.length ? (
                <ul>
                  {previewNewLines.map((line, index) => (
                    <li key={`${line.productName}-${index}`}>
                      <strong>{line.productName}</strong>
                      <span>{line.categoryName || 'Sin categoría'} · {line.quantity} unidades</span>
                    </li>
                  ))}
                </ul>
              ) : <p>No hay productos nuevos.</p>}
            </details>
            <details className="inventory-csv-preview-section is-existing" open>
              <summary>
                <span>Productos existentes</span>
                <strong>{previewExistingLines.length}</strong>
              </summary>
              {previewExistingLines.length ? (
                <ul>
                  {previewExistingLines.map((line, index) => (
                    <li key={`${line.productName}-${index}`}>
                      <strong>{line.productName}</strong>
                      <span>{line.categoryName || 'Sin categoría'} · {line.quantity} unidades</span>
                    </li>
                  ))}
                </ul>
              ) : <p>No hay productos existentes.</p>}
            </details>
            <details className="inventory-csv-preview-section is-errors" open>
              <summary>
                <span>Errores</span>
                <strong>{previewErrors.length}</strong>
              </summary>
              {previewErrors.length ? (
                <ul>{previewErrors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul>
              ) : <p>No hay errores en las filas.</p>}
            </details>
          </div>
          <div className="inventory-table-wrap">
            <table className="inventory-table">
              <thead>
                <tr><th>Producto</th><th>Categoría</th><th>Cantidad</th><th>Costo unitario</th><th>Subtotal</th><th>Resultado</th></tr>
              </thead>
              <tbody>
                {draft.lines.map((line, index) => (
                  <tr key={`${line.productName}-${index}`}>
                    <td>{line.productName}</td>
                    <td>{line.categoryName || 'Sin categoría'}</td>
                    <td>{line.quantity}</td>
                    <td>{formatCurrency(line.unitCost)}</td>
                    <td>{formatCurrency(line.quantity * line.unitCost)}</td>
                    <td>
                      <span className={`inventory-csv-product-result ${line.productId ? 'is-existing' : 'is-pending'}`}>
                        {line.productId ? 'Producto existente' : 'Producto nuevo pendiente'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><th colSpan={5}>Total del documento</th><th>{formatCurrency(fileTotal)}</th></tr>
              </tfoot>
            </table>
          </div>
          <div className="inventory-csv-preview-cards">
            {draft.lines.map((line, index) => (
              <article className="inventory-product-card" key={`${line.productName}-${index}`}>
                <strong>{line.productName}</strong>
                <span className={`inventory-csv-product-result ${line.productId ? 'is-existing' : 'is-pending'}`}>
                  {line.productId ? 'Producto existente' : 'Producto nuevo pendiente'}
                </span>
                <dl>
                  <div><dt>Categoría</dt><dd>{line.categoryName || 'Sin categoría'}</dd></div>
                  <div><dt>Cantidad</dt><dd>{line.quantity}</dd></div>
                  <div><dt>Costo unitario</dt><dd>{formatCurrency(line.unitCost)}</dd></div>
                  <div><dt>Subtotal</dt><dd>{formatCurrency(line.quantity * line.unitCost)}</dd></div>
                </dl>
              </article>
            ))}
            <p>Total del documento: <strong>{formatCurrency(fileTotal)}</strong></p>
          </div>
          <footer className="manual-entry-actions">
            <button className="button-secondary" type="button" onClick={() => setIsPreviewing(false)} disabled={isSubmitting}>
              Volver al archivo
            </button>
            <button
              className="button-primary"
              type="button"
              onClick={() => void submitEntry()}
              disabled={
                isSubmitting
                || Boolean(duplicateLoad)
                || previewErrors.length > 0
                || Boolean(confirmationError)
                || Boolean(apiPreview && !apiPreview.fileToken)
              }
            >
              {isSubmitting
                ? <><span className="spinner" aria-hidden="true" /> Registrando…</>
                : 'Confirmar carga'}
            </button>
          </footer>
        </section>
      ) : (
        <form className="manual-entry-form inventory-csv-form" onSubmit={(event) => void handlePreview(event)} noValidate>
          <section className="inventory-panel">
            <header className="inventory-panel-heading">
              <div>
                <h2>Datos del documento del proveedor</h2>
                <p>Verifica los datos del documento; se precargan desde el archivo CSV.</p>
              </div>
              <div className="inventory-entry-mode" role="tablist" aria-label="Método de registro de carga">
                <button type="button" role="tab" aria-selected="false" onClick={onSelectManual}>Manual</button>
                <button className="is-active" type="button" role="tab" aria-selected="true">Archivo CSV</button>
                <button type="button" role="tab" aria-selected="false" onClick={onSelectInitial}>Inventario inicial</button>
              </div>
            </header>
            <div className="manual-entry-document-grid inventory-csv-document-grid">
              <label className="manual-entry-field">
                <span>Proveedor</span>
                <input
                  value={supplierName}
                  list="inventory-csv-suppliers"
                  onChange={(event) => {
                    setSupplierName(event.target.value)
                    setFormError('')
                  }}
                  placeholder="Nombre del proveedor"
                  maxLength={120}
                  disabled={isBusy || Boolean(draft)}
                />
                <datalist id="inventory-csv-suppliers">
                  {suppliers.map((supplier) => <option key={supplier.id} value={supplier.name} />)}
                </datalist>
                <small>{draft ? 'Dato bloqueado después de leer el archivo.' : 'Si no existe, se crea al guardar.'}</small>
              </label>
              <label className="manual-entry-field">
                <span>Número de documento</span>
                <input
                  value={documentNumber}
                  onChange={(event) => {
                    setDocumentNumber(event.target.value)
                    setFormError('')
                  }}
                  placeholder="Ej. REM-2318"
                  maxLength={80}
                  disabled={isSubmitting || Boolean(draft)}
                />
                <small>{draft ? 'Dato tomado del archivo CSV.' : 'Sin número: se compara proveedor + fecha + total.'}</small>
              </label>
              <label className="manual-entry-field">
                <span>Fecha del documento</span>
                <input
                  type="date"
                  value={documentDate}
                  onChange={(event) => {
                    setDocumentDate(event.target.value)
                    setFormError('')
                  }}
                  disabled={isSubmitting || Boolean(draft)}
                />
                <small>Solo referencia. El stock cuenta desde hoy.</small>
              </label>
              <label className="manual-entry-field">
                <span>Local de destino</span>
                <select
                  value={localId}
                  onChange={(event) => {
                    setLocalId(event.target.value)
                    setApiErrors([])
                    setApiPreview(undefined)
                  }}
                  disabled={isBusy || locals.length === 0}
                >
                  <option value="">Selecciona un local</option>
                  {locals.map((local) => (
                    <option key={local.id} value={local.id}>{local.name}</option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section className="inventory-panel inventory-csv-panel">
            <div className="inventory-csv-grid">
              <div
                className={`inventory-csv-dropzone ${isDragging ? 'is-dragging' : ''}`}
                onDragOver={(event) => {
                  event.preventDefault()
                  setIsDragging(true)
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
              >
                <input
                  ref={fileInput}
                  className="inventory-csv-file-input"
                  type="file"
                  accept=".csv,text/csv"
                  aria-label="Seleccionar archivo CSV de cargas"
                  onChange={(event) => void readFile(event.target.files?.[0])}
                  disabled={isBusy}
                />
                <span className="inventory-csv-upload-icon" aria-hidden="true">⇧</span>
                {isReading ? (
                  <strong><span className="spinner" aria-hidden="true" /> Leyendo archivo…</strong>
                ) : (
                  <>
                    <strong>{fileName || 'Selecciona un archivo CSV'}</strong>
                    <p>{selectedFile ? `Archivo listo · ${formatFileSize(selectedFile.size)}` : 'o arrástralo aquí'}</p>
                    <button
                      className="button-secondary"
                      type="button"
                      onClick={() => fileInput.current?.click()}
                      disabled={isBusy}
                    >
                      Elegir archivo CSV
                    </button>
                  </>
                )}
                {isUploading && (
                  <div className="inventory-csv-upload-progress">
                    <progress value={progress ?? undefined} max={100} aria-label="Progreso de carga CSV" />
                    <small>{progress === null ? 'Enviando y validando archivo…' : `${progress}% · Validando archivo…`}</small>
                  </div>
                )}
                <small>Columnas: proveedor, numero_documento, fecha_documento, descripcion, cantidad, costo_unitario y categoria (opcional)</small>
              </div>

              <aside className="inventory-csv-guide">
                <h3>Ejemplos de validación</h3>
                <ul className="inventory-csv-example-list">
                  <li className="is-valid">
                    <span aria-hidden="true">✓</span>
                    <div><strong>Remisión válida</strong><small>GREEN TECH REM-2318 · 6 filas, 2 productos nuevos</small></div>
                  </li>
                  <li className="is-invalid">
                    <span aria-hidden="true">×</span>
                    <div><strong>Archivo con errores</strong><small>Cantidad 0, costo inválido, descripción vacía o repetida</small></div>
                  </li>
                  <li className="is-duplicate">
                    <span aria-hidden="true">⊘</span>
                    <div><strong>Documento ya registrado</strong><small>GREEN TECH REM-2291 · se bloquea</small></div>
                  </li>
                  <li className="is-warning">
                    <span aria-hidden="true">!</span>
                    <div><strong>Documento sin número</strong><small>Coincide proveedor, fecha y total · advertencia</small></div>
                  </li>
                </ul>
                <p className="inventory-csv-category-note">La categoría es opcional. Si no se incluye, los productos nuevos quedarán pendientes de categorizar.</p>
                <DownloadTemplateButton />
              </aside>
            </div>
          </section>

          {displayedFileErrors.length > 0 && (
            <div className="inventory-csv-errors" role="alert">
              <strong>El archivo tiene errores:</strong>
              <ul>{displayedFileErrors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul>
            </div>
          )}
          {duplicateLoad && (
            <p className="form-error" role="alert">Ya existe una carga con este documento para el proveedor.</p>
          )}
          {formError && <p className="form-error" role="alert">{formError}</p>}

          <footer className="manual-entry-actions">
            <button className="button-secondary" type="button" onClick={clearFile} disabled={isBusy}>
              Limpiar
            </button>
            <button
              className="button-primary"
              type="submit"
              disabled={isBusy || !draft || displayedFileErrors.length > 0 || !selectedLocal || Boolean(duplicateLoad)}
            >
              {isUploading
                ? <><span className="spinner" aria-hidden="true" /> Validando archivo…</>
                : 'Validar y ver vista previa'}
            </button>
          </footer>
        </form>
      )}
    </div>
  )
}
