import { useState, type ReactNode } from 'react'
import type { AuthUser, UserRole } from '../types/auth'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const saved = localStorage.getItem('mycell_user')
    return saved ? JSON.parse(saved) as AuthUser : null
  })

  const login = (role: UserRole) => {
    const nextUser: AuthUser = {
      id: role === 'STORE_MANAGER' ? 'manager-1' : 'owner-1',
      name: role === 'STORE_MANAGER' ? 'Vendedor principal' : 'Propietario',
      role,
      storeId: role === 'STORE_MANAGER' ? 'store-1' : undefined,
      enabledModules: ['identity', 'stores', 'catalog', 'inventory', 'sales', 'after-sales', 'stock-control', 'reports', 'audit'],
      permissions: ['usuarios.ver', 'locales.ver', 'productos.ver', 'inventario.ver', 'ventas.ver', 'posventa.ver', 'stock.ver', 'reportes.ver', 'auditoria.ver'],
    }
    localStorage.setItem('mycell_user', JSON.stringify(nextUser))
    localStorage.setItem('mycell_access_token', 'demo-token')
    setUser(nextUser)
  }

  const logout = () => {
    localStorage.removeItem('mycell_user')
    localStorage.removeItem('mycell_access_token')
    setUser(null)
  }

  const value = { user, login, logout }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
