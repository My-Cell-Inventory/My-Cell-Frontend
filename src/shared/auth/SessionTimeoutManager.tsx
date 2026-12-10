import { useCallback } from 'react'
import { useLogout } from '../../features/identity/hooks/useLogout'
import { useAuth } from '../hooks/useAuth'
import { ModalSessionExpiry } from '../components/ModalSessionExpiry'
import { useSessionTimeout } from './hooks/useSessionTimeout'

export function SessionTimeoutManager() {
  const { user } = useAuth()
  const { endSession, isLoggingOut } = useLogout()
  const handleExpire = useCallback(() => {
    void endSession('expired')
  }, [endSession])
  const { isWarning, secondsRemaining, extendSession } = useSessionTimeout({
    enabled: Boolean(user),
    expiresAt: user?.expiresAt,
    onExpire: handleExpire,
  })

  if (!user || !isWarning) return null

  return (
    <ModalSessionExpiry
      secondsRemaining={secondsRemaining}
      onExtend={extendSession}
      onLogout={() => void endSession('manual')}
      isLoggingOut={isLoggingOut}
    />
  )
}
