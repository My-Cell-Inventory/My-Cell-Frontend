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
  assignedStoreId?: string
  status: ManagedUserStatus
}

export interface UserFormValues {
  firstName: string
  lastName: string
  documentNumber: string
  email: string
  password?: string
  role: Exclude<AuthRole, 'DUEÑO_PRINCIPAL'>
  enabledModules: string[]
  assignedStore: string
  assignedStoreId?: string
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
  description: string
  moduleKeys: readonly string[]
}

export const permissionModules: readonly PermissionModule[] = [
  {
    code: 'RF-1',
    label: 'Acceso, usuarios y roles',
    description: 'Gestiona usuarios y accesos que el Dueño Principal haya delegado.',
    moduleKeys: ['identity'],
  },
  {
    code: 'RF-2',
    label: 'Locales y vendedores',
    description: 'Consulta y administra los locales y sus vendedores.',
    moduleKeys: ['stores'],
  },
  {
    code: 'RF-3',
    label: 'Productos y precios',
    description: 'Consulta el catálogo y los precios de los productos.',
    moduleKeys: ['catalog'],
  },
  {
    code: 'RF-4',
    label: 'Entradas de mercancía e inventario',
    description: 'Registra cargas y consulta el inventario.',
    moduleKeys: ['inventory'],
  },
  {
    code: 'RF-5',
    label: 'Ventas y caja',
    description: 'Consulta ventas y operaciones de caja.',
    moduleKeys: ['sales', 'cash'],
  },
  {
    code: 'RF-6',
    label: 'Cambios y garantías',
    description: 'Gestiona cambios y garantías.',
    moduleKeys: ['after-sales'],
  },
  {
    code: 'RF-7',
    label: 'Dañados e inventario físico',
    description: 'Registra dañados y revisiones físicas de inventario.',
    moduleKeys: ['stock-control'],
  },
  {
    code: 'RF-8',
    label: 'Reportes',
    description: 'Consulta reportes disponibles.',
    moduleKeys: ['reports'],
  },
  {
    code: 'RF-9',
    label: 'Notificaciones y bitácora',
    description: 'Consulta notificaciones y el historial de actividad.',
    moduleKeys: ['audit'],
  },
]

export const managerModules = [
  'catalog',
  'sales',
  'cash',
  'after-sales',
  'stock-control',
]
