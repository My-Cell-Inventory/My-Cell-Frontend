import { useState, type FormEvent } from 'react'
import axios from 'axios'
import { useToast } from '../../../../shared/ui/toast/useToast'
import {
  PasswordRecoveryApiError,
  passwordRecoveryApi,
} from '../api/passwordRecoveryApi'

const emptyDigits = () => Array.from({ length: 6 }, () => '')

interface UseVerifyCodeOptions {
  email: string
  onVerified: (code: string) => void
  initiallyExpired?: boolean
}

function getErrorStatus(error: unknown) {
  if (error instanceof PasswordRecoveryApiError) return error.status
  if (axios.isAxiosError(error)) return error.response?.status
  return undefined
}

export function useVerifyCode({
  email,
  onVerified,
  initiallyExpired = false,
}: UseVerifyCodeOptions) {
  const [digits, setDigits] = useState(emptyDigits)
  const [error, setError] = useState(
    initiallyExpired ? 'El código venció, solicita uno nuevo.' : '',
  )
  const [isExpired, setIsExpired] = useState(initiallyExpired)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { showToast } = useToast()
  const code = digits.join('')
  const isComplete = digits.length === 6 && digits.every((digit) => /^\d$/.test(digit))

  const updateDigits = (nextDigits: string[]) => {
    setDigits(nextDigits)
    if (!isExpired) setError('')
  }

  const resetCode = () => {
    setDigits(emptyDigits())
    setError('')
    setIsExpired(false)
  }

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isComplete) {
      setError('Ingresa los 6 dígitos del código.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = await passwordRecoveryApi.verifyCode(email, code)
      if (!result.valid) {
        setError('Código incorrecto.')
        return
      }
      onVerified(code)
    } catch (caughtError) {
      const status = getErrorStatus(caughtError)
      if (status === 400) {
        setError('Código incorrecto.')
      } else if (status === 410) {
        setError('El código venció, solicita uno nuevo.')
        setIsExpired(true)
      } else if (status === 429) {
        setError('Alcanzaste el límite de intentos. Solicita un código nuevo.')
        setIsExpired(true)
      } else if (status === undefined && !axios.isAxiosError(caughtError)) {
        showToast('No se pudo validar el código. Intenta de nuevo.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return {
    digits,
    updateDigits,
    resetCode,
    error,
    isExpired,
    isComplete,
    isSubmitting,
    verifyCode,
  }
}
