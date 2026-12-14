import axios from 'axios'
import { setDemoAccountModules } from '../../../shared/auth/demoAccessOverrides'
import { http } from '../../../shared/services/http'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import {
  assignDemoManagerToLocal,
  removeDemoManagerFromLocals,
} from './demoManagerAssignments'
import type { LocalRecord } from '../../locales/types'
import type { AuditEntry, ManagedUser, UserFormValues } from '../types'

const usersStorageKey = 'mycell_demo_users'
const auditStorageKey = 'mycell_demo_audit'
const demoDelayMs = 250

const initialUsers: ManagedUser[] = [
  {
    id: 'demo-owner',
    firstName: 'Marcela',
    lastName: 'Ospina Ruiz',
    documentNumber: '52123456',
    email: 'marcela.ospina@mycell.co',
    role: 'DUEÑO_PRINCIPAL',
    enabledModules: [
      'identity',
      'stores',
      'catalog',
      'inventory',
      'sales',
      'cash',
      'after-sales',
      'stock-control',
      'reports',
      'audit',
    ],
    assignedStore: null,
    status: 'active',
  },
  {
    id: 'demo-owner-secondary',
    firstName: 'Julián',
    lastName: 'Ospina Mejía',
    documentNumber: '1020304050',
    email: 'julian.ospina@mycell.co',
    role: 'DUEÑO_SECUNDARIO',
    enabledModules: ['catalog', 'inventory'],
    assignedStore: null,
    status: 'active',
  },
  {
    id: 'demo-manager',
    firstName: 'Laura',
    lastName: 'Gómez Patiño',
    documentNumber: '1032456789',
    email: 'laura.gomez@mycell.co',
    role: 'ENCARGADO',
    enabledModules: ['catalog', 'sales', 'cash', 'after-sales', 'stock-control'],
    assignedStore: 'Local Centro',
    status: 'active',
  },
  {
    id: 'demo-manager-2',
    firstName: 'Andrés',
    lastName: 'Rojas Vélez',
    documentNumber: '80765432',
    email: 'andres.rojas@mycell.co',
    role: 'ENCARGADO',
    enabledModules: ['catalog', 'sales', 'cash', 'after-sales', 'stock-control'],
    assignedStore: 'Local Unicentro',
    status: 'active',
  },
  {
    id: 'demo-manager-3',
    firstName: 'Diana',
    lastName: 'Castro Leal',
    documentNumber: '1019876543',
    email: 'diana.castro@mycell.co',
    role: 'ENCARGADO',
    enabledModules: ['catalog', 'sales', 'cash', 'after-sales', 'stock-control'],
    assignedStore: null,
    status: 'inactive',
  },
]

const initialAuditEntries: AuditEntry[] = [
  {
    id: 'audit-1',
    timestamp: '2026-12-09T17:42:00-05:00',
    userName: 'Laura Gómez',
    userRole: 'ENCARGADO',
    store: 'Local Centro',
    action: 'Venta',
    detail: 'Venta #1050 por $50.000 (Transferencia)',
  },
  {
    id: 'audit-2',
    timestamp: '2026-12-09T12:30:00-05:00',
    userName: 'Laura Gómez',
    userRole: 'ENCARGADO',
    store: 'Local Centro',
    action: 'Caja',
    detail: 'Retiro del Dueño por $50.000',
  },
  {
    id: 'audit-3',
    timestamp: '2026-12-06T10:14:00-05:00',
    userName: 'Marcela Ospina',
    userRole: 'DUEÑO_PRINCIPAL',
    store: 'Local Centro',
    action: 'Mercancía',
    detail: 'Carga GREEN TECH REM-2291 registrada (3 líneas)',
  },
  {
    id: 'audit-4',
    timestamp: '2026-12-07T16:22:00-05:00',
    userName: 'Laura Gómez',
    userRole: 'ENCARGADO',
    store: 'Local Centro',
    action: 'Dañado',
    detail: '1 × Vidrio templado iPhone 13 — Kevin Arango',
  },
  {
    id: 'audit-5',
    timestamp: '2026-12-08T09:18:00-05:00',
    userName: 'Julián Ospina',
    userRole: 'DUEÑO_SECUNDARIO',
    store: 'Local Unicentro',
    action: 'Precios',
    detail: 'Actualizó el precio de 4 productos',
  },
  {
    id: 'audit-6',
    timestamp: '2026-12-08T11:05:00-05:00',
    userName: 'Marcela Ospina',
    userRole: 'DUEÑO_PRINCIPAL',
    store: 'Todos los locales',
    action: 'Usuarios',
    detail: 'Actualizó los permisos de Julián Ospina',
  },
]

