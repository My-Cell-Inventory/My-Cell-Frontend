export interface RecoveryRequest {
  email: string
}

export interface RecoveryRequestResponse {
  message?: string
}

export interface VerifyRecoveryCodeRequest {
  email: string
  code: string
}

export interface VerifyRecoveryCodeResponse {
  recoveryToken: string
}

export interface ResetPasswordRequest {
  recoveryToken: string
  newPassword: string
}
