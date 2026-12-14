import type { AuthRole, AuthUser } from '../types/auth'
import { routes } from '../constants/routes'

const ownerRoles: readonly AuthRole[] = ['DUEÑO_PRINCIPAL', 'DUEÑO_SECUNDARIO']
const managerRoles: readonly AuthRole[] = ['ENCARGADO']

export interface NavigationModule {
  key: string
  label: string
  managerLabel?: string
  icon: string
  roles: readonly AuthRole[]
  ownerPath?: string
  managerPath?: string
}

export const navigationModules: readonly NavigationModule[] = [
  {
    key: 'identity',
    label: 'Usuarios y permisos',
    icon: '♙',
    roles: ownerRoles,
    ownerPath: routes.owner.modules.identity,
  },
  {
    key: 'stores',
    label: 'Locales y vendedores',
    icon: '▣',
    roles: ownerRoles,
    ownerPath: routes.owner.modules.stores,
  },
  {
    key: 'catalog',
    label: 'Productos y precios',
    managerLabel: 'Catálogo',
    icon: '◆',
    roles: [...ownerRoles, ...managerRoles],
    ownerPath: routes.owner.modules.catalog,
    managerPath: routes.manager.modules.catalog,
  },
  {
    key: 'inventory',
    label: 'Cargas e inventario',
    icon: '▦',
    roles: ownerRoles,
    ownerPath: routes.owner.modules.inventory,
  },
  {
    key: 'sales',
    label: 'Ventas',
    icon: '▤',
    roles: [...ownerRoles, ...managerRoles],
    ownerPath: routes.owner.modules.sales,
    managerPath: routes.manager.modules.sales,
  },
  {
    key: 'cash',
    label: 'Caja',
    icon: '▱',
    roles: [...ownerRoles, ...managerRoles],
    ownerPath: routes.owner.modules.cash,
    managerPath: routes.manager.modules.cash,
  },
  {
    key: 'after-sales',
    label: 'Cambios y garantías',
    icon: '⇄',
    roles: [...ownerRoles, ...managerRoles],
    ownerPath: routes.owner.modules.afterSales,
    managerPath: routes.manager.modules.afterSales,
  },
  {
    key: 'stock-control',
    label: 'Dañados e inventario físico',
    managerLabel: 'Productos dañados',
    icon: '♡',
    roles: [...ownerRoles, ...managerRoles],
    ownerPath: routes.owner.modules.stockControl,
    managerPath: routes.manager.modules.stockControl,
  },
  {
    key: 'reports',
    label: 'Reportes',
    icon: '▥',
    roles: ownerRoles,
    ownerPath: routes.owner.modules.reports,
  },
  {
    key: 'audit',
    label: 'Notificaciones y bitácora',
    icon: '♟',
    roles: ownerRoles,
    ownerPath: routes.owner.modules.audit,
  },
]

export interface NavigationItem extends NavigationModule {
  path: string
}

function getPathForRole(module: NavigationModule, role: AuthRole) {
  return role === 'ENCARGADO' ? module.managerPath : module.ownerPath
}

export function getNavigationItems(user: AuthUser): NavigationItem[] {
  return navigationModules.flatMap((module) => {
    const path = getPathForRole(module, user.role)
    if (
      !path
      || !module.roles.includes(user.role)
      || (user.role !== 'DUEÑO_PRINCIPAL' && !user.enabledModules.includes(module.key))
    ) {
      return []
    }

    return [{
      ...module,
      label: user.role === 'ENCARGADO' ? module.managerLabel ?? module.label : module.label,
      path,
    }]
  })
}

export function getNavigationModuleByPath(path: string) {
  return navigationModules.find((module) => (
    module.ownerPath === path || module.managerPath === path
  )) ?? navigationModules.find((module) => (
    module.key === 'identity'
    && path.startsWith(`${routes.owner.modules.identity}/`)
  )) ?? navigationModules.find((module) => (
    module.key === 'reports'
    && (
      path === routes.owner.modules.profitLossReport
      || path === routes.owner.modules.damagedBySellerReport
      || path.startsWith(`${routes.owner.modules.profitLossReport}/`)
      || path.startsWith(`${routes.owner.modules.damagedBySellerReport}/`)
    )
  ))
}

export interface QuickAction {
  key: string
  module: string
  label: string
  icon: string
  tone: 'blue' | 'purple' | 'light'
  ownerPath?: string
  managerPath?: string
}

const quickActions: readonly QuickAction[] = [
  {
    key: 'register-stock',
    module: 'inventory',
    label: 'Registrar carga',
    icon: '↥',
    tone: 'blue',
    ownerPath: `${routes.owner.modules.inventory}?tab=register`,
  },
  {
    key: 'new-sale',
    module: 'sales',
    label: 'Nueva venta',
    icon: '＋',
    tone: 'blue',
    ownerPath: routes.owner.modules.sales,
    managerPath: routes.manager.modules.sales,
  },
  {
    key: 'cash-close',
    module: 'cash',
    label: 'Cierre de caja',
    icon: '⚖',
    tone: 'purple',
    ownerPath: routes.owner.modules.cash,
    managerPath: routes.manager.modules.cash,
  },
  {
    key: 'after-sales',
    module: 'after-sales',
    label: 'Cambio o garantía',
    icon: '⇄',
    tone: 'light',
    ownerPath: routes.owner.modules.afterSales,
    managerPath: routes.manager.modules.afterSales,
  },
  {
    key: 'stock-control',
    module: 'stock-control',
    label: 'Registrar dañado',
    icon: '♡',
    tone: 'light',
    ownerPath: routes.owner.modules.stockControl,
    managerPath: routes.manager.modules.stockControl,
  },
  {
    key: 'search-sale',
    module: 'sales',
    label: 'Buscar venta',
    icon: '⌕',
    tone: 'light',
    managerPath: `${routes.manager.modules.sales}?action=search`,
  },
  {
    key: 'view-catalog',
    module: 'catalog',
    label: 'Ver catálogo',
    icon: '◆',
    tone: 'light',
    ownerPath: routes.owner.modules.catalog,
    managerPath: routes.manager.modules.catalog,
  },
]

export function getQuickActions(user: AuthUser): QuickAction[] {
  const visibleModules = new Set(getNavigationItems(user).map((item) => item.key))

  return quickActions.filter((action) => (
    visibleModules.has(action.module)
      && (user.role === 'ENCARGADO' ? Boolean(action.managerPath) : Boolean(action.ownerPath))
  ))
}
