import type { AuthRole } from '../../shared/types/auth'

export type IdentityRole = AuthRole

export interface LoginRequest {
  numeroDocumento: string
  contrasena: string
}

export interface IdentityProfile {
  id: string
  documentNumber: string
  name: string
  role: IdentityRole
  enabledModules: string[]
}

export interface LoginResponse {
  token: string
  expiresAt?: string
  usuario: IdentityProfile
}
