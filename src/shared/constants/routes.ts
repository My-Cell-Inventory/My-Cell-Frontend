import type { IdentityRole } from '../../features/identity/types'

export const routes = {
  auth: {
    login: '/auth/login',
  },
  owner: {
    root: '/owner',
    userModules: '/owner/identity/:userId/modules',
    modules: {
      identity: '/owner/identity',
      stores: '/owner/stores',
      catalog: '/owner/catalog',
      inventory: '/owner/inventory',
      sales: '/owner/sales',
      cash: '/owner/cash',
      afterSales: '/owner/after-sales',
      stockControl: '/owner/stock-control',
      reports: '/owner/reports',
      profitLossReport: '/owner/reports/profit-loss',
      damagedBySellerReport: '/owner/reports/damaged-by-seller',
      audit: '/owner/audit',
    },
  },
  manager: {
    root: '/manager',
    modules: {
      catalog: '/manager/catalog',
      sales: '/manager/sales',
      cash: '/manager/cash',
      afterSales: '/manager/after-sales',
      stockControl: '/manager/stock-control',
    },
  },
  accessDenied: '/access-denied',
}

export function dashboardPathForRole(role: IdentityRole) {
  return role === 'ENCARGADO' ? routes.manager.root : routes.owner.root
}