interface ApiManagedUser {
  id_usuario: string | number
  nombres: string
  apellidos: string
  numero_documento: string
  email: string
  rol: string
  tipo_dueno?: 'principal' | 'secundario'
  modulos?: string[]
  id_local?: string | number | null
  local_asignado?: string | null
  estado?: string
}

interface ApiAuditEntry {
  id: string | number
  fecha_hora: string
  usuario: string
  rol: ApiManagedUser['rol']
  local: string
  accion: string
  detalle: string
}

export class UsersServiceError extends Error {
  readonly status: number
  readonly fieldErrors: Partial<Record<keyof UserFormValues, string>>

  constructor(
    message: string,
    status: number,
    fieldErrors: Partial<Record<keyof UserFormValues, string>> = {},
  ) {
    super(message)
    this.name = 'UsersServiceError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

function isManagedUser(value: unknown): value is ManagedUser {
  if (!value || typeof value !== 'object') return false
  const user = value as Partial<ManagedUser>
  return typeof user.id === 'string'
    && typeof user.firstName === 'string'
    && typeof user.lastName === 'string'
    && typeof user.documentNumber === 'string'
    && typeof user.email === 'string'
    && ['DUEÑO_PRINCIPAL', 'DUEÑO_SECUNDARIO', 'ENCARGADO'].includes(user.role ?? '')
    && Array.isArray(user.enabledModules)
    && (user.assignedStore === null || typeof user.assignedStore === 'string')
    && (user.status === 'active' || user.status === 'inactive')
}

function readStoredList<T>(
  key: string,
  isItem: (value: unknown) => value is T,
): T[] | null {
  const stored = localStorage.getItem(key)
  if (!stored) return null

  try {
    const parsed: unknown = JSON.parse(stored)
    return Array.isArray(parsed) && parsed.every(isItem) ? parsed : null
  } catch {
    return null
  }
}

function readDemoUsers() {
  const storedUsers = readStoredList(usersStorageKey, isManagedUser)
  if (storedUsers) return storedUsers

  return initialUsers.map((user) => {
    if (user.id !== 'demo-owner-secondary') return user
    const modules = getStoredSecondaryModules()
    return modules ? { ...user, enabledModules: modules } : user
  })
}

function getStoredSecondaryModules() {
  try {
    const stored = localStorage.getItem('mycell_demo_account_modules')
    if (!stored) return null
    const parsed: unknown = JSON.parse(stored)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const modules = (parsed as Record<string, unknown>)['demo-owner-secondary']
    return Array.isArray(modules) && modules.every((item) => typeof item === 'string')
      ? modules as string[]
      : null
  } catch {
    return null
  }
}

function writeDemoUsers(users: ManagedUser[]) {
  localStorage.setItem(usersStorageKey, JSON.stringify(users))
}

export function updateDemoManagerStoreAssignment(managerId: string, storeName: string | null) {
  if (!isDemoAuthEnabled) return

  const users = readDemoUsers()
  const manager = users.find((candidate) => (
    candidate.id === managerId && candidate.role === 'ENCARGADO'
  ))
  if (!manager || (storeName && manager.status !== 'active')) {
    throw new UsersServiceError('No se encontró el Encargado seleccionado.', 404)
  }

  writeDemoUsers(users.map((candidate) => (
    candidate.id === managerId
      ? { ...candidate, assignedStore: storeName }
      : candidate
  )))
}

function isAuditEntry(value: unknown): value is AuditEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Partial<AuditEntry>
  return typeof entry.id === 'string'
    && typeof entry.timestamp === 'string'
    && typeof entry.userName === 'string'
    && typeof entry.userRole === 'string'
    && typeof entry.store === 'string'
    && typeof entry.action === 'string'
    && typeof entry.detail === 'string'
}

function readDemoAuditEntries() {
  return readStoredList(auditStorageKey, isAuditEntry) ?? initialAuditEntries
}

function writeDemoAuditEntries(entries: AuditEntry[]) {
  localStorage.setItem(auditStorageKey, JSON.stringify(entries))
}

function mapApiRole(user: ApiManagedUser): ManagedUser['role'] {
  if (user.rol === 'encargado') return 'ENCARGADO'
  if (user.rol === 'dueno_principal' || (user.rol === 'dueno' && user.tipo_dueno === 'principal')) {
    return 'DUEÑO_PRINCIPAL'
  }
  if (user.rol === 'dueno_secundario' || (user.rol === 'dueno' && user.tipo_dueno === 'secundario')) {
    return 'DUEÑO_SECUNDARIO'
  }
  throw new UsersServiceError('El servidor devolvió un rol de usuario no válido.', 502)
}

function mapApiUser(user: ApiManagedUser): ManagedUser {
  if (
    !user
    || (typeof user.id_usuario !== 'string' && typeof user.id_usuario !== 'number')
    || typeof user.nombres !== 'string'
    || typeof user.apellidos !== 'string'
    || typeof user.numero_documento !== 'string'
    || typeof user.email !== 'string'
    || (user.estado !== 'activo' && user.estado !== 'inactivo')
    || (user.modulos !== undefined
      && (!Array.isArray(user.modulos) || !user.modulos.every((module) => typeof module === 'string')))
  ) {
    throw new UsersServiceError('El servidor devolvió un usuario con formato no válido.', 502)
  }
  const role = mapApiRole(user)
  if (
    role === 'ENCARGADO'
    && (user.id_local === undefined || user.id_local === null || String(user.id_local).trim() === '')
  ) {
    throw new UsersServiceError('El servidor devolvió un Encargado sin local asignado.', 502)
  }
  return {
    id: String(user.id_usuario),
    firstName: user.nombres,
    lastName: user.apellidos,
    documentNumber: user.numero_documento,
    email: user.email,
    role,
    enabledModules: user.modulos ?? [],
    assignedStore: user.local_asignado ?? null,
    assignedStoreId: user.id_local === undefined || user.id_local === null
      ? undefined
      : String(user.id_local),
    status: user.estado === 'inactivo' ? 'inactive' : 'active',
  }
}

function mapApiAuditEntry(entry: ApiAuditEntry): AuditEntry {
  const role = entry.rol === 'encargado'
    ? 'ENCARGADO'
    : entry.rol === 'dueno_secundario'
      ? 'DUEÑO_SECUNDARIO'
      : 'DUEÑO_PRINCIPAL'

  return {
    id: String(entry.id),
    timestamp: entry.fecha_hora,
    userName: entry.usuario,
    userRole: role,
    store: entry.local,
    action: entry.accion,
    detail: entry.detalle,
  }
}

function parseApiErrors(error: unknown): UsersServiceError {
  if (!axios.isAxiosError(error)) {
    return new UsersServiceError('No fue posible completar la solicitud.', 500)
  }

  const status = error.response?.status ?? 0
  const data = error.response?.data as {
    message?: unknown
    errors?: unknown
    detail?: unknown
  } | undefined
  const rawErrors = data?.errors ?? data?.detail
  const fieldErrors: Partial<Record<keyof UserFormValues, string>> = {}
  const fields: Record<string, keyof UserFormValues> = {
    nombres: 'firstName',
    apellidos: 'lastName',
    numero_documento: 'documentNumber',
    email: 'email',
    id_local: 'assignedStore',
    local_id: 'assignedStore',
    local_asignado: 'assignedStore',
    local: 'assignedStore',
    acepta_aviso: 'acceptedAge',
    firstName: 'firstName',
    lastName: 'lastName',
    documentNumber: 'documentNumber',
    assignedStore: 'assignedStore',
    acceptedAge: 'acceptedAge',
  }

  if (Array.isArray(rawErrors)) {
    rawErrors.forEach((item) => {
      if (!item || typeof item !== 'object') return
      const errorItem = item as { loc?: unknown; msg?: unknown; message?: unknown }
      const location = Array.isArray(errorItem.loc)
        ? errorItem.loc.at(-1)
        : errorItem.loc
      const key = typeof location === 'string' ? fields[location] : undefined
      const message = errorItem.msg ?? errorItem.message
      if (key && typeof message === 'string') fieldErrors[key] = message
    })
  } else if (rawErrors && typeof rawErrors === 'object') {
    Object.entries(rawErrors).forEach(([field, value]) => {
      const key = fields[field]
      const message = Array.isArray(value) ? value[0] : value
      if (key && typeof message === 'string') fieldErrors[key] = message
    })
  }

  if (status === 409) {
    const responseMessage = typeof data?.message === 'string'
      ? data.message
      : typeof data?.detail === 'string'
        ? data.detail
        : ''
    const isLocalConflict = Boolean(fieldErrors.assignedStore)
      || /local|encargad/i.test(responseMessage)

    if (isLocalConflict) {
      fieldErrors.assignedStore ??= 'Este local ya tiene un Encargado activo.'
      return new UsersServiceError(
        responseMessage || fieldErrors.assignedStore,
        status,
        fieldErrors,
      )
    }

    fieldErrors.documentNumber = 'Documento/email ya registrado'
    fieldErrors.email = 'Documento/email ya registrado'
    return new UsersServiceError(
      responseMessage || 'Documento/email ya registrado',
      status,
      fieldErrors,
    )
  }

  return new UsersServiceError(
    typeof data?.message === 'string'
      ? data.message
      : typeof data?.detail === 'string'
        ? data.detail
      : status === 400
        ? 'Revisa los campos indicados.'
        : 'No fue posible completar la solicitud.',
    status,
    fieldErrors,
  )
}

function waitForDemo() {
  return new Promise<void>((resolve) => window.setTimeout(resolve, demoDelayMs))
}

export async function listManagedUsers(): Promise<ManagedUser[]> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    return readDemoUsers()
  }

  try {
    const { data } = await http.get<{ usuarios: ApiManagedUser[] }>('/usuarios')
    return data.usuarios.map(mapApiUser)
  } catch (error) {
    if (error instanceof UsersServiceError) throw error
    throw parseApiErrors(error)
  }
}

