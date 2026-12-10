import axios from 'axios'
import { http } from '../../../shared/services/http'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import {
  assignDemoManagerToLocal,
  reconcileDemoLocalManagers,
} from '../../users/api/demoManagerAssignments'
import { listManagedUsers, updateDemoManagerStoreAssignment } from '../../users/api/usersService'
import type {
  LocalFormValues,
  LocalRecord,
  LocalStatus,
  SellerFormValues,
  SellerRecord,
} from '../types'

const localesStorageKey = 'mycell_demo_locales'
const sellersStorageKey = 'mycell_demo_sellers'
const demoDelayMs = 250

const initialLocals: LocalRecord[] = [
  {
    id: 'demo-local-centro',
    name: 'Local Centro',
    address: 'Cra. 7 # 12-45, Bogotá',
    managerId: 'demo-manager',
    managerName: null,
    status: 'active',
  },
  {
    id: 'demo-local-unicentro',
    name: 'Local Unicentro',
    address: 'Av. 15 # 124-30, Loc. 2-18, Bogotá',
    managerId: 'demo-manager-2',
    managerName: null,
    status: 'active',
  },
]

const initialSellers: SellerRecord[] = [
  {
    id: 'demo-seller-sofia',
    name: 'Sofía Martínez',
    localId: 'demo-local-centro',
    salesCount: 4,
    damagedCount: 0,
    status: 'active',
  },
  {
    id: 'demo-seller-kevin',
    name: 'Kevin Arango',
    localId: 'demo-local-centro',
    salesCount: 3,
    damagedCount: 1,
    status: 'active',
  },
  {
    id: 'demo-seller-brayan',
    name: 'Brayan Peña',
    localId: 'demo-local-centro',
    salesCount: 0,
    damagedCount: 0,
    status: 'inactive',
  },
  {
    id: 'demo-seller-camila',
    name: 'Camila Restrepo',
    localId: 'demo-local-unicentro',
    salesCount: 1,
    damagedCount: 0,
    status: 'active',
  },
  {
    id: 'demo-seller-mateo',
    name: 'Mateo Díaz',
    localId: 'demo-local-unicentro',
    salesCount: 1,
    damagedCount: 1,
    status: 'active',
  },
]

interface ApiLocal {
  id_local: string | number
  nombre: string
  direccion: string
  encargado_actual?: string | {
    id_usuario?: string | number
    nombre?: string
    nombres?: string
    apellidos?: string
  } | null
  activo: boolean
  vendedores_activos?: number
}

interface ApiSeller {
  id_vendedor: string | number
  nombre: string
  id_local: string | number
  ventas_registradas?: number
  danados?: number
  activo: boolean
}

export class LocalesServiceError extends Error {
  readonly status: number
  readonly fieldErrors: Partial<Record<'name' | 'localId', string>>

