import axios from 'axios'
import { http } from '../../../shared/services/http'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import {
  applyDemoStockEntry,
  createProduct,
  listProducts,
  ProductosServiceError,
  reverseDemoStockEntry,
} from '../../productos/api/productosService'
import type {
  InitialInventoryRecord,
  InitialInventoryRequest,
  InventoryRecord,
  KardexMovement,
  ManualEntryField,
  ManualEntryLineField,
  ManualEntryRequest,
  ManualLoadRecord,
  SupplierRecord,
} from '../types'

const demoSuppliers: SupplierRecord[] = [
  { id: 'demo-supplier-movil-plus', name: 'Distribuidora Móvil Plus' },
  { id: 'demo-supplier-green-tech', name: 'Green Tech' },
  { id: 'demo-supplier-accesorios', name: 'Accesorios Colombia' },
]
const suppliersStorageKey = 'mycell_demo_suppliers'
const loadsStorageKey = 'mycell_demo_inventory_loads'
const initialInventoryStorageKey = 'mycell_demo_initial_inventory'
const initialInventoryRecordsStorageKey = 'mycell_demo_initial_inventory_records'
const demoLoadTemplate = [
  'proveedor,numero_documento,fecha_documento,descripcion,cantidad,costo_unitario,categoria',
  'ProvX,REM-001,2026-11-26,Funda iPhone 14 negra,50,4500,Fundas',
].join('\r\n')

interface ApiSupplier {
  id_proveedor: number | string
  nombre: string
  activo?: boolean
}

interface ApiLoadResponse {
  id_carga?: number | string
}

export interface CsvUploadPreview {
  newProductCount: number
  existingProductCount: number
  errors: string[]
  total: number
  fileToken?: string
}

interface ApiLoadLine {
  id_producto?: number | string
  producto?: string | {
    id_producto?: number | string
    nombre?: string
    categoria?: string | { nombre?: string }
  }
  nombre_producto?: string
  categoria?: string | { nombre?: string }
  cantidad: number
  costo_unitario: number
}

interface ApiLoad {
  id_carga: number | string
  id_proveedor?: number | string
  proveedor?: string | { id_proveedor?: number | string; nombre?: string }
  nombre_proveedor?: string
  numero_documento?: string | number | null
  fecha?: string
  fecha_documento?: string
  fecha_registro?: string
  id_local?: number | string
  local?: string | { id_local?: number | string; nombre?: string }
  lineas?: ApiLoadLine[]
  total?: number | string
  total_costo?: number
  estado?: string
  motivo_anulacion?: string
  motivo?: string
  fecha_anulacion?: string
}

export class InventarioServiceError extends Error {
  readonly status: number
  readonly fieldErrors: Partial<Record<ManualEntryField, string>>
  readonly lineErrors: Record<number, Partial<Record<ManualEntryLineField, string>>>

  constructor(
    message: string,
    status: number,
    fieldErrors: Partial<Record<ManualEntryField, string>> = {},
    lineErrors: Record<number, Partial<Record<ManualEntryLineField, string>>> = {},
  ) {
    super(message)
    this.name = 'InventarioServiceError'
    this.status = status
    this.fieldErrors = fieldErrors
    this.lineErrors = lineErrors
  }
}

export async function listInventory(localId: string): Promise<InventoryRecord[]> {
  if (!localId || localId === 'all') {
    throw new InventarioServiceError('Selecciona un local para consultar el inventario.', 400)
  }

  if (isDemoAuthEnabled) {
    await waitForDemo()
    const products = await listProducts(localId)
    return products
      .filter((product) => product.status === 'active')
      .map((product) => {
        const stock = product.stockByLocal?.[localId] ?? 0
        return {
          productId: product.id,
          name: product.name,
          stock,
          averageCost: product.averageCost,
          totalValue: stock * product.averageCost,
        }
      })
      .filter((product) => product.stock > 0)
  }

  try {
    const { data } = await http.get<unknown>('/inventario', {
      params: { local: localId },
      mycellSkipGlobalErrorToast: true,
    })
    if (!Array.isArray(data)) {
      throw new InventarioServiceError('La respuesta del inventario no tiene un formato válido.', 500)
    }

    return data.map((item): InventoryRecord => {
      if (!isRecord(item)) {
        throw new InventarioServiceError('La respuesta del inventario no tiene un formato válido.', 500)
      }
      const productId = item.id_producto
      if (
        (typeof productId !== 'number' && typeof productId !== 'string')
        || typeof item.nombre !== 'string'
        || typeof item.stock !== 'number'
        || !Number.isFinite(item.stock)
        || item.stock < 0
        || typeof item.costo_promedio !== 'number'
        || !Number.isFinite(item.costo_promedio)
        || item.costo_promedio < 0
        || typeof item.valor_total !== 'number'
        || !Number.isFinite(item.valor_total)
        || item.valor_total < 0
      ) {
        throw new InventarioServiceError('La respuesta del inventario no tiene un formato válido.', 500)
      }
      return {
        productId: String(productId),
        name: item.nombre,
        stock: item.stock,
        averageCost: item.costo_promedio,
        totalValue: item.valor_total,
      }
    })
  } catch (error) {
    if (error instanceof InventarioServiceError) throw error
    if (axios.isAxiosError(error)) {
      const status = error.response?.status ?? 500
      const data = error.response?.data as { message?: unknown; detail?: unknown } | undefined
      const message = typeof data?.message === 'string'
        ? data.message
        : typeof data?.detail === 'string'
          ? data.detail
          : 'No fue posible cargar el inventario.'
      throw new InventarioServiceError(message, status)
    }
    throw new InventarioServiceError('No fue posible cargar el inventario.', 500)
  }
}