export function getDemoManagedUserByDocument(documentNumber: string): ManagedUser | undefined {
  if (!isDemoAuthEnabled) return undefined
  return readDemoUsers().find((user) => user.documentNumber === documentNumber)
}

export async function getManagedUserDetail(userId: string): Promise<ManagedUser> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const user = readDemoUsers().find((candidate) => candidate.id === userId)
    if (!user) throw new UsersServiceError('No se encontró el usuario.', 404)
    return user
  }

  try {
    const { data } = await http.get<ApiManagedUser>(`/usuarios/${encodeURIComponent(userId)}`)
    return mapApiUser(data)
  } catch (error) {
    throw parseApiErrors(error)
  }
}

export async function getManagedUserModules(
  userId: string,
): Promise<{ user: ManagedUser; modules: string[] }> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const user = readDemoUsers().find((candidate) => candidate.id === userId)
    if (!user) throw new UsersServiceError('No se encontró el usuario.', 404)
    if (user.role !== 'DUEÑO_SECUNDARIO') {
      throw new UsersServiceError('No tienes permiso para modificar los módulos de este usuario.', 403)
    }
    return { user, modules: [...user.enabledModules] }
  }

  let userData: ApiManagedUser
  try {
    const userResponse = await http.get<ApiManagedUser>(
      `/usuarios/${encodeURIComponent(userId)}`,
    )
    userData = userResponse.data
  } catch (error) {
    throw parseApiErrors(error)
  }

  const user = mapApiUser(userData)
  if (user.role !== 'DUEÑO_SECUNDARIO') {
    throw new UsersServiceError('No tienes permiso para modificar los módulos de este usuario.', 403)
  }

  let moduleData: { modulos: string[] }
  try {
    const modulesResponse = await http.get<{ modulos: string[] }>(
      `/usuarios/${encodeURIComponent(userId)}/modulos`,
    )
    moduleData = modulesResponse.data
  } catch (error) {
    throw parseApiErrors(error)
  }

  if (!Array.isArray(moduleData.modulos)) {
    throw new UsersServiceError('La respuesta de módulos no tiene un formato válido.', 500)
  }

  return { user, modules: moduleData.modulos }
}

