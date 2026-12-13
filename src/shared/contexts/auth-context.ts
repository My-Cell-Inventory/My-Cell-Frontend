import { createContext } from 'react'
import type { AuthUser } from '../types/auth'

export interface AuthContextValue {
  user: AuthUser | null
  apiAccessDenied: boolean
  logoutNotice: { message: string; variant: 'success' | 'error' } | null
  login: (user: AuthUser, token: string, expiresAt?: string) => void
  logout: (notice?: AuthContextValue['logoutNotice']) => void
  refreshUser: () => Promise<void>
  refreshSession: () => Promise<void>
  clearApiAccessDenied: () => void
  clearLogoutNotice: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
