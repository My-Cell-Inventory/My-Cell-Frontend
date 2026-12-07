export const routes = {
  auth: {
    login: '/auth/login',
    passwordRecovery: '/auth/password-recovery',
  },
  owner: {
    root: '/owner',
    identity: '/owner/identity',
    stores: '/owner/stores',
    catalog: '/owner/catalog',
    inventory: '/owner/inventory',
    sales: '/owner/sales',
    afterSales: '/owner/after-sales',
    stockControl: '/owner/stock-control',
    reports: '/owner/reports',
    audit: '/owner/audit',
  },
  manager: {
    root: '/manager',
    catalog: '/manager/catalog',
    sales: '/manager/sales',
    cash: '/manager/cash',
    afterSales: '/manager/after-sales',
    stockControl: '/manager/stock-control',
    reports: '/manager/reports',
  },
  notifications: '/notifications',
} as const
