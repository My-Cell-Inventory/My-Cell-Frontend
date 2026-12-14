import { useRef, useState, type FormEvent } from 'react'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'
import { identityApi, IdentityApiError } from '../api/identityApi'
import {
  demoAccounts,
  demoPassword,
  findDemoAccountByDocument,
  getDemoPasswordForAccount,
} from '../demo/demoCredentials'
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
  const [hasInvalidDocumentInput, setHasInvalidDocumentInput] = useState(false)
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
    setHasInvalidDocumentInput(false)
    const account = findDemoAccountByDocument(accountDocument)
    setPassword(account ? getDemoPasswordForAccount(account.id) : demoPassword)
    clearErrors()
  }

  const updateDocumentNumber = (value: string) => {
    const digitsOnlyValue = value.replace(/\D/g, '')
    const hasNonDigit = digitsOnlyValue !== value
    setDocumentNumber(digitsOnlyValue)
    setHasInvalidDocumentInput(hasNonDigit)
    setError('')
    setToast('')
    setFieldErrors((currentErrors) => ({
      ...currentErrors,
      documentNumber: hasNonDigit
        ? 'El número de documento solo debe contener números.'
        : '',
    }))
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const invalidDocumentAttempt = hasInvalidDocumentInput
    clearErrors()

    const trimmedDocument = documentNumber.trim()
    const nextErrors = {
      documentNumber: invalidDocumentAttempt || (trimmedDocument && !/^\d+$/.test(trimmedDocument))
        ? 'El número de documento solo debe contener números.'
        : trimmedDocument
          ? ''
          : 'Ingresa tu número de documento.',
      password: password ? '' : 'Ingresa tu contraseña.',
    }

    if (nextErrors.documentNumber || nextErrors.password) {
      setFieldErrors(nextErrors)
      setError('Completa o corrige los campos requeridos.')
      if (nextErrors.documentNumber) {
        document.getElementById('document-number')?.focus()
      } else {
        passwordInputRef.current?.focus()
      }
      return
    }

    setHasInvalidDocumentInput(false)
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
      } else if (status === 403 && caughtError instanceof IdentityApiError) {
        setError(caughtError.message)
      } else if (status !== 403 && (!status || status < 500)) {
        setToast('No fue posible conectar. Intenta de nuevo.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const updatePassword = (value: string) => {
    setPassword(value)
    setError('')
    setToast('')
    setFieldErrors((currentErrors) => ({ ...currentErrors, password: '' }))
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
    toast,
    fieldErrors,
    passwordInputRef,
    submit,
    chooseDemoAccount,
    demoAccounts,
  }
}
