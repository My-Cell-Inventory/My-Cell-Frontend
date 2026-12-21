import { http } from '../../../shared/services/http'
import type { IdentityProfile, LoginRequest, LoginResponse } from '../types'

interface ApiLoginResponse {
  access_token: string
  expires_at?: string
  usuario: ApiIdentityProfile
  modulos: string[]
}

interface ApiIdentityProfile {
  user_id: number | string
  nombre: string
  correo: string
  rol: 'owner' | 'manager'
  is_principal: boolean
}

interface ApiCurrentUserResponse {
  usuario: ApiIdentityProfile
  modulos: string[]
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

const moduleKeysByCode: Readonly<Record<string, readonly string[]>> = {
  'RF-1': ['identity'],
  'RF-2': ['stores'],
  'RF-3': ['catalog'],
  'RF-4': ['inventory'],
  'RF-5': ['sales', 'cash'],
  'RF-6': ['after-sales'],
  'RF-7': ['stock-control'],
  'RF-8': ['reports'],
  'RF-9': ['audit'],
}

function mapApiProfile(
  user: ApiIdentityProfile,
  documentNumber: string,
  modules: string[],
): IdentityProfile {
  if (
    (typeof user.user_id !== 'string' && typeof user.user_id !== 'number')
    || typeof user.nombre !== 'string'
    || typeof user.correo !== 'string'
    || typeof user.is_principal !== 'boolean'
    || !Array.isArray(modules)
    || !modules.every((module) => typeof module === 'string')
  ) {
    throw new IdentityApiError('La respuesta del perfil no tiene un formato válido.', 500)
  }
  return {
    id: String(user.user_id),
    documentNumber,
    name: user.nombre,
    role: user.rol === 'manager'
      ? 'ENCARGADO'
      : user.is_principal
        ? 'DUEÑO_PRINCIPAL'
        : 'DUEÑO_SECUNDARIO',
    enabledModules: [...new Set(modules.flatMap((code) => (
      moduleKeysByCode[code] ?? [code]
    )))],
  }
}

export const identityApi = {
  async login(payload: LoginRequest): Promise<LoginResponse> {
    const { data } = await http.post<ApiLoginResponse>('/auth/login', {
      numero_documento: payload.numeroDocumento,
      contrasena: payload.contrasena,
    })

    return {
      token: data.access_token,
      expiresAt: data.expires_at,
      usuario: mapApiProfile(data.usuario, payload.numeroDocumento, data.modulos),
    }
  },

  async currentUser(documentNumber: string): Promise<{
    usuario: IdentityProfile
    expiresAt?: string
  }> {
    const { data } = await http.get<ApiCurrentUserResponse>('/auth/me')
    if (!data?.usuario) {
      throw new IdentityApiError('La respuesta del perfil no tiene un formato válido.', 500)
    }
    return {
      usuario: mapApiProfile(data.usuario, documentNumber, data.modulos),
      expiresAt: data.expires_at,
    }
  },

  async refreshSession(): Promise<{ token: string; expiresAt?: string }> {
    const { data } = await http.post<ApiRefreshResponse>('/auth/refresh')
    if (!data?.access_token) {
      throw new IdentityApiError('El servidor no devolvió un token renovado.', 500)
    }
    return {
      token: data.access_token,
      expiresAt: data.expires_at,
    }
  },

  async logout(): Promise<void> {
    await http.post('/auth/logout', undefined, { timeout: 5000 })
  },
}
