import { useState, type FormEvent } from 'react'
import axios from 'axios'
import { useToast } from '../../../../shared/ui/toast/useToast'
import {
  PasswordRecoveryApiError,
  passwordRecoveryApi,
} from '../api/passwordRecoveryApi'
import {
  evaluatePasswordRequirements,
  isPasswordValid,
} from '../utils/passwordRequirements'

interface UseNewPasswordOptions {
  email: string
  code: string
  onSuccess: () => void
  onCodeExpired: () => void
}

function getErrorStatus(error: unknown) {
  if (error instanceof PasswordRecoveryApiError) return error.status
  if (axios.isAxiosError(error)) return error.response?.status
  return undefined
}

export function useNewPassword({
  email,
  code,
  onSuccess,
  onCodeExpired,
}: UseNewPasswordOptions) {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { showToast } = useToast()
  const requirements = evaluatePasswordRequirements(password)
  const isValidPassword = isPasswordValid(password)
  const passwordsMatch = Boolean(confirmPassword) && password === confirmPassword

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (!isValidPassword || !passwordsMatch) return

    setIsSubmitting(true)
    let completed = false
    let codeExpired = false
    try {
      await passwordRecoveryApi.resetPassword(email, code, password)
      showToast('Contraseña actualizada', 'success')
      completed = true
    } catch (caughtError) {
      const status = getErrorStatus(caughtError)
      if (status === 400) {
        setError('No fue posible actualizar la contraseña. Valida nuevamente el código.')
      } else if (status === 410) {
        codeExpired = true
      } else if (status === undefined && !axios.isAxiosError(caughtError)) {
        showToast('No se pudo actualizar la contraseña. Intenta de nuevo.')
      }
    } finally {
      setIsSubmitting(false)
    }

    if (completed) onSuccess()
    if (codeExpired) onCodeExpired()
  }

  return {
    password,
    setPassword: (value: string) => {
      setPassword(value)
      setError('')
    },
    confirmPassword,
    setConfirmPassword: (value: string) => {
      setConfirmPassword(value)
      setError('')
    },
    showPassword,
    setShowPassword,
    showConfirmation,
    setShowConfirmation,
    requirements,
    isValidPassword,
    passwordsMatch,
    isSubmitting,
    error,
    submit,
  }
}
