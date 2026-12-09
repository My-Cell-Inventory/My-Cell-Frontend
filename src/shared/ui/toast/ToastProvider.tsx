import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ToastError, ToastSuccess } from './Toast'
import { ToastContext, type ToastVariant } from './toast-context'

interface ToastNotice {
  id: number
  message: string
  variant: ToastVariant
}

interface ToastEventDetail {
  message?: unknown
  variant?: unknown
}

const maxVisibleToasts = 3

function ToastNotification({
  notice,
  onDismiss,
}: {
  notice: ToastNotice
  onDismiss: (id: number) => void
}) {
  useEffect(() => {
    const timeout = window.setTimeout(() => onDismiss(notice.id), 5000)
    return () => window.clearTimeout(timeout)
  }, [notice.id, onDismiss])

  const dismiss = () => onDismiss(notice.id)
  return notice.variant === 'success'
    ? <ToastSuccess message={notice.message} onDismiss={dismiss} />
    : <ToastError message={notice.message} onDismiss={dismiss} />
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [notices, setNotices] = useState<ToastNotice[]>([])
  const nextId = useRef(0)

  const showToast = useCallback((message: string, variant: ToastVariant = 'error') => {
    const id = ++nextId.current
    setNotices((current) => [...current, { id, message, variant }].slice(-maxVisibleToasts))
  }, [])

  const dismissToast = useCallback((id: number) => {
    setNotices((current) => current.filter((notice) => notice.id !== id))
  }, [])

  useEffect(() => {
    const handleToast = (event: Event) => {
      const { message, variant } = (event as CustomEvent<ToastEventDetail>).detail ?? {}
      if (typeof message !== 'string' || !message.trim()) return

      showToast(message, variant === 'success' ? 'success' : 'error')
    }

    window.addEventListener('mycell:toast', handleToast)
    return () => window.removeEventListener('mycell:toast', handleToast)
  }, [showToast])

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="toast-viewport" role="region" aria-label="Notificaciones">
        {notices.map((notice) => (
          <ToastNotification
            key={notice.id}
            notice={notice}
            onDismiss={dismissToast}
          />
        ))}
      </div>
    </ToastContext.Provider>
  )
}
