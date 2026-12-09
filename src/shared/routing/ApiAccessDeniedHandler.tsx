import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { routes } from '../constants/routes'

interface AccessDeniedDetail {
  url?: string
}

export function ApiAccessDeniedHandler() {
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const handleAccessDenied = (event: Event) => {
      const { url } = (event as CustomEvent<AccessDeniedDetail>).detail ?? {}
      console.warn('[MY CELL] La API denegó el acceso', {
        path: location.pathname,
        endpoint: url,
      })
      navigate(routes.accessDenied, { replace: true })
    }

    window.addEventListener('mycell:access-denied', handleAccessDenied)
    return () => window.removeEventListener('mycell:access-denied', handleAccessDenied)
  }, [location.pathname, navigate])

  return null
}
