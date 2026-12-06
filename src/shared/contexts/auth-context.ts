import { createContext } from 'react'
import type { AuthUser, UserRole } from '../types/auth'

export interface AuthContextValue {
  user: AuthUser | null
  login: (role: UserRole) => void
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
