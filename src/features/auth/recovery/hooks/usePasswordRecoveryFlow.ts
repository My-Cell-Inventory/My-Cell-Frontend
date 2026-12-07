import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AxiosError } from 'axios'
import { findDemoAccountByEmail, updateDemoPassword } from '../../../identity'
import { startSlideTransition } from '../../../../shared/utils/slideTransition'
import { passwordRecoveryApi } from '../api/passwordRecoveryApi'

type RecoveryStep = 'email' | 'code' | 'password' | 'success'
type RecoveryField = 'email' | 'code' | 'newPassword' | 'confirmPassword'

type RecoveryTransitionDirection = 'forward' | 'back'

const isDemoEnabled = import.meta.env.VITE_DEMO_AUTH !== 'false'
const verificationLifetimeMs = 10 * 60 * 1000
const maxDemoAttempts = 5
const passwordPolicy = /^(?=.*[A-Z])(?=.*[a-z])(?=.*\d).{8,15}$/

export function usePasswordRecoveryFlow() {
  const [step, setStep] = useState<RecoveryStep>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [recoveryToken, setRecoveryToken] = useState('')
  const [demoRecoveryCode, setDemoRecoveryCode] = useState('')
  const [attempts, setAttempts] = useState(0)
  const [expiresAt, setExpiresAt] = useState(0)
  const [clockNow, setClockNow] = useState(() => Date.now())
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<RecoveryField, string>>({
    email: '',
    code: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const errorTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (errorTimeout.current) clearTimeout(errorTimeout.current)
  }, [])

  useEffect(() => {
    if (step !== 'code' || !expiresAt) return
    const interval = setInterval(() => setClockNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [expiresAt, step])

  const clearError = () => {
    if (errorTimeout.current) clearTimeout(errorTimeout.current)
    setError('')
    setFieldErrors({ email: '', code: '', newPassword: '', confirmPassword: '' })
  }

  const showError = (message: string, field?: RecoveryField) => {
    if (errorTimeout.current) clearTimeout(errorTimeout.current)
    setError(message)
    setFieldErrors({
      email: field === 'email' ? 'Revisa este campo.' : '',
      code: field === 'code' ? 'Revisa este campo.' : '',
      newPassword: field === 'newPassword' ? 'Revisa este campo.' : '',
      confirmPassword: field === 'confirmPassword' ? 'Revisa este campo.' : '',
    })
    errorTimeout.current = setTimeout(() => {
      setError('')
      setFieldErrors({ email: '', code: '', newPassword: '', confirmPassword: '' })
      errorTimeout.current = null
    }, 5000)
  }

  const updateEmail = (value: string) => {
    setEmail(value)
    clearError()
  }

  const updateCode = (value: string) => {
    setCode(value)
    clearError()
  }

  const updateNewPassword = (value: string) => {
    setNewPassword(value)
    clearError()
  }

  const updateConfirmPassword = (value: string) => {
    setConfirmPassword(value)
    clearError()
  }

  const transitionToStep = (nextStep: RecoveryStep, direction: RecoveryTransitionDirection, update?: () => void) => {
    startSlideTransition(() => {
      update?.()
      setStep(nextStep)
    }, direction)
  }

  const handleApiError = (caughtError: unknown, fallback: string) => {
    if (caughtError instanceof AxiosError) {
      const status = caughtError.response?.status
      const detail = caughtError.response?.data?.detail
      if (status === 400 || status === 409 || status === 410 || status === 422) {
        showError(typeof detail === 'string' ? detail : 'El código no es válido, venció o ya fue utilizado.')
      } else if (status === 429) {
        showError('Se alcanzó el límite de solicitudes. Intenta más tarde.')
      } else if (!caughtError.response) {
        showError('No fue posible conectar con la API. Intenta nuevamente.')
      } else {
        showError(fallback)
      }
      return
    }
    showError(fallback)
  }

  const requestCode = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    clearError()
    const normalizedEmail = email.trim().toLowerCase()

    if (!normalizedEmail) {
      showError('Escribe tu correo electrónico.', 'email')
      document.getElementById('recovery-email')?.focus()
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      showError('Escribe un correo electrónico válido.', 'email')
      document.getElementById('recovery-email')?.focus()
      return
    }

    setEmail(normalizedEmail)
    setIsSubmitting(true)
    try {
      if (isDemoEnabled) {
        const randomValue = window.crypto.getRandomValues(new Uint32Array(1))[0]
        setDemoRecoveryCode(String(randomValue % 1_000_000).padStart(6, '0'))
      } else {
        await passwordRecoveryApi.requestCode({ email: normalizedEmail })
      }
      const requestTime = Date.now()
      transitionToStep('code', 'forward', () => {
        setCode('')
        setAttempts(0)
        setClockNow(requestTime)
        setExpiresAt(requestTime + verificationLifetimeMs)
      })
    } catch (caughtError) {
      handleApiError(caughtError, 'No fue posible iniciar la recuperación.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const verifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    clearError()
    if (!/^\d{6}$/.test(code)) {
      showError('Ingresa el código de 6 dígitos.', 'code')
      document.getElementById('recovery-code')?.focus()
      return
    }

    if (isDemoEnabled) {
      if (Date.now() >= expiresAt) {
        showError('El código venció. Solicita uno nuevo.')
        return
      }
      if (attempts >= maxDemoAttempts) {
        showError('Se agotaron los intentos. Solicita un código nuevo.')
        return
      }
      const account = findDemoAccountByEmail(email)
      if (code !== demoRecoveryCode || !account) {
        const nextAttempts = attempts + 1
        setAttempts(nextAttempts)
        showError(nextAttempts >= maxDemoAttempts
          ? 'Se agotaron los intentos. Solicita un código nuevo.'
          : 'El código no es válido, venció o ya fue utilizado.')
        return
      }
      transitionToStep('password', 'forward', () => {
        setRecoveryToken('demo-verified')
        setCode('')
      })
      return
    }

    setIsSubmitting(true)
    try {
      const response = await passwordRecoveryApi.verifyCode({ email, code })
      transitionToStep('password', 'forward', () => {
        setRecoveryToken(response.recoveryToken)
        setCode('')
      })
    } catch (caughtError) {
      handleApiError(caughtError, 'No fue posible validar el código.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const savePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    clearError()

    if (!passwordPolicy.test(newPassword)) {
      showError('La contraseña debe tener de 8 a 15 caracteres e incluir mayúscula, minúscula y número.', 'newPassword')
      document.getElementById('new-password')?.focus()
      return
    }
    if (newPassword !== confirmPassword) {
      showError('Las contraseñas no coinciden.', 'confirmPassword')
      document.getElementById('confirm-password')?.focus()
      return
    }

    setIsSubmitting(true)
    try {
      if (isDemoEnabled) {
        if (!updateDemoPassword(email, newPassword)) {
          showError('No se pudo completar la recuperación. Solicita un nuevo código.')
          transitionToStep('code', 'back')
          return
        }
      } else {
        await passwordRecoveryApi.resetPassword({ recoveryToken, newPassword })
      }
      setNewPassword('')
      setConfirmPassword('')
      setCode('')
      setRecoveryToken('')
      transitionToStep('success', 'forward')
    } catch (caughtError) {
      handleApiError(caughtError, 'No fue posible actualizar la contraseña.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const backToEmail = () => {
    clearError()
    transitionToStep('email', 'back', () => {
      setCode('')
      setNewPassword('')
      setConfirmPassword('')
      setRecoveryToken('')
    })
  }

  return {
    step,
    email,
    setEmail: updateEmail,
    code,
    setCode: updateCode,
    newPassword,
    setNewPassword: updateNewPassword,
    confirmPassword,
    setConfirmPassword: updateConfirmPassword,
    recoveryToken,
    attempts,
    expiresAt,
    remainingSeconds: step === 'code' ? Math.max(0, Math.ceil((expiresAt - clockNow) / 1000)) : 0,
    passwordRequirements: {
      length: newPassword.length >= 8 && newPassword.length <= 15,
      uppercase: /[A-Z]/.test(newPassword),
      lowercase: /[a-z]/.test(newPassword),
      number: /\d/.test(newPassword),
    },
    error,
    fieldErrors,
    isSubmitting,
    isDemoEnabled,
    demoRecoveryCode,
    requestCode,
    verifyCode,
    savePassword,
    backToEmail,
  }
}