export async function listProductKardex(productId: string): Promise<KardexMovement[]> {
  if (!productId) {
    throw new InventarioServiceError('Selecciona un producto para consultar el kardex.', 400)
  }

  if (isDemoAuthEnabled) {
    await waitForDemo()
    const [loads, products] = await Promise.all([
      listManualLoads(),
      listProducts('all'),
    ])
    const loadMovements = loads.flatMap((load) => load.lines
      .filter((line) => line.productId === productId)
      .flatMap((line): KardexMovement[] => {
        const origin = `Carga ${load.documentNumber || 'sin documento'} · ${load.supplierName}`
        const entry: KardexMovement = {
          type: 'Entrada',
          quantity: line.quantity,
          recordedAt: load.createdAt,
          origin,
        }
        if (load.status !== 'cancelled') return [entry]
        return [
          entry,
          {
            type: 'Anulación de entrada',
            quantity: -line.quantity,
            recordedAt: load.cancelledAt ?? load.createdAt,
            origin: `${origin}${load.cancellationReason ? ` · ${load.cancellationReason}` : ''}`,
          },
        ]
      }))
    const initialMovements = readDemoInitialInventories().flatMap((record) => (
      record.lines
        .filter((line) => line.productId === productId)
        .map((line) => ({
          type: 'Inventario inicial',
          quantity: line.quantity,
          recordedAt: record.createdAt,
          origin: `Inventario inicial · ${record.localName}`,
        }))
    ))
    const stockMovements = products
      .find((product) => product.id === productId)
      ?.demoStockMovements
      ?.map((movement): KardexMovement => ({
        type: movement.type,
        quantity: movement.quantity,
        recordedAt: movement.recordedAt,
        origin: movement.origin,
      })) ?? []
    return [...loadMovements, ...initialMovements, ...stockMovements]
      .sort((left, right) => right.recordedAt.localeCompare(left.recordedAt))
  }

  try {
    const { data } = await http.get<unknown>(
      `/inventario/${encodeURIComponent(productId)}/kardex`,
      { mycellSkipGlobalErrorToast: true },
    )
    if (!Array.isArray(data)) {
      throw new InventarioServiceError('La respuesta del kardex no tiene un formato válido.', 500)
    }

    return data.map((item): KardexMovement => {
      if (
        !isRecord(item)
        || typeof item.tipo !== 'string'
        || typeof item.cantidad !== 'number'
        || !Number.isFinite(item.cantidad)
        || typeof item.registrado_en !== 'string'
        || typeof item.origen !== 'string'
      ) {
        throw new InventarioServiceError('La respuesta del kardex no tiene un formato válido.', 500)
      }
      return {
        type: item.tipo,
        quantity: item.cantidad,
        recordedAt: item.registrado_en,
        origin: item.origen,
      }
    })
  } catch (error) {
    if (error instanceof InventarioServiceError) throw error
    if (axios.isAxiosError(error)) {
      const status = error.response?.status ?? 500
      const data = error.response?.data as { message?: unknown; detail?: unknown } | undefined
      const message = typeof data?.message === 'string'
        ? data.message
        : typeof data?.detail === 'string'
          ? data.detail
          : 'No fue posible cargar el historial de movimientos.'
      throw new InventarioServiceError(message, status)
    }
    throw new InventarioServiceError('No fue posible cargar el historial de movimientos.', 500)
  }
}

function waitForDemo() {
  return new Promise<void>((resolve) => window.setTimeout(resolve, 250))
}

export function normalizeSupplierName(name: string) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}

function readDemoSuppliers(): SupplierRecord[] {
  try {
    const stored = localStorage.getItem(suppliersStorageKey)
    if (!stored) return demoSuppliers
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return demoSuppliers
    const additions = parsed.filter((item): item is SupplierRecord => {
      if (
        !isRecord(item)
        || typeof item.id !== 'string'
        || typeof item.name !== 'string'
      ) {
        return false
      }
      const name = item.name
      return !demoSuppliers.some((supplier) => (
        normalizeSupplierName(supplier.name) === normalizeSupplierName(name)
      ))
    })
    return [...demoSuppliers, ...additions]
  } catch {
    return demoSuppliers
  }
}

function readDemoLoads(): ManualLoadRecord[] {
  try {
    const stored = localStorage.getItem(loadsStorageKey)
    if (!stored) return []
    const value: unknown = JSON.parse(stored)
    if (!Array.isArray(value)) return []
    return value.filter((item): item is ManualLoadRecord => (
      isRecord(item)
      && typeof item.id === 'string'
      && typeof item.supplierId === 'string'
      && typeof item.supplierName === 'string'
      && typeof item.documentNumber === 'string'
      && typeof item.documentDate === 'string'
      && typeof item.localId === 'string'
      && typeof item.localName === 'string'
      && Array.isArray(item.lines)
      && typeof item.totalCost === 'number'
      && typeof item.createdAt === 'string'
    ))
  } catch {
    return []
  }
}

