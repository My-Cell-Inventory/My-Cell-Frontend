import { http } from '../../../../shared/services/http'
import { findDemoAccountByEmail } from '../../demo/demoCredentials'
import { isDemoAuthEnabled } from '../../demo/isDemoAuthEnabled'

export interface PasswordRecoveryRequest {
  message: string
  demoCode?: string
  demoCodeExpiresAt?: number
}

export const passwordRecoveryMessage =
  'Si el correo está registrado, recibirás un código de 6 dígitos.'

interface DemoRecoveryCode {
  code: string
  expiresAt: number
}

const demoRecoveryCodes = new Map<string, DemoRecoveryCode>()
const codeValidityMs = 10 * 60 * 1000

export function getDemoRecoveryCode(email: string) {
  const key = email.trim().toLowerCase()
  const recovery = demoRecoveryCodes.get(key)
  if (!recovery) return undefined
  if (recovery.expiresAt <= Date.now()) {
    demoRecoveryCodes.delete(key)
    return undefined
  }
  return recovery.code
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
    })
  }

  return {
    message: passwordRecoveryMessage,
    demoCode: code,
    demoCodeExpiresAt: expiresAt,
  }
}

export const passwordRecoveryApi = {
  async requestCode(email: string): Promise<PasswordRecoveryRequest> {
    if (isDemoAuthEnabled) return requestDemoCode(email)

    await http.post<{ message: string }>('/auth/recover', { email })
    return { message: passwordRecoveryMessage }
  },
}
