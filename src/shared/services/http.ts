import axios from 'axios'

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  headers: { 'Content-Type': 'application/json' },
})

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
      if (error.response?.status === 401) {
        window.dispatchEvent(new CustomEvent('mycell:session-expired'))
      } else if (error.response?.status === 403) {
        window.dispatchEvent(new CustomEvent('mycell:access-denied', {
          detail: { url: error.config?.url },
        }))
      }
    }
    return Promise.reject(error)
  },
)
