import { createContext } from 'react'
import type { AuthUser } from '../types/auth'

export interface AuthContextValue {
  user: AuthUser | null
  logoutNotice: { message: string; variant: 'success' | 'error' } | null
  login: (user: AuthUser, token: string, expiresAt?: string) => void
  logout: (notice?: AuthContextValue['logoutNotice']) => void
  clearLogoutNotice: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