function readDemoInitialInventories(): InitialInventoryRecord[] {
  try {
    const stored = localStorage.getItem(initialInventoryRecordsStorageKey)
    if (!stored) return []
    const value: unknown = JSON.parse(stored)
    if (!Array.isArray(value)) return []
    return value.filter((item): item is InitialInventoryRecord => (
      isRecord(item)
      && typeof item.id === 'string'
      && typeof item.localId === 'string'
      && typeof item.localName === 'string'
      && typeof item.createdAt === 'string'
      && Array.isArray(item.lines)
      && item.lines.every((line) => (
        isRecord(line)
        && typeof line.productId === 'string'
        && typeof line.quantity === 'number'
        && Number.isFinite(line.quantity)
      ))
    ))
  } catch {
    return []
  }
}

function mapSupplier(value: unknown): SupplierRecord {
  if (!isRecord(value)) {
    throw new InventarioServiceError('La respuesta de proveedores no tiene un formato válido.', 500)
  }
  const supplier = value as Partial<ApiSupplier>
  if (
    (typeof supplier.id_proveedor !== 'number' && typeof supplier.id_proveedor !== 'string')
    || typeof supplier.nombre !== 'string'
  ) {
    throw new InventarioServiceError('La respuesta de proveedores no tiene un formato válido.', 500)
  }
  return { id: String(supplier.id_proveedor), name: supplier.nombre }
}

function mapLoad(value: unknown): ManualLoadRecord {
  if (!isRecord(value) || (value.lineas !== undefined && !Array.isArray(value.lineas))) {
    throw new InventarioServiceError('La respuesta del historial de cargas no tiene un formato válido.', 500)
  }
  const load = value as Partial<ApiLoad>
  const supplier = typeof load.proveedor === 'string'
    ? load.proveedor
    : load.proveedor && load.proveedor.nombre
  const local = typeof load.local === 'string' ? load.local : load.local?.nombre
  const supplierId = load.id_proveedor ?? (
    typeof load.proveedor === 'object' && load.proveedor !== null
      ? load.proveedor.id_proveedor
      : undefined
  )
  const localId = load.id_local ?? (
    typeof load.local === 'object' && load.local !== null ? load.local.id_local : undefined
  )
  const localName = local ?? (typeof localId === 'number' || typeof localId === 'string'
    ? `Local ${localId}`
    : undefined)
  const documentDate = load.fecha_documento ?? load.fecha ?? load.fecha_registro
  const rawLines = load.lineas ?? []
  if (
    (typeof load.id_carga !== 'number' && typeof load.id_carga !== 'string')
    || typeof documentDate !== 'string'
    || !documentDate
    || !localName
    || !Array.isArray(rawLines)
  ) {
    throw new InventarioServiceError('La respuesta del historial de cargas no tiene un formato válido.', 500)
  }

  const lines = rawLines.map((line) => {
    if (
      !isRecord(line)
      || typeof line.cantidad !== 'number'
      || !Number.isFinite(line.cantidad)
      || typeof line.costo_unitario !== 'number'
      || !Number.isFinite(line.costo_unitario)
    ) {
      throw new InventarioServiceError('Una línea del historial de cargas tiene un formato inválido.', 500)
    }
    const item = line as ApiLoadLine
    const product = typeof item.producto === 'object' && item.producto !== null
      ? item.producto
      : undefined
    const productId = item.id_producto ?? (
      product?.id_producto
    )
    const productName = item.nombre_producto
      ?? (typeof item.producto === 'string' ? item.producto : item.producto?.nombre)
      ?? (productId === undefined ? 'Producto' : `Producto ${productId}`)
    const category = item.categoria
      ?? product?.categoria
    const categoryName = typeof category === 'string' ? category : category?.nombre ?? ''
    return {
      productId: productId === undefined ? '' : String(productId),
      categoryId: '',
      productName,
      categoryName,
      quantity: item.cantidad,
      unitCost: item.costo_unitario,
    }
  })
  const reportedTotal = load.total ?? load.total_costo
  const numericTotal = typeof reportedTotal === 'number'
    ? reportedTotal
    : typeof reportedTotal === 'string' && reportedTotal.trim()
      ? Number(reportedTotal)
      : Number.NaN
  const totalCost = Number.isFinite(numericTotal)
    ? numericTotal
    : lines.reduce((total, line) => total + line.quantity * line.unitCost, 0)
  const status = load.estado?.toLocaleLowerCase()

  return {
    id: String(load.id_carga),
    supplierId: supplierId === undefined ? '' : String(supplierId),
    supplierName: supplier ?? load.nombre_proveedor ?? 'Proveedor',
    documentNumber: load.numero_documento === null || load.numero_documento === undefined
      ? ''
      : String(load.numero_documento),
    documentDate,
    localId: typeof localId === 'number' || typeof localId === 'string'
      ? String(localId)
      : localName,
    localName,
    lines,
    totalCost,
    createdAt: load.fecha_registro ?? documentDate,
    status: status === 'anulada' || status === 'cancelada' || status === 'cancelled'
      ? 'cancelled'
      : 'active',
    cancellationReason: typeof load.motivo_anulacion === 'string'
      ? load.motivo_anulacion
      : typeof load.motivo === 'string'
        ? load.motivo
        : undefined,
    cancelledAt: typeof load.fecha_anulacion === 'string' ? load.fecha_anulacion : undefined,
  }
}

