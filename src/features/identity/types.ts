export interface LoginRequest {
  numeroDocumento: string
  password: string
}

export interface AuthProfile {
  id: string
  documentNumber: string
  name: string
  role: 'DUEÑO_PRINCIPAL' | 'DUEÑO_SECUNDARIO' | 'ENCARGADO'
  storeId?: string
  enabledModules: string[]
  permissions: string[]
}

export interface LoginResponse {
  accessToken?: string
  expiresAt?: string
  user: AuthProfile
}
