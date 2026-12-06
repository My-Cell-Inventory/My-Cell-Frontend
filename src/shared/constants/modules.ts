import { routes } from './routes'

export type ModuleKey =
  | 'identity'
  | 'stores'
  | 'catalog'
  | 'inventory'
  | 'sales'
  | 'after-sales'
  | 'stock-control'
  | 'reports'
  | 'audit'

export interface ModuleDefinition {
  key: ModuleKey
  label: string
  route: string
  requiredPermission: string
  roles: Array<'owner' | 'manager'>
}

export const modules: ModuleDefinition[] = [
  { key: 'identity', label: 'Usuarios', route: routes.owner.identity, requiredPermission: 'usuarios.ver', roles: ['owner'] },
  { key: 'stores', label: 'Locales', route: routes.owner.stores, requiredPermission: 'locales.ver', roles: ['owner'] },
  { key: 'catalog', label: 'Catalogo', route: routes.owner.catalog, requiredPermission: 'productos.ver', roles: ['owner', 'manager'] },
  { key: 'inventory', label: 'Inventario', route: routes.owner.inventory, requiredPermission: 'inventario.ver', roles: ['owner'] },
  { key: 'sales', label: 'Ventas', route: routes.owner.sales, requiredPermission: 'ventas.ver', roles: ['owner', 'manager'] },
  { key: 'after-sales', label: 'Cambios y garantias', route: routes.owner.afterSales, requiredPermission: 'posventa.ver', roles: ['owner', 'manager'] },
  { key: 'stock-control', label: 'Control de stock', route: routes.owner.stockControl, requiredPermission: 'stock.ver', roles: ['owner', 'manager'] },
  { key: 'reports', label: 'Reportes', route: routes.owner.reports, requiredPermission: 'reportes.ver', roles: ['owner', 'manager'] },
  { key: 'audit', label: 'Auditoria', route: routes.owner.audit, requiredPermission: 'auditoria.ver', roles: ['owner'] },
]
