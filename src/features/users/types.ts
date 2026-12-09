import type { AuthRole } from '../../shared/types/auth'

export type ManagedUserStatus = 'active' | 'inactive'

export interface ManagedUser {
  id: string
  firstName: string
  lastName: string
  documentNumber: string
  email: string
  role: AuthRole
  enabledModules: string[]
  assignedStore: string | null
  status: ManagedUserStatus
}

export interface UserFormValues {
  firstName: string
  lastName: string
  documentNumber: string
  email: string
  role: Exclude<AuthRole, 'DUEÑO_PRINCIPAL'>
  enabledModules: string[]
  assignedStore: string
  acceptedAge: boolean
}

export type UserFormErrors = Partial<Record<keyof UserFormValues, string>> & {
  form?: string
}

export interface AuditEntry {
  id: string
  timestamp: string
  userName: string
  userRole: AuthRole
  store: string
  action: string
  detail: string
}

export interface PermissionModule {
  code: string
  label: string
  moduleKeys: readonly string[]
}

export const permissionModules: readonly PermissionModule[] = [
  { code: 'RF-1', label: 'Acceso, usuarios y roles', moduleKeys: ['identity'] },
  { code: 'RF-2', label: 'Locales y vendedores', moduleKeys: ['stores'] },
  { code: 'RF-3', label: 'Productos y precios', moduleKeys: ['catalog'] },
  { code: 'RF-4', label: 'Entradas de mercancía e inventario', moduleKeys: ['inventory'] },
  { code: 'RF-5', label: 'Ventas y caja', moduleKeys: ['sales', 'cash'] },
  { code: 'RF-6', label: 'Cambios y garantías', moduleKeys: ['after-sales'] },
  { code: 'RF-7', label: 'Dañados e inventario físico', moduleKeys: ['stock-control'] },
  { code: 'RF-8', label: 'Reportes', moduleKeys: ['reports'] },
  { code: 'RF-9', label: 'Notificaciones y bitácora', moduleKeys: ['audit'] },
]

export const demoStores = ['Local Centro', 'Local Unicentro']

export const managerModules = [
  'catalog',
  'sales',
  'cash',
  'after-sales',
  'stock-control',
]