  constructor(
    message: string,
    status: number,
    fieldErrors: Partial<Record<'name' | 'localId', string>> = {},
  ) {
    super(message)
    this.name = 'LocalesServiceError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

function waitForDemo() {
  return new Promise<void>((resolve) => window.setTimeout(resolve, demoDelayMs))
}

function readStoredRecords<T>(key: string, isRecord: (value: unknown) => value is T): T[] | null {
  try {
    const stored = localStorage.getItem(key)
    if (!stored) return null
    const parsed: unknown = JSON.parse(stored)
    return Array.isArray(parsed) && parsed.every(isRecord) ? parsed : null
  } catch {
    return null
  }
}

function isLocalRecord(value: unknown): value is LocalRecord {
  if (!value || typeof value !== 'object') return false
  const local = value as Partial<LocalRecord>
  return typeof local.id === 'string'
    && typeof local.name === 'string'
    && typeof local.address === 'string'
    && (local.managerId === null || typeof local.managerId === 'string')
    && (local.managerName === null || typeof local.managerName === 'string')
    && (local.status === 'active' || local.status === 'inactive')
}

function isSellerRecord(value: unknown): value is SellerRecord {
  if (!value || typeof value !== 'object') return false
  const seller = value as Partial<SellerRecord>
  return typeof seller.id === 'string'
    && typeof seller.name === 'string'
    && typeof seller.localId === 'string'
    && typeof seller.salesCount === 'number'
    && typeof seller.damagedCount === 'number'
    && (seller.status === 'active' || seller.status === 'inactive')
}

function readDemoLocals() {
  return readStoredRecords(localesStorageKey, isLocalRecord) ?? initialLocals
}

function readDemoSellers() {
  return readStoredRecords(sellersStorageKey, isSellerRecord) ?? initialSellers
}

function writeDemoLocals(locals: LocalRecord[]) {
  localStorage.setItem(localesStorageKey, JSON.stringify(locals))
}

function writeDemoSellers(sellers: SellerRecord[]) {
  localStorage.setItem(sellersStorageKey, JSON.stringify(sellers))
}

function getApiError(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 0
    const responseData = error.response?.data as {
      message?: unknown
      detail?: unknown
      errors?: unknown
    } | undefined
    const responseMessage = responseData?.message ?? responseData?.detail
    const rawErrors = responseData?.errors ?? (
      typeof responseData?.detail === 'object' ? responseData.detail : undefined
    )
    const fields: Partial<Record<'name' | 'localId', string>> = {}
    const fieldNames: Record<string, 'name' | 'localId'> = {
      nombre: 'name',
      name: 'name',
      id_local: 'localId',
      local_id: 'localId',
      local: 'localId',
    }
    if (Array.isArray(rawErrors)) {
      rawErrors.forEach((item) => {
        if (!item || typeof item !== 'object') return
        const errorItem = item as { loc?: unknown; msg?: unknown; message?: unknown }
        const location = Array.isArray(errorItem.loc)
          ? errorItem.loc.at(-1)
          : errorItem.loc
        const key = typeof location === 'string' ? fieldNames[location] : undefined
        const message = errorItem.msg ?? errorItem.message
        if (key && typeof message === 'string') fields[key] = message
      })
    } else if (rawErrors && typeof rawErrors === 'object') {
      Object.entries(rawErrors).forEach(([field, value]) => {
        const key = fieldNames[field]
        const message = Array.isArray(value) ? value[0] : value
        if (key && typeof message === 'string') fields[key] = message
      })
    }
    if (status === 409 && !fields.name && !fields.localId) {
      fields.name = typeof responseMessage === 'string'
        ? responseMessage
        : 'No fue posible asignar este vendedor al local.'
    }
    return new LocalesServiceError(
      typeof responseMessage === 'string' ? responseMessage : fallback,
      status,
      fields,
    )
  }
  return new LocalesServiceError(fallback, 500)
}

function mapApiLocal(local: ApiLocal): LocalRecord {
  if (
    local.id_local === undefined
    || typeof local.nombre !== 'string'
    || typeof local.direccion !== 'string'
    || typeof local.activo !== 'boolean'
  ) {
    throw new LocalesServiceError('Un local tiene datos incompletos en la respuesta de la API.', 500)
  }

  const manager = local.encargado_actual
  if (typeof manager === 'string') {
    return {
      id: String(local.id_local),
      name: local.nombre,
      address: local.direccion,
      managerId: null,
      managerName: manager || null,
      status: local.activo ? 'active' : 'inactive',
    }
  }

  return {
    id: String(local.id_local),
    name: local.nombre,
    address: local.direccion,
    managerId: manager?.id_usuario === undefined ? null : String(manager.id_usuario),
    managerName: manager
      ? manager.nombre ?? ([manager.nombres, manager.apellidos].filter(Boolean).join(' ') || null)
      : null,
    status: local.activo ? 'active' : 'inactive',
  }
}

function mapApiSeller(seller: ApiSeller): SellerRecord {
  if (
    seller.id_vendedor === undefined
    || typeof seller.nombre !== 'string'
    || seller.id_local === undefined
    || typeof seller.activo !== 'boolean'
  ) {
    throw new LocalesServiceError('Un vendedor tiene datos incompletos en la respuesta de la API.', 500)
  }

  return {
    id: String(seller.id_vendedor),
    name: seller.nombre,
    localId: String(seller.id_local),
    salesCount: seller.ventas_registradas ?? 0,
    damagedCount: seller.danados ?? 0,
    status: seller.activo ? 'active' : 'inactive',
  }
}

function requireDemoLocal(locals: LocalRecord[], id: string) {
  const local = locals.find((candidate) => candidate.id === id)
  if (!local) throw new LocalesServiceError('No se encontró el local.', 404)
  return local
}

export async function listLocals(): Promise<LocalRecord[]> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const locals = reconcileDemoLocalManagers(readDemoLocals(), await listManagedUsers())
    writeDemoLocals(locals)
    return locals
  }

  try {
    const { data } = await http.get<ApiLocal[]>('/locales')
    if (!Array.isArray(data)) {
      throw new LocalesServiceError('La respuesta de locales no tiene un formato válido.', 500)
    }
    return data.map(mapApiLocal)
  } catch (error) {
    if (error instanceof LocalesServiceError) throw error
    throw getApiError(error, 'No fue posible cargar los locales. Intenta de nuevo.')
  }
}

export async function listSellers(localId?: string): Promise<SellerRecord[]> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const sellers = readDemoSellers()
    return localId ? sellers.filter((seller) => seller.localId === localId) : sellers
  }

  try {
    const { data } = await http.get<ApiSeller[]>('/vendedores', {
      params: localId ? { local: localId } : undefined,
    })
    if (!Array.isArray(data)) {
      throw new LocalesServiceError('La respuesta de vendedores no tiene un formato válido.', 500)
    }
    return data.map(mapApiSeller)
  } catch (error) {
    if (error instanceof LocalesServiceError) throw error
    throw getApiError(error, 'No fue posible cargar los vendedores. Intenta de nuevo.')
  }
}

