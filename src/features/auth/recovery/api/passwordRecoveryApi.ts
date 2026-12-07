import { http } from '../../../../shared/services/http'
import type {
  RecoveryRequest,
  RecoveryRequestResponse,
  ResetPasswordRequest,
  VerifyRecoveryCodeRequest,
  VerifyRecoveryCodeResponse,
} from '../types'

export const passwordRecoveryApi = {
  async requestCode(payload: RecoveryRequest) {
    const { data } = await http.post<RecoveryRequestResponse>(
      '/auth/password-recovery/request',
      payload,
    )
    return data
  },

  async verifyCode(payload: VerifyRecoveryCodeRequest) {
    const { data } = await http.post<VerifyRecoveryCodeResponse>(
      '/auth/password-recovery/verify-code',
      payload,
    )
    return data
  },

  async resetPassword(payload: ResetPasswordRequest) {
    await http.post('/auth/password-recovery/reset', payload)
  },
}
