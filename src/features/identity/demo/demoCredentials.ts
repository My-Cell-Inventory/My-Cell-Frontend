import type { IdentityProfile } from '../types'
import { getDemoAccountModules } from '../../../shared/auth/demoAccessOverrides'

export interface DemoAccount extends IdentityProfile {
  displayRole: string
  email: string
}

export const demoPassword = 'demo1234'
const demoPasswordOverrides = new Map<string, string>()

export function getDemoPasswordForAccount(accountId: string) {
  return demoPasswordOverrides.get(accountId) ?? demoPassword
}

export function updateDemoPasswordForAccount(accountId: string, password: string) {
  demoPasswordOverrides.set(accountId, password)
}

export const demoAccounts: DemoAccount[] = [
  {
    id: 'demo-owner',
    documentNumber: '52123456',
    email: 'marcela.ospina@mycell.co',
    name: 'Marcela Ospina',
    displayRole: 'Dueño Principal',
    role: 'DUEÑO_PRINCIPAL',
    enabledModules: [
      'identity',
      'stores',
      'catalog',
      'inventory',
      'sales',
      'cash',
      'after-sales',
      'stock-control',
      'reports',
      'audit',
    ],
  },
  {
    id: 'demo-owner-secondary',
    documentNumber: '1020304050',
    email: 'julian.ospina@mycell.co',
    name: 'Julián Ospina',
    displayRole: 'Dueño secundario',
    role: 'DUEÑO_SECUNDARIO',
    enabledModules: ['catalog', 'inventory'],
  },
  {
    id: 'demo-manager',
    documentNumber: '1032456789',
    email: 'laura.gomez@mycell.co',
    name: 'Laura Gómez',
    displayRole: 'Encargado',
    role: 'ENCARGADO',
    enabledModules: ['catalog', 'sales', 'cash', 'after-sales', 'stock-control'],
    assignedStore: 'Local Centro',
    assignedStoreId: 'demo-local-centro',
  },
]

export function findDemoAccountByDocument(documentNumber: string) {
  const account = demoAccounts.find((candidate) => candidate.documentNumber === documentNumber)
  if (!account) return undefined

  const enabledModules = getDemoAccountModules(account.id)
  return enabledModules ? { ...account, enabledModules } : account
}

export function findDemoAccountByEmail(email: string) {
  const normalizedEmail = email.trim().toLowerCase()
  const account = demoAccounts.find((candidate) => (
    candidate.email.toLowerCase() === normalizedEmail
  ))
  if (!account) return undefined

  const enabledModules = getDemoAccountModules(account.id)
  return enabledModules ? { ...account, enabledModules } : account
}
