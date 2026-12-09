import { useEffect, useState, type FormEvent } from 'react'
import axios from 'axios'
import { useToast } from '../../../../shared/ui/toast/useToast'
import {
  passwordRecoveryApi,
  passwordRecoveryMessage,
} from '../api/passwordRecoveryApi'

export type RecoveryStep = 'request' | 'code'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function useRecoverPassword() {
  const [email, setEmailValue] = useState('')
  const [emailError, setEmailError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [step, setStep] = useState<RecoveryStep>('request')
  const [demoCode, setDemoCode] = useState<string>()
  const [demoCodeExpiresAt, setDemoCodeExpiresAt] = useState<number>()
  const { showToast } = useToast()

  useEffect(() => {
    if (!demoCodeExpiresAt) return

    const timeout = window.setTimeout(
      () => setDemoCode(undefined),
      Math.max(0, demoCodeExpiresAt - Date.now()),
    )
    return () => window.clearTimeout(timeout)
  }, [demoCodeExpiresAt])

  const setEmail = (value: string) => {
    setEmailValue(value)
    setEmailError('')
  }

  const requestCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedEmail = email.trim().toLowerCase()

    if (!normalizedEmail) {
      setEmailError('Ingresa tu correo electrónico.')
      return
    }

    if (!emailPattern.test(normalizedEmail)) {
      setEmailError('Ingresa un correo electrónico válido.')
      return
    }

    setEmailError('')
    setIsSubmitting(true)
    try {
      const response = await passwordRecoveryApi.requestCode(normalizedEmail)
      setDemoCode(response.demoCode)
      setDemoCodeExpiresAt(response.demoCodeExpiresAt)
      setStep('code')
      showToast('Código enviado', 'success')
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 400) {
        setEmailError('Ingresa un correo electrónico válido.')
      } else if (!axios.isAxiosError(error)) {
        showToast('No fue posible enviar el código. Intenta de nuevo.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const returnToEmailStep = () => {
    setStep('request')
    setDemoCode(undefined)
    setDemoCodeExpiresAt(undefined)
  }

  return {
    email,
    setEmail,
    emailError,
    isSubmitting,
    step,
    demoCode,
    genericResponse: passwordRecoveryMessage,
    requestCode,
    returnToEmailStep,
  }
}