export async function updateManagedUserModules(
  userId: string,
  modules: string[],
): Promise<string[]> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const users = readDemoUsers()
    const user = users.find((candidate) => candidate.id === userId)
    if (!user) throw new UsersServiceError('No se encontró el usuario.', 404)
    if (user.role !== 'DUEÑO_SECUNDARIO') {
      throw new UsersServiceError('No tienes permiso para modificar los módulos de este usuario.', 403)
    }

    writeDemoUsers(users.map((candidate) => (
      candidate.id === userId
        ? { ...candidate, enabledModules: [...modules] }
        : candidate
    )))
    setDemoAccountModules(userId, modules)
    return [...modules]
  }

  try {
    await http.put(`/usuarios/${encodeURIComponent(userId)}/modulos`, { modulos: modules })
    return [...modules]
  } catch (error) {
    throw parseApiErrors(error)
  }
}

export async function createManagedUser(values: UserFormValues): Promise<ManagedUser> {
  if (!values.acceptedAge) {
    throw new UsersServiceError(
      'Debes aceptar el aviso de mayoría de edad.',
      400,
      { acceptedAge: 'Debes aceptar el aviso de mayoría de edad.' },
    )
  }
  if (isDemoAuthEnabled) {
    await waitForDemo()
    const users = readDemoUsers()
    const documentExists = users.some((user) => user.documentNumber === values.documentNumber)
    const emailExists = users.some((user) => user.email.toLowerCase() === values.email.toLowerCase())

    if (documentExists || emailExists) {
      throw new UsersServiceError(
        'Documento/email ya registrado',
        409,
        {
          documentNumber: 'Documento/email ya registrado',
          email: 'Documento/email ya registrado',
        },
      )
    }

    if (
      values.role === 'ENCARGADO'
      && users.some((user) => (
        user.role === 'ENCARGADO'
        && user.status === 'active'
        && user.assignedStore?.toLocaleLowerCase() === values.assignedStore.toLocaleLowerCase()
      ))
    ) {
      throw new UsersServiceError(
        'Este local ya tiene un Encargado activo.',
        409,
        { assignedStore: 'Este local ya tiene un Encargado activo.' },
      )
    }

    const createdUser: ManagedUser = {
      id: `demo-user-${Date.now()}`,
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      documentNumber: values.documentNumber,
      email: values.email.trim().toLowerCase(),
      role: values.role,
      enabledModules: values.role === 'DUEÑO_SECUNDARIO'
        ? values.enabledModules
        : ['catalog', 'sales', 'cash', 'after-sales', 'stock-control'],
      assignedStore: values.role === 'ENCARGADO' ? values.assignedStore : null,
      assignedStoreId: values.role === 'ENCARGADO' ? values.assignedStoreId : undefined,
      status: 'active',
    }

    writeDemoUsers([...users, createdUser])
    return createdUser
  }

  if (values.role === 'ENCARGADO' && !values.assignedStoreId) {
    throw new UsersServiceError(
      'Selecciona el local asignado.',
      400,
      { assignedStore: 'Selecciona el local asignado.' },
    )
  }

  try {
    const { data } = await http.post<{ id_usuario: string | number }>('/usuarios', {
      nombres: values.firstName.trim(),
      apellidos: values.lastName.trim(),
      numero_documento: values.documentNumber,
      email: values.email.trim().toLowerCase(),
      rol: values.role === 'ENCARGADO' ? 'encargado' : 'dueno',
      tipo_dueno: values.role === 'DUEÑO_SECUNDARIO' ? 'secundario' : undefined,
      modulos: values.role === 'DUEÑO_SECUNDARIO' ? values.enabledModules : undefined,
      id_local: values.role === 'ENCARGADO' ? values.assignedStoreId : undefined,
      acepta_aviso: values.acceptedAge,
    })

    return {
      id: String(data.id_usuario),
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      documentNumber: values.documentNumber,
      email: values.email.trim().toLowerCase(),
      role: values.role,
      enabledModules: values.role === 'DUEÑO_SECUNDARIO' ? values.enabledModules : [],
      assignedStore: values.role === 'ENCARGADO' ? values.assignedStore : null,
      assignedStoreId: values.role === 'ENCARGADO' ? values.assignedStoreId : undefined,
      status: 'active',
    }
  } catch (error) {
    throw parseApiErrors(error)
  }
}

