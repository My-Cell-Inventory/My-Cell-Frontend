import axios from 'axios'

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  headers: { 'Content-Type': 'application/json' },
})

function isLoginRequest(url?: string) {
  const path = url?.split('?')[0].replace(/\/+$/, '') ?? ''
  return path === 'auth/login' || path.endsWith('/auth/login')
}

function isRecoveryRequest(url?: string) {
  const path = url?.split('?')[0].replace(/\/+$/, '') ?? ''
  return path === 'auth/recover' || path.endsWith('/auth/recover')
}

function dispatchApiToast(message: string) {
  window.dispatchEvent(new CustomEvent('mycell:toast', {
    detail: { message, variant: 'error' },
  }))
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
      } else if (status === 403) {
        dispatchApiToast('No tienes permiso para esta acción')
      } else if (status && status >= 500) {
        dispatchApiToast('Ocurrió un error, intenta de nuevo')
      } else if (
        status && status >= 400
        && !isLoginRequest(error.config?.url)
        && !(status === 400 && isRecoveryRequest(error.config?.url))
      ) {
        dispatchApiToast('No se pudo completar la solicitud. Revisa los datos e intenta de nuevo.')
      } else if (!error.response && !isLoginRequest(error.config?.url)) {
        dispatchApiToast('No fue posible conectar. Intenta de nuevo.')
      }
    }
    return Promise.reject(error)
  },
)
