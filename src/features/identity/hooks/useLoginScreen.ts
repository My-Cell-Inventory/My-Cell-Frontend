import { useRef, useState, type FormEvent } from 'react'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'
import { identityApi, IdentityApiError } from '../api/identityApi'
import { demoAccounts, demoPassword } from '../demo/demoCredentials'
import { useAuth } from '../../../shared/hooks/useAuth'
import { dashboardPathForRole } from '../../../shared/constants/routes'

interface FieldErrors {
  documentNumber: string
  password: string
}

function getErrorStatus(error: unknown) {
  if (error instanceof IdentityApiError) return error.status
  if (axios.isAxiosError(error)) return error.response?.status
  return undefined
}

export function useLoginScreen() {
  const [documentNumber, setDocumentNumber] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({
    documentNumber: '',
    password: '',
  })
  const passwordInputRef = useRef<HTMLInputElement>(null)
  const { login } = useAuth()
  const navigate = useNavigate()

  const clearErrors = () => {
    setError('')
    setToast('')
    setFieldErrors({ documentNumber: '', password: '' })
  }

  const chooseDemoAccount = (accountDocument: string) => {
    setDocumentNumber(accountDocument)
    setPassword(demoPassword)
    clearErrors()
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    clearErrors()

    const trimmedDocument = documentNumber.trim()
    if (!trimmedDocument || !password) {
      const nextErrors = {
        documentNumber: trimmedDocument ? '' : 'Ingresa tu número de documento.',
        password: password ? '' : 'Ingresa tu contraseña.',
      }
      setFieldErrors(nextErrors)
      setError('Completa los campos requeridos.')
      if (!trimmedDocument) {
        document.getElementById('document-number')?.focus()
      } else {
        passwordInputRef.current?.focus()
      }
      return
    }

    setIsSubmitting(true)
    try {
      const response = await identityApi.login({
        numeroDocumento: trimmedDocument,
        contrasena: password,
      })
      login(response.usuario, response.token, response.expiresAt)
      navigate(dashboardPathForRole(response.usuario.role), {
        replace: true,
        state: { welcome: `¡Bienvenido a MY CELL, ${response.usuario.name}!` },
      })
    } catch (caughtError) {
      const status = getErrorStatus(caughtError)
      if (status === 400) {
        setError('Revisa los datos ingresados.')
        setFieldErrors({
          documentNumber: 'Verifica el número de documento.',
          password: 'Verifica la contraseña.',
        })
      } else if (status === 401) {
        setPassword('')
        setError('Credenciales inválidas. Verifica tus datos e intenta de nuevo.')
        window.requestAnimationFrame(() => passwordInputRef.current?.focus())
      } else if (status === 403) {
        setError('El acceso fue rechazado. Comunícate con el administrador.')
      } else if (status === 500) {
        setToast('Ocurrió un error, intenta de nuevo')
      } else {
        setToast('No fue posible conectar. Intenta de nuevo.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return {
    documentNumber,
    setDocumentNumber: (value: string) => {
      setDocumentNumber(value)
      clearErrors()
    },
    password,
    setPassword: (value: string) => {
      setPassword(value)
      clearErrors()
    },
    showPassword,
    setShowPassword,
    isSubmitting,
    error,
    toast,
    fieldErrors,
    passwordInputRef,
    submit,
    chooseDemoAccount,
    demoAccounts,
  }
}