export async function listManualLoads(): Promise<ManualLoadRecord[]> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    return readDemoLoads()
  }

  try {
    const { data } = await http.get<unknown>('/cargas', {
      mycellSkipGlobalErrorToast: true,
    })
    const records = Array.isArray(data)
      ? data
      : isRecord(data) && Array.isArray(data.cargas)
        ? data.cargas
        : undefined
    if (!records) {
      throw new InventarioServiceError('La respuesta del historial de cargas no tiene un formato válido.', 500)
    }
    return records
      .map(mapLoad)
      .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
  } catch (error) {
    if (error instanceof InventarioServiceError) throw error
    if (axios.isAxiosError(error)) {
      const status = error.response?.status ?? 500
      const data = error.response?.data as { message?: unknown; detail?: unknown } | undefined
      throw new InventarioServiceError(
        typeof data?.message === 'string'
          ? data.message
          : typeof data?.detail === 'string'
            ? data.detail
            : 'No fue posible cargar el historial de cargas.',
        status,
      )
    }
    throw new InventarioServiceError('No fue posible cargar el historial de cargas.', 500)
  }
}

export async function downloadLoadTemplate(): Promise<Blob> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    return new Blob([`\uFEFF${demoLoadTemplate}\r\n`], { type: 'text/csv;charset=utf-8' })
  }

  try {
    const { data } = await http.get<Blob>('/cargas/plantilla', {
      responseType: 'blob',
      mycellSkipGlobalErrorToast: true,
    })
    if (!(data instanceof Blob) || data.size === 0) {
      throw new InventarioServiceError('No se pudo descargar la plantilla', 500)
    }
    return data
  } catch (error) {
    if (error instanceof InventarioServiceError) throw error
    const status = axios.isAxiosError(error) ? error.response?.status ?? 500 : 500
    throw new InventarioServiceError('No se pudo descargar la plantilla', status)
  }
}

function mapCsvPreviewError(value: unknown): string {
  if (typeof value === 'string') return value
  if (isRecord(value)) {
    const message = value.message ?? value.mensaje ?? value.detail ?? value.error
    if (typeof message === 'string') {
      const row = value.fila ?? value.row ?? value.linea
      return typeof row === 'number' || typeof row === 'string'
        ? `Fila ${row}: ${message}`
        : message
    }
  }
  return 'La API encontró un error en el archivo.'
}

function mapCsvUploadPreview(value: unknown): CsvUploadPreview {
  if (
    !isRecord(value)
    || !Array.isArray(value.productos_nuevos)
    || !Array.isArray(value.productos_existentes)
    || !Array.isArray(value.errores)
  ) {
    throw new InventarioServiceError('La respuesta de validación CSV tiene un formato inválido.', 500)
  }
  const total = typeof value.total === 'number' ? value.total : Number(value.total)
  if (!Number.isFinite(total) || value.total === null || value.total === '') {
    throw new InventarioServiceError('La respuesta de validación CSV tiene un formato inválido.', 500)
  }
  const fileToken = typeof value.file_token === 'string'
    ? value.file_token.trim()
    : typeof value.token === 'string'
      ? value.token.trim()
      : ''
  if (!fileToken) {
    throw new InventarioServiceError('La vista previa no generó un token para confirmar la carga. Vuelve a validar el archivo.', 500)
  }

  return {
    newProductCount: value.productos_nuevos.length,
    existingProductCount: value.productos_existentes.length,
    errors: value.errores.map(mapCsvPreviewError),
    total,
    fileToken,
  }
}

export async function confirmCsvLoad(
  request: ManualEntryRequest,
  fileToken: string,
): Promise<ManualLoadRecord> {
  if (isDemoAuthEnabled) {
    return registerManualEntry(request)
  }
  if (!fileToken) {
    throw new InventarioServiceError('La vista previa perdió su token de archivo. Vuelve a cargar el CSV.', 400)
  }

  try {
    const { data } = await http.post<ApiLoadResponse>(
      '/cargas/confirm',
      {
        id_local: request.localId,
        file_token: fileToken,
        lineas: request.lines.filter((line) => Boolean(line.productId)).map((line) => ({
          id_producto: line.productId,
          cantidad: line.quantity,
          costo_unitario: line.unitCost,
        })),
      },
      { mycellSkipGlobalErrorToast: true },
    )
    const totalCost = request.lines.reduce((total, line) => total + line.quantity * line.unitCost, 0)
    return {
      ...request,
      id: data?.id_carga === undefined ? `load-${Date.now()}` : String(data.id_carga),
      totalCost,
      createdAt: new Date().toISOString(),
      status: 'active',
    }
  } catch (error) {
    if (!axios.isAxiosError(error)) {
      throw new InventarioServiceError('No fue posible registrar la carga.', 500)
    }
    const status = error.response?.status ?? 500
    if (status === 409) {
      throw new InventarioServiceError('Esta carga ya fue registrada.', 409)
    }
    if (status === 400) {
      throw new InventarioServiceError('Corrige los errores resaltados en las filas antes de confirmar.', 400)
    }
    throw new InventarioServiceError('No fue posible registrar la carga.', status)
  }
}

