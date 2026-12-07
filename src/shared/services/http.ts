import axios from 'axios'

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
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
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('mycell_access_token')
      localStorage.removeItem('mycell_user')
      sessionStorage.setItem('mycell_session_expired', 'true')
      window.dispatchEvent(new CustomEvent('mycell:session-expired'))
    }
    return Promise.reject(error)
  },
)
