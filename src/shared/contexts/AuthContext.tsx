import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { SESSION_ACTIVITY_STORAGE_KEY } from '../auth/constants'
import { IdentityApiError, identityApi } from '../../features/identity/api/identityApi'
import { isDemoAuthEnabled } from '../../features/identity/demo/isDemoAuthEnabled'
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
  const [apiAccessDenied, setApiAccessDenied] = useState(false)
  const [logoutNotice, setLogoutNotice] = useState<AuthContextValue['logoutNotice']>(null)
  const profileRefreshRef = useRef<Promise<void> | null>(null)
  const userRef = useRef(user)

  useEffect(() => {
    userRef.current = user
  }, [user])

  const login = useCallback((profile: AuthUser, token: string, expiresAt?: string) => {
    const nextUser = { ...profile, expiresAt }
    localStorage.setItem('mycell_user', JSON.stringify(nextUser))
    localStorage.setItem('mycell_access_token', token)
    localStorage.setItem(SESSION_ACTIVITY_STORAGE_KEY, String(Date.now()))
    userRef.current = nextUser
    setUser(nextUser)
    setApiAccessDenied(false)
    setLogoutNotice(null)
  }, [])

  const logout = useCallback((notice: AuthContextValue['logoutNotice'] = null) => {
    localStorage.removeItem('mycell_user')
    localStorage.removeItem('mycell_access_token')
    localStorage.removeItem(SESSION_ACTIVITY_STORAGE_KEY)
    userRef.current = null
    setUser(null)
    setApiAccessDenied(false)
    setLogoutNotice(notice)
  }, [])

  const refreshUser = useCallback(() => {
    const currentUser = userRef.current
    if (!currentUser || isDemoAuthEnabled) return Promise.resolve()
    if (profileRefreshRef.current) return profileRefreshRef.current

    const tokenAtStart = localStorage.getItem('mycell_access_token')
    const request = identityApi.currentUser(currentUser.documentNumber)
      .then(({ usuario, expiresAt }) => {
        if (
          userRef.current?.id !== currentUser.id
          || localStorage.getItem('mycell_access_token') !== tokenAtStart
        ) return
        const nextUser: AuthUser = {
          ...usuario,
          expiresAt: expiresAt ?? currentUser.expiresAt,
        }
        localStorage.setItem('mycell_user', JSON.stringify(nextUser))
        userRef.current = nextUser
        setUser(nextUser)
        setApiAccessDenied(false)
      })
      .catch((error: unknown) => {
        if (error instanceof IdentityApiError) {
          window.dispatchEvent(new CustomEvent('mycell:toast', {
            detail: { message: error.message, variant: 'error' },
          }))
        }
        throw error
      })
      .finally(() => {
        profileRefreshRef.current = null
      })
    profileRefreshRef.current = request
    return request
  }, [])

  const refreshSession = useCallback(async () => {
    const currentUser = userRef.current
    if (!currentUser) throw new Error('No hay una sesión activa para renovar.')
    const tokenAtStart = localStorage.getItem('mycell_access_token')
    const now = Date.now()
    if (isDemoAuthEnabled) {
      localStorage.setItem(SESSION_ACTIVITY_STORAGE_KEY, String(now))
      return
    }

    const { token, expiresAt } = await identityApi.refreshSession()
    if (
      userRef.current?.id !== currentUser.id
      || localStorage.getItem('mycell_access_token') !== tokenAtStart
    ) throw new Error('La sesión cambió durante la renovación.')
    const nextUser = { ...currentUser, expiresAt }
    localStorage.setItem('mycell_access_token', token)
    localStorage.setItem('mycell_user', JSON.stringify(nextUser))
    localStorage.setItem(SESSION_ACTIVITY_STORAGE_KEY, String(now))
    userRef.current = nextUser
    setUser(nextUser)
  }, [])

  const clearApiAccessDenied = useCallback(() => setApiAccessDenied(false), [])
  const clearLogoutNotice = useCallback(() => setLogoutNotice(null), [])

  useEffect(() => {
    const handleSessionExpired = () => {
      logout({ message: 'Tu sesión expiró.', variant: 'error' })
    }

    window.addEventListener('mycell:session-expired', handleSessionExpired)
    const handleApiAccessDenied = () => setApiAccessDenied(true)
    window.addEventListener('mycell:api-access-denied', handleApiAccessDenied)
    return () => {
      window.removeEventListener('mycell:session-expired', handleSessionExpired)
      window.removeEventListener('mycell:api-access-denied', handleApiAccessDenied)
    }
  }, [logout])

  useEffect(() => {
    if (!user?.id || isDemoAuthEnabled) return
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshUser().catch(() => undefined)
      }
    }

    refreshWhenVisible()
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => document.removeEventListener('visibilitychange', refreshWhenVisible)
  }, [refreshUser, user?.id])

  return (
    <AuthContext.Provider value={{
      user,
      apiAccessDenied,
      logoutNotice,
      login,
      logout,
      refreshUser,
      refreshSession,
      clearApiAccessDenied,
      clearLogoutNotice,
    }}>
      {children}
    </AuthContext.Provider>
  )
}