export async function uploadCsvPreview(
  file: File,
  localId: string,
  onProgress?: (progress: number) => void,
): Promise<CsvUploadPreview | undefined> {
  if (!localId) {
    throw new InventarioServiceError('Selecciona el local de destino.', 400)
  }
  if (isDemoAuthEnabled) {
    await waitForDemo()
    return undefined
  }

  const body = new FormData()
  body.append('file', file, file.name)
  body.append('id_local', localId)

  try {
    const { data } = await http.post<unknown>('/cargas/preview', body, {
      headers: { 'Content-Type': 'multipart/form-data' },
      mycellSkipGlobalErrorToast: true,
      onUploadProgress: (event) => {
        if (event.total) onProgress?.(Math.round((event.loaded / event.total) * 100))
      },
    })
    return mapCsvUploadPreview(data)
  } catch (error) {
    if (error instanceof InventarioServiceError) throw error
    const status = axios.isAxiosError(error) ? error.response?.status ?? 500 : 500
    const message = status === 400
      ? 'El archivo no tiene el formato esperado'
      : status === 413
        ? 'El archivo excede el tamaño permitido'
        : status >= 500
          ? 'No fue posible validar el archivo CSV. Intenta de nuevo.'
          : 'No fue posible validar el archivo CSV.'
    throw new InventarioServiceError(message, status)
  }
}

export async function cancelManualLoad(
  load: ManualLoadRecord,
  reason: string,
): Promise<ManualLoadRecord> {
  const normalizedReason = reason.trim()
  if (!normalizedReason) {
    throw new InventarioServiceError('Escribe el motivo de anulación.', 400)
  }
  if (!load.id) {
    throw new InventarioServiceError('No se encontró la carga que quieres anular.', 400)
  }
  if (load.status === 'cancelled') {
    throw new InventarioServiceError('La carga ya está anulada.', 409)
  }

  if (isDemoAuthEnabled) {
    await waitForDemo()
    const loads = readDemoLoads()
    const storedLoad = loads.find((item) => item.id === load.id)
    if (!storedLoad) {
      throw new InventarioServiceError('No se encontró la carga que quieres anular.', 404)
    }
    if (storedLoad.status === 'cancelled') {
      throw new InventarioServiceError('La carga ya está anulada.', 409)
    }
    reverseDemoStockEntry(load.localId, load.lines)
    const cancelledLoad: ManualLoadRecord = {
      ...storedLoad,
      status: 'cancelled',
      cancellationReason: normalizedReason,
      cancelledAt: new Date().toISOString(),
    }
    localStorage.setItem(loadsStorageKey, JSON.stringify(
      loads.map((item) => item.id === load.id ? cancelledLoad : item),
    ))
    return cancelledLoad
  }

  try {
    await http.patch(
      `/cargas/${encodeURIComponent(load.id)}/anular`,
      { motivo: normalizedReason },
      { mycellSkipGlobalErrorToast: true },
    )
    return {
      ...load,
      status: 'cancelled',
      cancellationReason: normalizedReason,
      cancelledAt: new Date().toISOString(),
    }
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status ?? 500 : 500
    const data = axios.isAxiosError(error)
      ? error.response?.data as {
        message?: unknown
        mensaje?: unknown
        detail?: unknown
        error?: unknown
        code?: unknown
        codigo?: unknown
      } | undefined
      : undefined
    const responseMessage = typeof data?.message === 'string'
      ? data.message
      : typeof data?.mensaje === 'string'
        ? data.mensaje
        : typeof data?.detail === 'string'
          ? data.detail
          : typeof data?.error === 'string'
            ? data.error
            : undefined
    const errorCode = typeof data?.code === 'string'
      ? data.code
      : typeof data?.codigo === 'string'
        ? data.codigo
        : ''
    const normalizedMessage = responseMessage?.toLocaleLowerCase() ?? ''
    const isNegativeStockError = errorCode === 'stock_negative'
      || normalizedMessage.includes('stock negativo')
      || normalizedMessage.includes('inventario negativo')
    const message = status === 400
      ? isNegativeStockError
        ? 'No se puede anular: algún producto quedaría con stock negativo'
        : responseMessage || 'No fue posible anular la carga. Revisa los datos e intenta de nuevo.'
      : status === 409
        ? responseMessage || 'La carga ya no está activa y no se puede anular.'
        : responseMessage || 'No fue posible anular la carga. Intenta de nuevo.'
    throw new InventarioServiceError(message, status)
  }
}

export async function listSuppliers(): Promise<SupplierRecord[]> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    return readDemoSuppliers()
  }

  try {
    const { data } = await http.get<unknown>('/proveedores')
    const records = Array.isArray(data)
      ? data
      : isRecord(data) && Array.isArray(data.proveedores)
        ? data.proveedores
        : undefined
    if (!records) {
      throw new InventarioServiceError('La respuesta de proveedores no tiene un formato válido.', 500)
    }
    return records
      .filter((record) => !isRecord(record) || record.activo !== false)
      .map(mapSupplier)
  } catch (error) {
    if (error instanceof InventarioServiceError) throw error
    if (axios.isAxiosError(error)) {
      const status = error.response?.status ?? 500
      const data = error.response?.data as { message?: unknown; detail?: unknown } | undefined
      throw new InventarioServiceError(
        typeof data?.message === 'string'
          ? data.message
          : typeof data?.detail === 'string'
            ? data.detail
            : 'No fue posible cargar los proveedores.',
        status,
      )
    }
    throw new InventarioServiceError('No fue posible cargar los proveedores.', 500)
  }
}

