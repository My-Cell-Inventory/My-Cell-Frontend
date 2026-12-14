import { http } from '../../../shared/services/http'
import {
  findDemoAccountByDocument,
  getDemoPasswordForAccount,
} from '../demo/demoCredentials'
import { isDemoAuthEnabled } from '../demo/isDemoAuthEnabled'
import { getDemoManagedUserByDocument } from '../../users/api/usersService'
import type { IdentityProfile, LoginRequest, LoginResponse } from '../types'

interface ApiLoginResponse {
  token: string
  expira_en?: string
  expires_at?: string
  usuario: ApiIdentityProfile
}

interface ApiIdentityProfile {
  id_usuario: number | string
  numero_documento?: string
  nombres: string
  apellidos: string
  rol: string
  tipo_dueno?: 'principal' | 'secundario'
  modulos: string[]
  id_local?: number | string | null
  local_asignado?: string | null
}

interface ApiCurrentUserResponse {
  usuario: ApiIdentityProfile
  expira_en?: string
  expires_at?: string
}

interface ApiRefreshResponse {
  access_token: string
  expira_en?: string
  expires_at?: string
}

export class IdentityApiError extends Error {
  readonly status: number

  constructor(
    message: string,
    status: number,
  ) {
    super(message)
    this.name = 'IdentityApiError'
    this.status = status
  }
}

function createDemoResponse(
  account: IdentityProfile,
  token: string,
): LoginResponse {
  return { token, usuario: account }
}

async function loginWithDemo(payload: LoginRequest): Promise<LoginResponse> {
  await new Promise((resolve) => window.setTimeout(resolve, 350))

  if (!payload.numeroDocumento.trim() || !payload.contrasena) {
    throw new IdentityApiError('Completa los campos requeridos.', 400)
  }

  const documentNumber = payload.numeroDocumento.trim()
  const account = findDemoAccountByDocument(documentNumber)
  const managedUser = getDemoManagedUserByDocument(documentNumber)
  if (!account || !managedUser) {
    throw new IdentityApiError('Credenciales inválidas.', 401)
  }
  if (managedUser.status !== 'active') {
    throw new IdentityApiError(
      'La cuenta está desactivada. Pide al Dueño Principal que la reactive.',
      403,
    )
  }
  if (payload.contrasena !== getDemoPasswordForAccount(account.id)) {
    throw new IdentityApiError('Credenciales inválidas.', 401)
  }

  return createDemoResponse({
    ...account,
    name: `${managedUser.firstName} ${managedUser.lastName}`,
    role: managedUser.role,
    enabledModules: managedUser.enabledModules,
    assignedStore: managedUser.assignedStore ?? account.assignedStore,
    assignedStoreId: managedUser.assignedStoreId ?? account.assignedStoreId,
  }, `demo-token-${account.id}`)
}

function mapApiRole(user: ApiIdentityProfile): IdentityProfile['role'] {
  if (user.rol === 'encargado') return 'ENCARGADO'
  if (user.rol === 'dueno_principal' || (user.rol === 'dueno' && user.tipo_dueno === 'principal')) {
    return 'DUEÑO_PRINCIPAL'
  }
  if (user.rol === 'dueno_secundario' || (user.rol === 'dueno' && user.tipo_dueno === 'secundario')) {
    return 'DUEÑO_SECUNDARIO'
  }
  throw new IdentityApiError('La respuesta del perfil tiene un rol no válido.', 502)
}

function mapApiProfile(
  user: ApiIdentityProfile,
  documentNumber: string,
): IdentityProfile {
  if (!user || typeof user !== 'object') {
    throw new IdentityApiError('La respuesta del perfil no tiene un formato válido.', 502)
  }
  const role = mapApiRole(user)
  if (
    (typeof user.id_usuario !== 'string' && typeof user.id_usuario !== 'number')
    || typeof user.nombres !== 'string'
    || typeof user.apellidos !== 'string'
    || !Array.isArray(user.modulos)
    || !user.modulos.every((module) => typeof module === 'string')
    || (role === 'ENCARGADO'
      && (user.id_local === undefined || user.id_local === null || String(user.id_local).trim() === ''))
  ) {
    throw new IdentityApiError('La respuesta del perfil no tiene un formato válido.', 502)
  }
  return {
    id: String(user.id_usuario),
    documentNumber: user.numero_documento ?? documentNumber,
    name: [user.nombres, user.apellidos].filter(Boolean).join(' '),
    role,
    enabledModules: user.modulos,
    ...(user.local_asignado !== undefined ? { assignedStore: user.local_asignado } : {}),
    ...(user.id_local === undefined || user.id_local === null
      ? {}
      : { assignedStoreId: String(user.id_local) }),
  }
}

export const identityApi = {
  async login(payload: LoginRequest): Promise<LoginResponse> {
    if (isDemoAuthEnabled) {
      return loginWithDemo(payload)
    }

    const { data } = await http.post<ApiLoginResponse>('/auth/login', {
      numero_documento: payload.numeroDocumento,
      contrasena: payload.contrasena,
    })

    if (!data || typeof data.token !== 'string' || !data.token.trim()) {
      throw new IdentityApiError('La respuesta de inicio de sesión no tiene un formato válido.', 502)
    }
    return {
      token: data.token,
      expiresAt: data.expira_en ?? data.expires_at,
      usuario: mapApiProfile(data.usuario, payload.numeroDocumento),
    }
  },

  async currentUser(documentNumber: string): Promise<{
    usuario: IdentityProfile
    expiresAt?: string
  }> {
    if (isDemoAuthEnabled) {
      throw new IdentityApiError('La consulta de sesión no está disponible en modo demo.', 400)
    }

    const { data } = await http.get<ApiCurrentUserResponse>('/auth/me')
    if (!data?.usuario) {
      throw new IdentityApiError('La respuesta del perfil no tiene un formato válido.', 500)
    }
    return {
      usuario: mapApiProfile(data.usuario, documentNumber),
      expiresAt: data.expira_en ?? data.expires_at,
    }
  },

  async refreshSession(): Promise<{ token: string; expiresAt?: string }> {
    if (isDemoAuthEnabled) {
      throw new IdentityApiError('La renovación de sesión no está disponible en modo demo.', 400)
    }

    const { data } = await http.post<ApiRefreshResponse>('/auth/refresh')
    if (!data?.access_token) {
      throw new IdentityApiError('El servidor no devolvió un token renovado.', 500)
    }
    return {
      token: data.access_token,
      expiresAt: data.expira_en ?? data.expires_at,
    }
  },

  async logout(): Promise<void> {
    if (isDemoAuthEnabled) return
    await http.post('/auth/logout', undefined, { timeout: 5000 })
  },
}
