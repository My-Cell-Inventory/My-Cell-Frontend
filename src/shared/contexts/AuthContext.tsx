import { useEffect, useState, type ReactNode } from 'react'
import type { AuthUser } from '../types/auth'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const saved = localStorage.getItem('mycell_user')
    return saved ? JSON.parse(saved) as AuthUser : null
  })

  useEffect(() => {
    const expireSession = () => setUser(null)
    window.addEventListener('mycell:session-expired', expireSession)
    return () => window.removeEventListener('mycell:session-expired', expireSession)
  }, [])

  useEffect(() => {
    if (!user?.expiresAt) return
    const delay = new Date(user.expiresAt).getTime() - Date.now()
    if (delay <= 0) {
      window.dispatchEvent(new CustomEvent('mycell:session-expired'))
      return
    }
    const timeout = window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('mycell:session-expired'))
    }, delay)
    return () => window.clearTimeout(timeout)
  }, [user])

  const login = (nextUser: AuthUser, accessToken?: string, expiresAt?: string) => {
    const authenticatedUser = { ...nextUser, expiresAt }
    localStorage.setItem('mycell_user', JSON.stringify(authenticatedUser))
    if (accessToken) localStorage.setItem('mycell_access_token', accessToken)
    setUser(authenticatedUser)
  }

  const logout = () => {
    localStorage.removeItem('mycell_user')
    localStorage.removeItem('mycell_access_token')
    setUser(null)
  }

  const value = { user, login, logout }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