export async function createSupplier(name: string): Promise<SupplierRecord> {
  const normalizedName = name.trim().replace(/\s+/g, ' ')
  if (!normalizedName) {
    throw new InventarioServiceError(
      'Escribe el nombre del proveedor.',
      400,
      { supplierId: 'Escribe el nombre del proveedor.' },
    )
  }

  if (isDemoAuthEnabled) {
    await waitForDemo()
    const suppliers = readDemoSuppliers()
    const existing = suppliers.find((supplier) => (
      normalizeSupplierName(supplier.name) === normalizeSupplierName(normalizedName)
    ))
    if (existing) return existing
    const created = { id: `demo-supplier-${Date.now()}`, name: normalizedName }
    localStorage.setItem(suppliersStorageKey, JSON.stringify([...suppliers, created]))
    return created
  }

  try {
    const { data } = await http.post<unknown>(
      '/proveedores',
      { nombre: normalizedName },
      { mycellSkipGlobalErrorToast: true },
    )
    const record = isRecord(data) && isRecord(data.proveedor) ? data.proveedor : data
    if (!isRecord(record)) {
      throw new InventarioServiceError('La respuesta al crear el proveedor no tiene un formato válido.', 500)
    }
    const supplier = record as Partial<ApiSupplier>
    if (typeof supplier.id_proveedor !== 'number' && typeof supplier.id_proveedor !== 'string') {
      throw new InventarioServiceError('La respuesta al crear el proveedor no tiene un formato válido.', 500)
    }
    return {
      id: String(supplier.id_proveedor),
      name: typeof supplier.nombre === 'string' ? supplier.nombre : normalizedName,
    }
  } catch (error) {
    if (error instanceof InventarioServiceError) throw error
    const status = axios.isAxiosError(error) ? error.response?.status ?? 500 : 500
    const data = axios.isAxiosError(error)
      ? error.response?.data as { message?: unknown; detail?: unknown } | undefined
      : undefined
    const message = status === 409
      ? 'Ya existe un proveedor con ese nombre. Selecciónalo de la lista.'
      : typeof data?.message === 'string'
        ? data.message
        : typeof data?.detail === 'string'
          ? data.detail
          : 'No fue posible crear el proveedor.'
    throw new InventarioServiceError(
      message,
      status,
      status === 400 || status === 409 ? { supplierId: message } : {},
    )
  }
}

async function resolveSupplier(
  request: ManualEntryRequest,
  createMissing = true,
): Promise<ManualEntryRequest> {
  if (request.supplierId) return request
  const normalizedName = normalizeSupplierName(request.supplierName)
  if (!normalizedName) {
    throw new InventarioServiceError(
      'Escribe o selecciona un proveedor.',
      400,
      { supplierId: 'Escribe o selecciona un proveedor.' },
    )
  }

  const existing = (await listSuppliers()).find((supplier) => (
    normalizeSupplierName(supplier.name) === normalizedName
  ))
  const supplier = existing ?? (createMissing ? await createSupplier(request.supplierName) : undefined)
  return {
    ...request,
    supplierId: supplier?.id ?? '',
    supplierName: supplier?.name ?? request.supplierName.trim().replace(/\s+/g, ' '),
  }
}

function mapApiField(field: string): ManualEntryField | ManualEntryLineField | undefined {
  const normalized = field.toLocaleLowerCase()
  const fields: Record<string, ManualEntryField | ManualEntryLineField> = {
    proveedor: 'supplierId',
    id_proveedor: 'supplierId',
    supplier_id: 'supplierId',
    numero_documento: 'documentNumber',
    document_number: 'documentNumber',
    fecha_documento: 'documentDate',
    document_date: 'documentDate',
    id_local: 'localId',
    local_id: 'localId',
    local: 'localId',
    id_producto: 'productName',
    producto: 'productName',
    product_id: 'productName',
    nombre_producto: 'productName',
    nombre: 'productName',
    id_categoria: 'categoryId',
    categoria: 'categoryId',
    cantidad: 'quantity',
    quantity: 'quantity',
    costo_unitario: 'unitCost',
    unit_cost: 'unitCost',
  }
  return fields[normalized]
}

