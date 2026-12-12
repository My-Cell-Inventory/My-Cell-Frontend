export type AuthRole = 'DUEÑO_PRINCIPAL' | 'DUEÑO_SECUNDARIO' | 'ENCARGADO'

export interface AuthUser {
  id: string
  documentNumber: string
  name: string
  role: AuthRole
  enabledModules: string[]
  assignedStore?: string | null
  assignedStoreId?: string
  expiresAt?: string
}
