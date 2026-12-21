import { http } from '../../../../shared/services/http'

export interface PasswordRecoveryRequest {
  message: string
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

export const passwordRecoveryApi = {
  async requestCode(email: string): Promise<PasswordRecoveryRequest> {
    await http.post<{ message: string }>('/auth/recover', { email })
    return { message: passwordRecoveryMessage }
  },

  async verifyCode(
    email: string,
    code: string,
  ): Promise<PasswordRecoveryVerification> {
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
    await http.post('/auth/reset-password', {
      email,
      codigo: code,
      nueva_contrasena: newPassword,
    })
  },
}