function getApiError(error: unknown): InventarioServiceError {
  if (!axios.isAxiosError(error)) {
    return new InventarioServiceError('No fue posible registrar la carga.', 500)
  }

  const status = error.response?.status ?? 500
  const data = error.response?.data as {
    message?: unknown
    detail?: unknown
    errors?: unknown
  } | undefined
  const responseMessage = typeof data?.message === 'string'
    ? data.message
    : typeof data?.detail === 'string'
      ? data.detail
      : undefined
  const fieldErrors: Partial<Record<ManualEntryField, string>> = {}
  const lineErrors: Record<number, Partial<Record<ManualEntryLineField, string>>> = {}
  const rawErrors = data?.errors ?? data?.detail

  const assignError = (path: unknown, message: unknown) => {
    if (typeof message !== 'string') return
    const parts = Array.isArray(path) ? path.map(String) : String(path).split(/[.[\]]+/).filter(Boolean)
    const fieldIndex = parts.findIndex((part) => part === 'lineas' || part === 'lines')
    if (fieldIndex >= 0) {
      const lineIndex = Number(parts[fieldIndex + 1])
      const field = mapApiField(parts[fieldIndex + 2] ?? '')
      if (Number.isInteger(lineIndex) && lineIndex >= 0 && field) {
        lineErrors[lineIndex] = { ...lineErrors[lineIndex], [field]: message }
      }
      return
    }
    const field = mapApiField(String(parts.at(-1) ?? ''))
    if (field === 'supplierId' || field === 'documentNumber' || field === 'documentDate' || field === 'localId') {
      fieldErrors[field] = message
    }
  }

  if (Array.isArray(rawErrors)) {
    rawErrors.forEach((item) => {
      if (!isRecord(item)) return
      assignError(item.loc ?? item.field, item.msg ?? item.message)
    })
  } else if (isRecord(rawErrors)) {
    Object.entries(rawErrors).forEach(([field, value]) => {
      const message = Array.isArray(value) ? value[0] : value
      if (field === 'lineas' && Array.isArray(value)) {
        value.forEach((lineError, index) => {
          if (!isRecord(lineError)) return
          Object.entries(lineError).forEach(([lineField, lineMessage]) => {
            assignError(['lineas', index, lineField], Array.isArray(lineMessage) ? lineMessage[0] : lineMessage)
          })
        })
      } else {
        assignError(field, message)
      }
    })
  }

  if (status === 409) {
    fieldErrors.documentNumber = 'Ya existe una carga con este documento para el proveedor.'
    return new InventarioServiceError(
      'Ya existe una carga con este documento para el proveedor.',
      status,
      fieldErrors,
      lineErrors,
    )
  }

  return new InventarioServiceError(
    responseMessage ?? 'No fue posible registrar la carga.',
    status,
    fieldErrors,
    lineErrors,
  )
}

function normalizeProductName(name: string) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase()
}

async function resolveNewProducts(request: ManualEntryRequest): Promise<ManualEntryRequest> {
  if (request.lines.every((line) => line.productId)) return request

  let products
  try {
    products = await listProducts('all')
  } catch {
    throw new InventarioServiceError('No fue posible verificar los productos antes de crear la carga.', 500)
  }

  const resolvedLines = [...request.lines]
  for (let index = 0; index < resolvedLines.length; index += 1) {
    const line = resolvedLines[index]
    if (line.productId) continue

    let existing = products.find((product) => (
      normalizeProductName(product.name) === normalizeProductName(line.productName)
    ))
    if (existing?.status === 'inactive') {
      throw new InventarioServiceError(
        `El producto "${existing.name}" está inactivo. Reactívalo antes de registrar su entrada.`,
        400,
        {},
        { [index]: { productName: 'El producto está inactivo.' } },
      )
    }

    if (!existing) {
      try {
        existing = await createProduct({
          name: line.productName,
          categoryId: line.categoryId,
          margin: null,
          salePrice: null,
          minimumStock: 2,
          warrantyDays: 30,
        }, { skipGlobalErrorToast: true, allowUncategorizedPending: true })
      } catch (error) {
        if (error instanceof ProductosServiceError && error.status === 409) {
          try {
            existing = (await listProducts('all')).find((product) => (
              normalizeProductName(product.name) === normalizeProductName(line.productName)
              && product.status === 'active'
            ))
          } catch {
            existing = undefined
          }
        }
        if (!existing) {
          const message = error instanceof Error ? error.message : 'No fue posible crear el producto.'
          const status = error instanceof ProductosServiceError ? error.status : 500
          throw new InventarioServiceError(
            `No se pudo crear "${line.productName}": ${message}`,
            status,
            {},
            { [index]: { productName: message } },
          )
        }
      }
      products.push(existing)
    }

    resolvedLines[index] = {
      ...line,
      productId: existing.id,
      categoryId: existing.categoryId,
      categoryName: existing.categoryName,
      productName: existing.name,
    }
  }

  return { ...request, lines: resolvedLines }
}

