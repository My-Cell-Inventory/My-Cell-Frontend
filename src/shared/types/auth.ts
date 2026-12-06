export type UserRole = 'OWNER_PRINCIPAL' | 'OWNER_SECONDARY' | 'STORE_MANAGER'

export interface AuthUser {
  id: string
  name: string
  role: UserRole
  storeId?: string
  enabledModules: string[]
  permissions: string[]
}