export async function createLocal(values: LocalFormValues): Promise<LocalRecord> {
  const name = values.name.trim()
  const address = values.address.trim()
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const locals = readDemoLocals()
    if (locals.some((local) => local.name.toLowerCase() === name.toLowerCase())) {
      throw new LocalesServiceError('Ya existe un local con ese nombre.', 409)
    }
    const created: LocalRecord = {
      id: `demo-local-${Date.now()}`,
      name,
      address,
      managerId: null,
      managerName: null,
      status: 'active',
    }
    writeDemoLocals([...locals, created])
    return created
  }

  try {
    const { data } = await http.post<ApiLocal>('/locales', { nombre: name, direccion: address })
    return mapApiLocal(data)
  } catch (error) {
    throw getApiError(error, 'No fue posible registrar el local. Intenta de nuevo.')
  }
}

export async function updateLocal(
  localId: string,
  values: LocalFormValues,
): Promise<LocalRecord> {
  const name = values.name.trim()
  const address = values.address.trim()
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const locals = readDemoLocals()
    const local = requireDemoLocal(locals, localId)
    if (locals.some((candidate) => (
      candidate.id !== localId && candidate.name.toLowerCase() === name.toLowerCase()
    ))) {
      throw new LocalesServiceError('Ya existe un local con ese nombre.', 409)
    }
    const updated = { ...local, name, address }
    if (local.managerId) updateDemoManagerStoreAssignment(local.managerId, name)
    writeDemoLocals(locals.map((candidate) => candidate.id === localId ? updated : candidate))
    return updated
  }

  try {
    const { data } = await http.put<ApiLocal>(`/locales/${encodeURIComponent(localId)}`, {
      nombre: name,
      direccion: address,
    })
    return mapApiLocal(data)
  } catch (error) {
    throw getApiError(error, 'No fue posible actualizar el local. Intenta de nuevo.')
  }
}

export async function updateLocalStatus(
  local: LocalRecord,
  status: LocalStatus,
): Promise<LocalRecord> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const locals = readDemoLocals()
    const updated = { ...requireDemoLocal(locals, local.id), status }
    writeDemoLocals(locals.map((candidate) => candidate.id === local.id ? updated : candidate))
    return updated
  }

  try {
    await http.patch(`/locales/${encodeURIComponent(local.id)}/estado`, {
      activo: status === 'active',
    })
    return { ...local, status }
  } catch (error) {
    throw getApiError(error, 'No fue posible actualizar el estado del local. Intenta de nuevo.')
  }
}

export async function assignLocalManager(
  local: LocalRecord,
  managerId: string | null,
  managerName: string | null,
): Promise<LocalRecord> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const locals = readDemoLocals()
    const current = requireDemoLocal(locals, local.id)
    let updatedLocals: LocalRecord[]
    let updatedUsers: Awaited<ReturnType<typeof listManagedUsers>>
    try {
      const users = await listManagedUsers()
      const assignment = assignDemoManagerToLocal(
        locals,
        users,
        current.id,
        managerId,
        current.name,
        managerName,
      )
      updatedLocals = assignment.locals
      updatedUsers = assignment.users
    } catch (error) {
      throw new LocalesServiceError(
        error instanceof Error ? error.message : 'No fue posible asignar el Encargado.',
        409,
      )
    }
    const updated = updatedLocals.find((candidate) => candidate.id === local.id)
    if (!updated) throw new LocalesServiceError('No se pudo actualizar el local.', 500)
    localStorage.setItem(localesStorageKey, JSON.stringify(updatedLocals))
    localStorage.setItem('mycell_demo_users', JSON.stringify(updatedUsers))
    return updated
  }

  try {
    const { data } = await http.put<ApiLocal>(
      `/locales/${encodeURIComponent(local.id)}/encargado`,
      { id_usuario: managerId },
    )
    return mapApiLocal(data)
  } catch (error) {
    const apiError = getApiError(error, 'No fue posible cambiar el encargado. Intenta de nuevo.')
    if (apiError.status === 409 && !/local|encargad/i.test(apiError.message)) {
      throw new LocalesServiceError(
        'El Encargado ya está asignado a otro local.',
        apiError.status,
      )
    }
    throw apiError
  }
}

