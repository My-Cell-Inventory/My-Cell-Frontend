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
