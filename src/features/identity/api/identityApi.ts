import { http } from '../../../shared/services/http'
import type { LoginRequest, LoginResponse } from '../types'

export const identityApi = {
  async login(payload: LoginRequest): Promise<LoginResponse> {
    const { data } = await http.post<{
      accessToken?: string
      access_token?: string
      expiresAt?: string
      expires_at?: string
      user: {
        id: string
        documentNumber?: string
        numero_documento?: string
        name?: string
        nombres?: string
        apellidos?: string
        role: LoginResponse['user']['role']
        roleName?: string
        storeId?: string
        id_local?: string
        enabledModules?: string[]
        modulos_habilitados?: string[]
        permissions?: string[]
        permisos?: string[]
      }
    }>('/auth/login', {
      numero_documento: payload.numeroDocumento,
      password: payload.password,
    })
    const role = data.user.roleName ?? data.user.role
    return {
      accessToken: data.accessToken ?? data.access_token,
      expiresAt: data.expiresAt ?? data.expires_at,
      user: {
        id: data.user.id,
        documentNumber: data.user.documentNumber ?? data.user.numero_documento ?? payload.numeroDocumento,
        name: data.user.name
          ?? [data.user.nombres, data.user.apellidos].filter(Boolean).join(' ')
          ?? 'Usuario',
        role: role as LoginResponse['user']['role'],
        storeId: data.user.storeId ?? data.user.id_local,
        enabledModules: data.user.enabledModules ?? data.user.modulos_habilitados ?? [],
        permissions: data.user.permissions ?? data.user.permisos ?? [],
      },
    }
  },

  async logout(): Promise<void> {
    await http.post('/auth/logout')
  },
}
