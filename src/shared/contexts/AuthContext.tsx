import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { SESSION_ACTIVITY_STORAGE_KEY } from '../auth/constants'
import type { AuthUser } from '../types/auth'
import { AuthContext, type AuthContextValue } from './auth-context'

function readStoredUser(): AuthUser | null {
  const storedUser = localStorage.getItem('mycell_user')
  if (!storedUser) return null

  try {
    return JSON.parse(storedUser) as AuthUser
  } catch {
    localStorage.removeItem('mycell_user')
    localStorage.removeItem('mycell_access_token')
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(readStoredUser)
  const [logoutNotice, setLogoutNotice] = useState<AuthContextValue['logoutNotice']>(null)

  const login = useCallback((profile: AuthUser, token: string, expiresAt?: string) => {
    const nextUser = { ...profile, expiresAt }
    localStorage.setItem('mycell_user', JSON.stringify(nextUser))
    localStorage.setItem('mycell_access_token', token)
    localStorage.setItem(SESSION_ACTIVITY_STORAGE_KEY, String(Date.now()))
    setUser(nextUser)
    setLogoutNotice(null)
  }, [])

  const logout = useCallback((notice: AuthContextValue['logoutNotice'] = null) => {
    localStorage.removeItem('mycell_user')
    localStorage.removeItem('mycell_access_token')
    localStorage.removeItem(SESSION_ACTIVITY_STORAGE_KEY)
    setUser(null)
    setLogoutNotice(notice)
  }, [])

  const clearLogoutNotice = useCallback(() => setLogoutNotice(null), [])

  useEffect(() => {
    const handleSessionExpired = () => {
      logout({ message: 'Tu sesión ya no está activa.', variant: 'error' })
    }

    window.addEventListener('mycell:session-expired', handleSessionExpired)
    return () => window.removeEventListener('mycell:session-expired', handleSessionExpired)
  }, [logout])

  return (
    <AuthContext.Provider value={{ user, logoutNotice, login, logout, clearLogoutNotice }}>
      {children}
    </AuthContext.Provider>
  )
}
