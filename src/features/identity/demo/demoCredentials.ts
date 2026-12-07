import type { AuthProfile } from '../types'

export interface DemoAccount extends AuthProfile {
  email: string
}

export const demoAccounts: DemoAccount[] = [
  {
    id: 'demo-owner',
    documentNumber: '52123456',
    email: 'marcela@mycell.co',
    name: 'Marcela Ospina',
    role: 'DUEÑO_PRINCIPAL',
    enabledModules: ['identity', 'stores', 'catalog', 'inventory', 'sales', 'after-sales', 'stock-control', 'reports', 'audit'],
    permissions: [],
  },
  {
    id: 'demo-owner-secondary',
    documentNumber: '1020304050',
    email: 'julian@mycell.co',
    name: 'Julián Ospina',
    role: 'DUEÑO_SECUNDARIO',
    enabledModules: ['catalog', 'inventory'],
    permissions: [],
  },
  {
    id: 'demo-manager',
    documentNumber: '1032456789',
    email: 'laura.gomez@mycell.co',
    name: 'Laura Gómez',
    role: 'ENCARGADO',
    storeId: 'store-1',
    enabledModules: ['sales', 'after-sales', 'stock-control', 'reports'],
    permissions: [],
  },
]

const demoPasswords = new Map(demoAccounts.map((account) => [account.email, 'demo1234']))

export function findDemoAccountByDocument(documentNumber: string) {
  return demoAccounts.find((account) => account.documentNumber === documentNumber)
}

export function findDemoAccountByEmail(email: string) {
  return demoAccounts.find((account) => account.email === email.trim().toLowerCase())
}

export function verifyDemoPassword(email: string, password: string) {
  return demoPasswords.get(email) === password
}

export function updateDemoPassword(email: string, password: string) {
  const account = findDemoAccountByEmail(email)
  if (!account) return false
  demoPasswords.set(account.email, password)
  return true
}