export async function updateManagedUser(
  user: ManagedUser,
  values: UserFormValues,
  locals: LocalRecord[],
): Promise<ManagedUser> {
  const selectedLocal = user.role === 'ENCARGADO'
    ? locals.find((local) => (
      local.id === values.assignedStoreId || local.name === values.assignedStore
    ))
    : undefined
  const updatedUser: ManagedUser = {
    ...user,
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    documentNumber: values.documentNumber,
    email: values.email.trim().toLowerCase(),
    enabledModules: user.enabledModules,
    assignedStore: user.role === 'ENCARGADO' ? values.assignedStore : null,
    assignedStoreId: user.role === 'ENCARGADO' ? selectedLocal?.id : undefined,
    status: user.role === 'ENCARGADO' && selectedLocal ? 'active' : user.status,
  }

  if (isDemoAuthEnabled) {
    await waitForDemo()
    const users = readDemoUsers()
    if (users.some((candidate) => (
      candidate.id !== user.id
      && (
        candidate.documentNumber === updatedUser.documentNumber
        || candidate.email.toLowerCase() === updatedUser.email.toLowerCase()
      )
    ))) {
      throw new UsersServiceError(
        'Documento/email ya registrado',
        409,
        {
          documentNumber: 'Documento/email ya registrado',
          email: 'Documento/email ya registrado',
        },
      )
    }

    if (user.role === 'ENCARGADO' && selectedLocal) {
      try {
        const assignment = assignDemoManagerToLocal(
          locals,
          users,
          selectedLocal.id,
          user.id,
          selectedLocal.name,
          `${updatedUser.firstName} ${updatedUser.lastName}`,
          true,
        )
        localStorage.setItem('mycell_demo_locales', JSON.stringify(assignment.locals))
        writeDemoUsers(assignment.users.map((candidate) => (
          candidate.id === user.id ? updatedUser : candidate
        )))
      } catch (error) {
        throw new UsersServiceError(
          error instanceof Error ? error.message : 'No fue posible asignar el local.',
          409,
          { assignedStore: 'No fue posible asignar este local.' },
        )
      }
    } else {
      writeDemoUsers(users.map((candidate) => (
        candidate.id === user.id ? updatedUser : candidate
      )))
    }

    return updatedUser
  }

  if (user.role === 'ENCARGADO' && !selectedLocal) {
    throw new UsersServiceError(
      'Selecciona un local válido.',
      400,
      { assignedStore: 'Selecciona un local válido.' },
    )
  }

  try {
    await http.put(`/usuarios/${encodeURIComponent(user.id)}`, {
      nombres: updatedUser.firstName,
      apellidos: updatedUser.lastName,
      numero_documento: updatedUser.documentNumber,
      email: updatedUser.email,
      id_local: user.role === 'ENCARGADO' ? selectedLocal?.id : undefined,
      estado: updatedUser.status === 'active' ? 'activo' : 'inactivo',
    })
    return updatedUser
  } catch (error) {
    throw parseApiErrors(error)
  }
}

