import { useState, type FormEvent } from 'react'
import axios from 'axios'
import { useToast } from '../../../../shared/ui/toast/useToast'
import {
  passwordRecoveryApi,
  passwordRecoveryMessage,
} from '../api/passwordRecoveryApi'

export type RecoveryStep = 'request' | 'code' | 'password'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function useRecoverPassword() {
  const [email, setEmailValue] = useState('')
  const [emailError, setEmailError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [step, setStep] = useState<RecoveryStep>('request')
  const { showToast } = useToast()

  const setEmail = (value: string) => {
    setEmailValue(value)
    setEmailError('')
  }

  const sendCode = async () => {
    const normalizedEmail = email.trim().toLowerCase()

    if (!normalizedEmail) {
      setEmailError('Ingresa tu correo electrónico.')
      return false
    }

    if (!emailPattern.test(normalizedEmail)) {
      setEmailError('Ingresa un correo electrónico válido.')
      return false
    }

    setEmailError('')
    setIsSubmitting(true)
    try {
      await passwordRecoveryApi.requestCode(normalizedEmail)
      setStep('code')
      showToast('Código enviado', 'success')
      return true
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 400) {
        setEmailError('Ingresa un correo electrónico válido.')
      } else if (!axios.isAxiosError(error)) {
        showToast('No fue posible enviar el código. Intenta de nuevo.')
      }
      return false
    } finally {
      setIsSubmitting(false)
    }
  }

  const requestCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await sendCode()
  }

  const resendCode = () => sendCode()

  const returnToEmailStep = () => {
    setStep('request')
  }

  const clearRecoveryFlow = () => {
    setEmailValue('')
    setEmailError('')
    setStep('request')
  }

  const returnToCodeStep = () => setStep('code')
  const continueToPasswordStep = () => setStep('password')

  return {
    email,
    setEmail,
    emailError,
    isSubmitting,
    step,
    genericResponse: passwordRecoveryMessage,
    requestCode,
    resendCode,
    returnToEmailStep,
    clearRecoveryFlow,
    returnToCodeStep,
    continueToPasswordStep,
  }
}
