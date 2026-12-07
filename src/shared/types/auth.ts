export type UserRole =
  | 'DUEÑO_PRINCIPAL'
  | 'DUEÑO_SECUNDARIO'
  | 'ENCARGADO'

export interface AuthUser {
  id: string
  name: string
  documentNumber: string
  role: UserRole
  storeId?: string
  expiresAt?: string
  enabledModules: string[]
  permissions: string[]
}
