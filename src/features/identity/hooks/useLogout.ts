import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { identityApi } from '../api/identityApi'
import { useAuth } from '../../../shared/hooks/useAuth'
import { routes } from '../../../shared/constants/routes'

export type LogoutReason = 'manual' | 'expired'

export function useLogout() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const endSession = useCallback(async (reason: LogoutReason = 'manual') => {
    setIsLoggingOut(true)
    let notice = reason === 'expired'
      ? 'Tu sesión expiró por inactividad.'
      : 'Sesión cerrada correctamente'
    const noticeType: 'success' | 'error' = reason === 'expired' ? 'error' : 'success'

    if (reason === 'manual') {
      try {
        await identityApi.logout()
      } catch {
        notice = 'Sesión cerrada localmente'
      }
    }

    logout({ message: notice, variant: noticeType })
    navigate(routes.auth.login, { replace: true })
    setIsLoggingOut(false)
  }, [logout, navigate])

  return { endSession, isLoggingOut }
}
