import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AxiosError } from 'axios'
import { identityApi } from '../api/identityApi'
import { useAuth } from '../../../shared/hooks/useAuth'
import { routes } from '../../../shared/constants/routes'
import type { AuthProfile } from '../types'

const demoAccounts: Array<{
  document: string
  role: AuthProfile['role']
}> = [
  { document: '52123456', role: 'DUEÑO_PRINCIPAL' },
  { document: '1020304050', role: 'DUEÑO_SECUNDARIO' },
  { document: '1032456789', role: 'ENCARGADO' },
]

const isDemoEnabled = import.meta.env.VITE_DEMO_AUTH !== 'false'

export function useLoginScreen() {
  const [documentNumber, setDocumentNumber] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({ documentNumber: '', password: '' })
  const errorTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { login } = useAuth()
  const navigate = useNavigate()

  useEffect(() => () => {
    if (errorTimeout.current) clearTimeout(errorTimeout.current)
  }, [])

  const clearError = () => {
    if (errorTimeout.current) clearTimeout(errorTimeout.current)
    setError('')
    setFieldErrors({ documentNumber: '', password: '' })
  }

  const showError = (
    message: string,
    fields: Partial<typeof fieldErrors> = {},
  ) => {
    if (errorTimeout.current) clearTimeout(errorTimeout.current)
    setError(message)
    setFieldErrors({ documentNumber: '', password: '', ...fields })
    errorTimeout.current = setTimeout(() => {
      setError('')
      setFieldErrors({ documentNumber: '', password: '' })
      errorTimeout.current = null
    }, 5000)
  }

  const updateDocumentNumber = (value: string) => {
    setDocumentNumber(value)
    clearError()
  }

  const updatePassword = (value: string) => {
    setPassword(value)
    clearError()
  }

  const authenticateProfile = (profile: AuthProfile, accessToken?: string, expiresAt?: string) => {
    login({
      id: profile.id,
      name: profile.name,
      documentNumber: profile.documentNumber,
      role: profile.role,
      storeId: profile.storeId,
      enabledModules: profile.enabledModules,
      permissions: profile.permissions,
    }, accessToken, expiresAt)
    sessionStorage.removeItem('mycell_session_expired')
    navigate(profile.role === 'ENCARGADO' ? routes.manager.root : routes.owner.root)
  }

  const submitDemo = (role: AuthProfile['role'], document: string) => {
    if (!isDemoEnabled) return
    const profile: AuthProfile = {
      id: role === 'ENCARGADO' ? 'demo-encargado' : 'demo-owner',
      documentNumber: document,
      name: role === 'ENCARGADO' ? 'Laura Gómez' : role === 'DUEÑO_SECUNDARIO' ? 'Julián Ospina' : 'Marcela Ospina',
      role,
      storeId: role === 'ENCARGADO' ? 'store-1' : undefined,
      enabledModules: role === 'DUEÑO_SECUNDARIO'
        ? ['catalog', 'inventory']
        : ['identity', 'stores', 'catalog', 'inventory', 'sales', 'after-sales', 'stock-control', 'reports', 'audit'],
      permissions: [],
    }
    authenticateProfile(profile)
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    clearError()

    const trimmedDocument = documentNumber.trim()
    if (!trimmedDocument && !password) {
      showError('Ingresa tu número de documento y tu contraseña.', {
        documentNumber: 'Ingresa tu número de documento.',
        password: 'Ingresa tu contraseña.',
      })
      document.getElementById('document-number')?.focus()
      return
    }
    if (!trimmedDocument) {
      showError('Ingresa tu número de documento.', {
        documentNumber: 'Este campo es obligatorio.',
      })
      document.getElementById('document-number')?.focus()
      return
    }
    if (!password) {
      showError('Ingresa tu contraseña.', { password: 'Este campo es obligatorio.' })
      document.getElementById('password')?.focus()
      return
    }

    if (isDemoEnabled) {
      const demoAccount = demoAccounts.find((account) => account.document === trimmedDocument)
      if (!demoAccount || password !== 'demo1234') {
        showError('El número de documento o la contraseña no coinciden con una cuenta demo.')
        return
      }
      submitDemo(demoAccount.role, demoAccount.document)
      return
    }

    setIsSubmitting(true)
    try {
      const response = await identityApi.login({
        numeroDocumento: documentNumber.trim(),
        password,
      })
      authenticateProfile(response.user, response.accessToken, response.expiresAt)
    } catch (caughtError) {
      if (caughtError instanceof AxiosError) {
        if (caughtError.response?.status === 401) {
          showError('El número de documento o la contraseña son incorrectos.')
        } else if (caughtError.response?.status === 403) {
          showError('Tu cuenta no está habilitada. Comunícate con el Dueño.')
        } else if (caughtError.response?.status === 422) {
          showError('Revisa el número de documento y la contraseña.')
        } else if (!caughtError.response) {
          showError('No fue posible conectar con la API. Activa el modo demo para ingresar mientras está disponible.')
        } else {
          showError('No fue posible iniciar sesión. Intenta nuevamente.')
        }
      } else {
        showError('No fue posible iniciar sesión. Intenta nuevamente.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return {
    documentNumber,
    setDocumentNumber: updateDocumentNumber,
    password,
    setPassword: updatePassword,
    showPassword,
    setShowPassword,
    isSubmitting,
    error,
    fieldErrors,
    submit,
    submitDemo,
  }
}
