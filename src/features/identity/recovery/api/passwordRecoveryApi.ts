import { http } from '../../../../shared/services/http'
import {
  findDemoAccountByEmail,
  updateDemoPasswordForAccount,
} from '../../demo/demoCredentials'
import { isDemoAuthEnabled } from '../../demo/isDemoAuthEnabled'

export interface PasswordRecoveryRequest {
  message: string
  demoCode?: string
  demoCodeExpiresAt?: number
}

export interface PasswordRecoveryVerification {
  valid: boolean
}

export class PasswordRecoveryApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'PasswordRecoveryApiError'
    this.status = status
  }
}

export const passwordRecoveryMessage =
  'Si el correo está registrado, recibirás un código de 6 dígitos.'

interface DemoRecoveryCode {
  code: string
  expiresAt: number
  verified: boolean
  failedAttempts: number
}

const demoRecoveryCodes = new Map<string, DemoRecoveryCode>()
const codeValidityMs = 10 * 60 * 1000
const maxCodeAttempts = 5

function findDemoRecoveryCode(email: string) {
  const key = email.trim().toLowerCase()
  const recovery = demoRecoveryCodes.get(key)
  if (!recovery) return { status: 'missing' as const }
  if (recovery.expiresAt <= Date.now()) return { status: 'expired' as const, recovery }
  return { status: 'active' as const, recovery }
}

export function getDemoRecoveryCode(email: string) {
  const result = findDemoRecoveryCode(email)
  return result.status === 'active' ? result.recovery.code : undefined
}

function createDemoCode() {
  return String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')
}

async function requestDemoCode(email: string): Promise<PasswordRecoveryRequest> {
  await new Promise((resolve) => setTimeout(resolve, 350))

  const account = findDemoAccountByEmail(email)
  const code = createDemoCode()
  const expiresAt = Date.now() + codeValidityMs
  if (account) {
    demoRecoveryCodes.set(account.email.toLowerCase(), {
      code,
      expiresAt,
      verified: false,
      failedAttempts: 0,
    })
  }

  return {
    message: passwordRecoveryMessage,
    ...(account ? { demoCode: code, demoCodeExpiresAt: expiresAt } : {}),
  }
}

async function verifyDemoCode(
  email: string,
  code: string,
): Promise<PasswordRecoveryVerification> {
  await new Promise((resolve) => setTimeout(resolve, 350))
  const result = findDemoRecoveryCode(email)

  if (result.status === 'expired') {
    throw new PasswordRecoveryApiError('El código venció, solicita uno nuevo.', 410)
  }
  if (result.status === 'active' && result.recovery.failedAttempts >= maxCodeAttempts) {
    throw new PasswordRecoveryApiError(
      'Alcanzaste el límite de intentos. Solicita un código nuevo.',
      429,
    )
  }
  if (result.status !== 'active') {
    throw new PasswordRecoveryApiError('Código incorrecto.', 400)
  }
  if (result.recovery.code !== code) {
    result.recovery.failedAttempts += 1
    if (result.recovery.failedAttempts >= maxCodeAttempts) {
      throw new PasswordRecoveryApiError(
        'Alcanzaste el límite de intentos. Solicita un código nuevo.',
        429,
      )
    }
    throw new PasswordRecoveryApiError('Código incorrecto.', 400)
  }

  result.recovery.verified = true
  return { valid: true }
}

async function resetDemoPassword(
  email: string,
  code: string,
  newPassword: string,
): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 350))
  const result = findDemoRecoveryCode(email)

  if (result.status === 'expired') {
    throw new PasswordRecoveryApiError('El código venció, solicita uno nuevo.', 410)
  }
  if (
    result.status !== 'active'
    || !result.recovery.verified
    || result.recovery.code !== code
  ) {
    throw new PasswordRecoveryApiError('Valida nuevamente el código de recuperación.', 400)
  }

  const account = findDemoAccountByEmail(email)
  if (!account) {
    throw new PasswordRecoveryApiError('No fue posible actualizar la contraseña.', 400)
  }

  updateDemoPasswordForAccount(account.id, newPassword)
  demoRecoveryCodes.delete(email.trim().toLowerCase())
}

export const passwordRecoveryApi = {
  async requestCode(email: string): Promise<PasswordRecoveryRequest> {
    if (isDemoAuthEnabled) return requestDemoCode(email)

    await http.post<{ message: string }>('/auth/recover', { email })
    return { message: passwordRecoveryMessage }
  },

  async verifyCode(
    email: string,
    code: string,
  ): Promise<PasswordRecoveryVerification> {
    if (isDemoAuthEnabled) return verifyDemoCode(email, code)

    const { data } = await http.post<PasswordRecoveryVerification>(
      '/auth/verify-code',
      { email, codigo: code },
    )
    if (!data.valid) {
      throw new PasswordRecoveryApiError('Código incorrecto.', 400)
    }
    return data
  },

  async resetPassword(email: string, code: string, newPassword: string): Promise<void> {
    if (isDemoAuthEnabled) return resetDemoPassword(email, code, newPassword)

    await http.post('/auth/reset-password', {
      email,
      codigo: code,
      nueva_contrasena: newPassword,
    })
  },
}
