import { useCallback, useEffect, useRef, useState } from 'react'
import {
  SESSION_ACTIVITY_STORAGE_KEY,
  SESSION_EXPIRY_WARNING_MS,
  SESSION_IDLE_TIMEOUT_MS,
} from '../constants'

const ACTIVITY_WRITE_INTERVAL_MS = 5000

interface SessionTimeoutOptions {
  enabled: boolean
  expiresAt?: string
  onExpire: () => void
}

interface SessionTimeoutState {
  secondsRemaining: number
  isWarning: boolean
}

function readLastActivity() {
  const stored = Number(localStorage.getItem(SESSION_ACTIVITY_STORAGE_KEY))
  const now = Date.now()
  return Number.isFinite(stored) && stored > 0 && stored <= now ? stored : now
}

function getTokenExpiry(expiresAt?: string) {
  if (!expiresAt) return Number.POSITIVE_INFINITY
  const parsed = Date.parse(expiresAt)
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY
}

function getTimeoutState(lastActivity: number, tokenExpiry: number): SessionTimeoutState {
  const idleExpiry = lastActivity + SESSION_IDLE_TIMEOUT_MS
  const remainingMs = Math.max(0, Math.min(idleExpiry, tokenExpiry) - Date.now())

  return {
    secondsRemaining: Math.ceil(remainingMs / 1000),
    isWarning: remainingMs > 0 && remainingMs <= SESSION_EXPIRY_WARNING_MS,
  }
}

export function useSessionTimeout({ enabled, expiresAt, onExpire }: SessionTimeoutOptions) {
  const [timeoutState, setTimeoutState] = useState(() =>
    getTimeoutState(readLastActivity(), getTokenExpiry(expiresAt)),
  )
  const [isExtending, setIsExtending] = useState(false)
  const [extendError, setExtendError] = useState('')
  const lastActivityRef = useRef(readLastActivity())
  const onExpireRef = useRef(onExpire)
  const hasExpiredRef = useRef(false)
  const isWarningRef = useRef(timeoutState.isWarning)

  useEffect(() => {
    onExpireRef.current = onExpire
  }, [onExpire])

  useEffect(() => {
    isWarningRef.current = timeoutState.isWarning
  }, [timeoutState.isWarning])

  useEffect(() => {
    if (!enabled) return

    lastActivityRef.current = readLastActivity()
    hasExpiredRef.current = false
    let lastPersistedActivity = lastActivityRef.current
    const tokenExpiry = getTokenExpiry(expiresAt)

    const updateCountdown = () => {
      const nextState = getTimeoutState(lastActivityRef.current, tokenExpiry)
      isWarningRef.current = nextState.isWarning
      setTimeoutState(nextState)

      if (nextState.secondsRemaining === 0 && !hasExpiredRef.current) {
        hasExpiredRef.current = true
        onExpireRef.current()
      }
    }

    const recordActivity = () => {
      if (isWarningRef.current) return
      const now = Date.now()
      if (now >= tokenExpiry) {
        updateCountdown()
        return
      }

      if (now - lastPersistedActivity >= ACTIVITY_WRITE_INTERVAL_MS) {
        lastActivityRef.current = now
        lastPersistedActivity = now
        localStorage.setItem(SESSION_ACTIVITY_STORAGE_KEY, String(now))
      }
      updateCountdown()
    }

    const syncActivity = (event: StorageEvent) => {
      if (event.key !== SESSION_ACTIVITY_STORAGE_KEY || !event.newValue) return
      const activity = Number(event.newValue)
      if (Number.isFinite(activity) && activity > lastActivityRef.current) {
        lastActivityRef.current = activity
        updateCountdown()
      }
    }

    const interval = window.setInterval(updateCountdown, 1000)
    window.addEventListener('pointerdown', recordActivity, { passive: true })
    window.addEventListener('keydown', recordActivity)
    window.addEventListener('touchstart', recordActivity, { passive: true })
    window.addEventListener('scroll', recordActivity, { passive: true })
    window.addEventListener('storage', syncActivity)

    return () => {
      window.clearInterval(interval)
      window.removeEventListener('pointerdown', recordActivity)
      window.removeEventListener('keydown', recordActivity)
      window.removeEventListener('touchstart', recordActivity)
      window.removeEventListener('scroll', recordActivity)
      window.removeEventListener('storage', syncActivity)
    }
  }, [enabled, expiresAt])

  const extendSession = useCallback(async (renewSession: () => Promise<void>) => {
    if (isExtending) return
    setIsExtending(true)
    setExtendError('')
    try {
      await renewSession()
    } catch (error) {
      setExtendError(error instanceof Error ? error.message : 'No fue posible renovar la sesión. Inténtalo de nuevo.')
      setIsExtending(false)
      return
    }

    const now = Date.now()
    lastActivityRef.current = now
    localStorage.setItem(SESSION_ACTIVITY_STORAGE_KEY, String(now))
    const nextState = getTimeoutState(now, getTokenExpiry(expiresAt))
    isWarningRef.current = nextState.isWarning
    setTimeoutState(nextState)
    setIsExtending(false)
  }, [expiresAt, isExtending])

  return { ...timeoutState, extendSession, isExtending, extendError }
}