export async function createSeller(values: SellerFormValues): Promise<SellerRecord> {
  const name = values.name.trim()
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const locals = readDemoLocals()
    const local = requireDemoLocal(locals, values.localId)
    if (local.status !== 'active') {
      throw new LocalesServiceError('No puedes asignar vendedores a un local inactivo.', 400)
    }
    if (readDemoSellers().some((seller) => (
      seller.localId === values.localId
      && seller.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase()
      && seller.status === 'active'
    ))) {
      throw new LocalesServiceError(
        'Ya existe un vendedor activo con ese nombre en este local.',
        409,
        { name: 'Ya existe un vendedor activo con ese nombre en este local.' },
      )
    }
    const created: SellerRecord = {
      id: `demo-seller-${Date.now()}`,
      name,
      localId: values.localId,
      salesCount: 0,
      damagedCount: 0,
      status: 'active',
    }
    writeDemoSellers([...readDemoSellers(), created])
    return created
  }

  try {
    const { data } = await http.post<ApiSeller>('/vendedores', {
      nombre: name,
      id_local: values.localId,
    })
    return mapApiSeller(data)
  } catch (error) {
    throw getApiError(error, 'No fue posible registrar el vendedor. Intenta de nuevo.')
  }
}

export async function updateSeller(
  seller: SellerRecord,
  values: SellerFormValues,
): Promise<SellerRecord> {
  const name = values.name.trim()
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const sellers = readDemoSellers()
    if (!sellers.some((candidate) => candidate.id === seller.id)) {
      throw new LocalesServiceError('No se encontró el vendedor.', 404)
    }
    const assignedLocal = requireDemoLocal(readDemoLocals(), values.localId)
    if (assignedLocal.status !== 'active') {
      throw new LocalesServiceError('No puedes asignar vendedores a un local inactivo.', 400)
    }
    if (sellers.some((candidate) => (
      candidate.id !== seller.id
      && candidate.localId === values.localId
      && candidate.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase()
      && candidate.status === 'active'
    ))) {
      throw new LocalesServiceError(
        'Ya existe un vendedor activo con ese nombre en este local.',
        409,
        { name: 'Ya existe un vendedor activo con ese nombre en este local.' },
      )
    }
    if (values.localId !== seller.localId) {
      const archived = { ...seller, status: 'inactive' as const }
      const transferred: SellerRecord = {
        id: `demo-seller-${Date.now()}`,
        name,
        localId: values.localId,
        salesCount: 0,
        damagedCount: 0,
        status: 'active',
      }
      writeDemoSellers([
        ...sellers.map((candidate) => candidate.id === seller.id ? archived : candidate),
        transferred,
      ])
      return transferred
    }

    const updated = { ...seller, name }
    writeDemoSellers(sellers.map((candidate) => candidate.id === seller.id ? updated : candidate))
    return updated
  }

  if (values.localId !== seller.localId) {
    if (seller.status === 'active') {
      try {
        await http.patch(`/vendedores/${encodeURIComponent(seller.id)}/estado`, { activo: false })
      } catch (error) {
        throw getApiError(error, 'No fue posible desactivar al vendedor en el local anterior.')
      }
    }

    try {
      const { data } = await http.post<ApiSeller>('/vendedores', {
        nombre: name,
        id_local: values.localId,
      })
      return mapApiSeller(data)
    } catch (error) {
      if (seller.status === 'active') {
        try {
          await http.patch(`/vendedores/${encodeURIComponent(seller.id)}/estado`, { activo: true })
        } catch {
          throw new LocalesServiceError(
            'No se pudo completar el traslado ni restaurar el estado anterior del vendedor.',
            500,
          )
        }
      }
      throw getApiError(error, 'No fue posible activar al vendedor en el nuevo local.')
    }
  }

  try {
    const { data } = await http.put<ApiSeller>(
      `/vendedores/${encodeURIComponent(seller.id)}`,
      { nombre: name, id_local: values.localId },
    )
    const updated = mapApiSeller(data)
    if (values.localId !== seller.localId && seller.status === 'inactive') {
      await http.patch(`/vendedores/${encodeURIComponent(seller.id)}/estado`, { activo: true })
      return { ...updated, status: 'active' }
    }
    return updated
  } catch (error) {
    throw getApiError(error, 'No fue posible actualizar el vendedor. Intenta de nuevo.')
  }
}

export async function updateSellerStatus(
  seller: SellerRecord,
  status: LocalStatus,
): Promise<SellerRecord> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const sellers = readDemoSellers()
    if (!sellers.some((candidate) => candidate.id === seller.id)) {
      throw new LocalesServiceError('No se encontró el vendedor.', 404)
    }
    const updated = { ...seller, status }
    writeDemoSellers(sellers.map((candidate) => candidate.id === seller.id ? updated : candidate))
    return updated
  }

  try {
    await http.patch(`/vendedores/${encodeURIComponent(seller.id)}/estado`, {
      activo: status === 'active',
    })
    return { ...seller, status }
  } catch (error) {
    throw getApiError(error, 'No fue posible actualizar el estado del vendedor. Intenta de nuevo.')
  }
}