export async function setManagedUserActive(
  user: ManagedUser,
  isActive: boolean,
): Promise<ManagedUser> {
  if (user.role === 'DUEÑO_PRINCIPAL') {
    throw new UsersServiceError('El Dueño Principal no se puede desactivar.', 403)
  }

  const updatedUser = { ...user, status: isActive ? 'active' as const : 'inactive' as const }

  if (isDemoAuthEnabled) {
    await waitForDemo()
    const users = readDemoUsers().map((candidate) => (
      candidate.id === user.id ? updatedUser : candidate
    ))
    writeDemoUsers(users)
    if (!isActive && user.role === 'ENCARGADO') {
      const locals = JSON.parse(localStorage.getItem('mycell_demo_locales') ?? '[]') as LocalRecord[]
      localStorage.setItem(
        'mycell_demo_locales',
        JSON.stringify(removeDemoManagerFromLocals(locals, user.id)),
      )
    }
    return updatedUser
  }

  try {
    await http.patch(`/usuarios/${encodeURIComponent(user.id)}/estado`, {
      activo: isActive,
    })
    return updatedUser
  } catch (error) {
    throw parseApiErrors(error)
  }
}

export async function listAuditEntries(): Promise<AuditEntry[]> {
  if (isDemoAuthEnabled) {
    await waitForDemo()
    return readDemoAuditEntries()
  }

  try {
    const { data } = await http.get<{ registros: ApiAuditEntry[] }>('/usuarios/bitacora')
    return data.registros.map(mapApiAuditEntry)
  } catch (error) {
    throw parseApiErrors(error)
  }
}

export async function recordDemoAuditEntry(entry: Omit<AuditEntry, 'id' | 'timestamp'>) {
  if (!isDemoAuthEnabled) return

  const entries = readDemoAuditEntries()
  writeDemoAuditEntries([{
    ...entry,
    id: `audit-${Date.now()}`,
    timestamp: new Date().toISOString(),
  }, ...entries])
}
