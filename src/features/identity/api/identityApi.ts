import { http } from '../../../shared/services/http'
import {
  findDemoAccountByDocument,
  getDemoPasswordForAccount,
} from '../demo/demoCredentials'
import { isDemoAuthEnabled } from '../demo/isDemoAuthEnabled'
import type { IdentityProfile, LoginRequest, LoginResponse } from '../types'

interface ApiLoginResponse {
  token: string
  expira_en?: string
  expires_at?: string
  usuario: {
    id_usuario: number | string
    nombres: string
    apellidos: string
    rol: 'dueno' | 'dueno_principal' | 'dueno_secundario' | 'encargado'
    tipo_dueno?: 'principal' | 'secundario'
    modulos: string[]
  }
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

  const account = findDemoAccountByDocument(payload.numeroDocumento.trim())
  if (!account || payload.contrasena !== getDemoPasswordForAccount(account.id)) {
    throw new IdentityApiError('Credenciales inválidas.', 401)
  }

  return createDemoResponse(account, `demo-token-${account.id}`)
}

function mapApiProfile(
  user: ApiLoginResponse['usuario'],
  documentNumber: string,
): IdentityProfile {
  return {
    id: String(user.id_usuario),
    documentNumber,
    name: [user.nombres, user.apellidos].filter(Boolean).join(' '),
    role: user.rol === 'encargado'
      ? 'ENCARGADO'
      : user.rol === 'dueno_secundario' || user.tipo_dueno === 'secundario'
        ? 'DUEÑO_SECUNDARIO'
        : 'DUEÑO_PRINCIPAL',
    enabledModules: user.modulos,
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

    return {
      token: data.token,
      expiresAt: data.expira_en ?? data.expires_at,
      usuario: mapApiProfile(data.usuario, payload.numeroDocumento),
    }
  },

  async logout(): Promise<void> {
    if (isDemoAuthEnabled) return
    await http.post('/auth/logout', undefined, { timeout: 5000 })
  },
}