export async function registerInitialInventory(
  request: InitialInventoryRequest,
): Promise<InitialInventoryRecord> {
  if (!request.localId) {
    throw new InventarioServiceError('Selecciona el local.', 400)
  }
  if (!request.lines.length) {
    throw new InventarioServiceError('Agrega al menos un producto al inventario inicial.', 400)
  }
  const invalidLine = request.lines.findIndex((line) => (
    !line.productId
    || !Number.isInteger(line.quantity)
    || line.quantity <= 0
    || !Number.isFinite(line.unitCost)
    || line.unitCost <= 0
  ))
  if (invalidLine >= 0) {
    throw new InventarioServiceError(
      'Revisa los productos: la cantidad y el costo deben ser mayores que cero.',
      400,
      {},
      { [invalidLine]: { quantity: 'Cantidad o costo inválido.' } },
    )
  }

  if (isDemoAuthEnabled) {
    await waitForDemo()
    let recordedLocalIds: string[] = []
    try {
      const stored = localStorage.getItem(initialInventoryStorageKey)
      const parsed: unknown = stored ? JSON.parse(stored) : []
      if (Array.isArray(parsed)) recordedLocalIds = parsed.filter((value): value is string => typeof value === 'string')
    } catch {
      recordedLocalIds = []
    }
    if (recordedLocalIds.includes(request.localId)) {
      throw new InventarioServiceError('Este local ya tiene inventario inicial.', 409)
    }

    applyDemoStockEntry(request.localId, request.lines.map((line) => ({
      productId: line.productId,
      quantity: line.quantity,
      unitCost: line.unitCost,
    })))
    localStorage.setItem(initialInventoryStorageKey, JSON.stringify([...recordedLocalIds, request.localId]))
  } else {
    try {
      const { data } = await http.post<ApiLoadResponse>(
        '/cargas',
        {
          tipo: 'inventario_inicial',
          id_local: request.localId,
          lineas: request.lines.map((line) => ({
            id_producto: line.productId,
            cantidad: line.quantity,
            costo_unitario: line.unitCost,
          })),
        },
        { mycellSkipGlobalErrorToast: true },
      )
      const createdId = data?.id_carga === undefined ? `initial-${Date.now()}` : String(data.id_carga)
      const totalCost = request.lines.reduce((total, line) => total + line.quantity * line.unitCost, 0)
      return {
        ...request,
        id: createdId,
        totalCost,
        createdAt: new Date().toISOString(),
      }
    } catch (error) {
      if (!axios.isAxiosError(error)) {
        throw new InventarioServiceError('No fue posible registrar el inventario inicial.', 500)
      }
      const status = error.response?.status ?? 500
      const data = error.response?.data as { message?: unknown; detail?: unknown } | undefined
      if (status === 409) {
        throw new InventarioServiceError('Este local ya tiene inventario inicial.', 409)
      }
      throw new InventarioServiceError(
        typeof data?.message === 'string'
          ? data.message
          : typeof data?.detail === 'string'
            ? data.detail
            : 'No fue posible registrar el inventario inicial.',
        status,
      )
    }
  }

  const totalCost = request.lines.reduce((total, line) => total + line.quantity * line.unitCost, 0)
  const record: InitialInventoryRecord = {
    ...request,
    id: `initial-${Date.now()}`,
    totalCost,
    createdAt: new Date().toISOString(),
  }
  if (isDemoAuthEnabled) {
    localStorage.setItem(initialInventoryRecordsStorageKey, JSON.stringify([
      ...readDemoInitialInventories(),
      record,
    ]))
  }
  return record
}

export async function registerManualEntry(
  request: ManualEntryRequest,
): Promise<ManualLoadRecord> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const resolvedSupplierRequest = await resolveSupplier(request)
    const loads = readDemoLoads()
    if (resolvedSupplierRequest.documentNumber.trim() && loads.some((load) => (
      load.status !== 'cancelled'
      &&
      load.supplierId === resolvedSupplierRequest.supplierId
      && normalizeProductName(load.documentNumber) === normalizeProductName(resolvedSupplierRequest.documentNumber)
    ))) {
      throw new InventarioServiceError(
        'Ya existe una carga con este documento para el proveedor.',
        409,
        { documentNumber: 'Ya existe una carga con este documento para el proveedor.' },
      )
    }

    const resolvedRequest = await resolveNewProducts(resolvedSupplierRequest)
    const totalCost = resolvedRequest.lines.reduce((total, line) => total + line.quantity * line.unitCost, 0)
    const created: ManualLoadRecord = {
      ...resolvedRequest,
      id: `demo-load-${Date.now()}`,
      totalCost,
      createdAt: new Date().toISOString(),
      status: 'active',
    }
    applyDemoStockEntry(resolvedRequest.localId, resolvedRequest.lines)
    localStorage.setItem(loadsStorageKey, JSON.stringify([created, ...loads]))
    return created
  }

  const resolvedSupplierRequest = await resolveSupplier(request, false)
  const existingLoads = await listManualLoads()
  const duplicate = resolvedSupplierRequest.documentNumber.trim() && existingLoads.find((load) => (
    load.status !== 'cancelled'
    && load.supplierId === resolvedSupplierRequest.supplierId
    && normalizeProductName(load.documentNumber) === normalizeProductName(resolvedSupplierRequest.documentNumber)
  ))
  if (duplicate) {
    throw new InventarioServiceError(
      'Ya existe una carga con este documento para el proveedor.',
      409,
      { documentNumber: 'Ya existe una carga con este documento para el proveedor.' },
    )
  }

  try {
    const { data } = await http.post<ApiLoadResponse>(
      '/cargas',
      {
        ...(resolvedSupplierRequest.supplierId
          ? { id_proveedor: resolvedSupplierRequest.supplierId }
          : { nombre_proveedor: resolvedSupplierRequest.supplierName }),
        numero_documento: resolvedSupplierRequest.documentNumber,
        fecha_documento: resolvedSupplierRequest.documentDate,
        id_local: resolvedSupplierRequest.localId,
        lineas: resolvedSupplierRequest.lines.map((line) => ({
          ...(line.productId
            ? { id_producto: line.productId }
            : {
              nombre_producto: line.productName,
              id_categoria: line.categoryId || null,
            }),
          cantidad: line.quantity,
          costo_unitario: line.unitCost,
        })),
      },
      { mycellSkipGlobalErrorToast: true },
    )
    const totalCost = resolvedSupplierRequest.lines.reduce((total, line) => total + line.quantity * line.unitCost, 0)
    return {
      ...resolvedSupplierRequest,
      id: data?.id_carga === undefined ? `load-${Date.now()}` : String(data.id_carga),
      totalCost,
      createdAt: new Date().toISOString(),
      status: 'active',
    }
  } catch (error) {
    throw getApiError(error)
  }
}
