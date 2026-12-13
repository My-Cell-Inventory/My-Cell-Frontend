import axios from 'axios'

declare module 'axios' {
  interface AxiosRequestConfig {
    mycellRetryAttempt?: boolean
    mycellSkipGlobalErrorToast?: boolean
  }
}

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  headers: { 'Content-Type': 'application/json' },
})

function isLoginRequest(url?: string) {
  const path = url?.split('?')[0].replace(/\/+$/, '') ?? ''
  return path === 'auth/login' || path.endsWith('/auth/login')
}

function isPasswordRecoveryRequest(url?: string) {
  const path = url?.split('?')[0].replace(/\/+$/, '') ?? ''
  return ['/auth/recover', '/auth/verify-code', '/auth/reset-password']
    .some((endpoint) => path === endpoint.slice(1) || path.endsWith(endpoint))
}

function isProductOrCategoryRequest(url?: string) {
  const path = url?.split('?')[0].replace(/\/+$/, '') ?? ''
  return path === 'productos'
    || path.endsWith('/productos')
    || path.includes('/productos/')
    || path === 'categorias'
    || path.endsWith('/categorias')
    || path.includes('/categorias/')
}

function isProductCostRequest(url?: string) {
  const path = url?.split('?')[0].replace(/\/+$/, '') ?? ''
  return /(?:^|\/)productos\/[^/]+\/costo$/.test(path)
}

function isUserManagementRequest(url?: string) {
  const path = url?.split('?')[0].replace(/\/+$/, '') ?? ''
  return path === 'usuarios'
    || path.endsWith('/usuarios')
    || path.includes('/usuarios/')
}

function dispatchApiToast(message: string, retry?: () => void) {
  window.dispatchEvent(new CustomEvent('mycell:toast', {
    detail: {
      message,
      variant: 'error',
      ...(retry ? { action: { label: 'Reintentar', onClick: retry } } : {}),
    },
  }))
}

function shouldShowAccessDenied(url?: string) {
  const path = url?.split('?')[0].replace(/\/+$/, '') ?? ''
  return !path.includes('/auth/')
    && !/(?:^|\/)usuarios\/[^/]+\/modulos$/.test(path)
}

http.interceptors.request.use((config) => {
  const token = localStorage.getItem('mycell_access_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

http.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status
      if (status === 401 && !isLoginRequest(error.config?.url)) {
        window.dispatchEvent(new CustomEvent('mycell:session-expired'))
      } else if (status === 403 && !isProductCostRequest(error.config?.url)) {
        if (error.config?.method?.toLowerCase() === 'get' && shouldShowAccessDenied(error.config.url)) {
          window.dispatchEvent(new CustomEvent('mycell:api-access-denied'))
        } else {
          dispatchApiToast('No tienes permiso para esta acción')
        }
      } else if (status && status >= 500) {
        const config = error.config
        const retry = !config?.mycellSkipGlobalErrorToast
          && config?.method?.toLowerCase() === 'get'
          && !config.mycellRetryAttempt
          ? () => {
            void http.request({ ...config, mycellRetryAttempt: true })
          }
          : undefined
        if (!config?.mycellSkipGlobalErrorToast) {
          dispatchApiToast('Ocurrió un error, intenta de nuevo', retry)
        }
      } else if (
        status && status >= 400
        && !error.config?.mycellSkipGlobalErrorToast
        && !isLoginRequest(error.config?.url)
        && !isProductCostRequest(error.config?.url)
        && !(
          isUserManagementRequest(error.config?.url)
          && (status === 400 || status === 409)
        )
        && !(
          isProductOrCategoryRequest(error.config?.url)
          && (status === 400 || status === 409)
        )
        && !(
          isPasswordRecoveryRequest(error.config?.url)
          && (status === 400 || status === 410)
        )
      ) {
        dispatchApiToast('No se pudo completar la solicitud. Revisa los datos e intenta de nuevo.')
      } else if (
        !error.response
        && !isLoginRequest(error.config?.url)
      ) {
        const config = error.config
        const retry = !config?.mycellSkipGlobalErrorToast
          && config?.method?.toLowerCase() === 'get'
          && !config.mycellRetryAttempt
          ? () => {
            void http.request({ ...config, mycellRetryAttempt: true })
          }
          : undefined
        if (!config?.mycellSkipGlobalErrorToast) {
          dispatchApiToast('No fue posible conectar. Intenta de nuevo.', retry)
        }
      }
    }
    return Promise.reject(error)
  },
)
