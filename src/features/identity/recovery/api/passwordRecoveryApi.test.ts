import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  demoPassword,
  getDemoPasswordForAccount,
  updateDemoPasswordForAccount,
} from '../../demo/demoCredentials'
import {
  getDemoRecoveryCode,
  PasswordRecoveryApiError,
  passwordRecoveryApi,
} from './passwordRecoveryApi'

describe('password recovery demo', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('creates a temporary code for a demo account', async () => {
    vi.useFakeTimers()

    const request = passwordRecoveryApi.requestCode('LAURA.GOMEZ@MYCELL.CO')
    await vi.advanceTimersByTimeAsync(350)
    const result = await request

    expect(result.message).toContain('Si el correo está registrado')
    expect(result.demoCode).toMatch(/^\d{6}$/)
    expect(getDemoRecoveryCode('laura.gomez@mycell.co')).toBe(result.demoCode)

    await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
    expect(getDemoRecoveryCode('laura.gomez@mycell.co')).toBeUndefined()
  })

  it('returns the same generic response for an unregistered email', async () => {
    vi.useFakeTimers()

    const knownEmailRequest = passwordRecoveryApi.requestCode('laura.gomez@mycell.co')
    await vi.advanceTimersByTimeAsync(350)
    const knownEmailResult = await knownEmailRequest

    const unknownEmailRequest = passwordRecoveryApi.requestCode('nobody@example.com')
    await vi.advanceTimersByTimeAsync(350)
    const unknownEmailResult = await unknownEmailRequest

    expect(unknownEmailResult.message).toBe(knownEmailResult.message)
    expect(unknownEmailResult.demoCode).toBeUndefined()
    expect(getDemoRecoveryCode('nobody@example.com')).toBeUndefined()
  })

  it('verifies a demo code and updates the password for the matching account', async () => {
    vi.useFakeTimers()

    const request = passwordRecoveryApi.requestCode('laura.gomez@mycell.co')
    await vi.advanceTimersByTimeAsync(350)
    const { demoCode } = await request
    if (!demoCode) throw new Error('Demo recovery code was not created')

    const verification = passwordRecoveryApi.verifyCode('laura.gomez@mycell.co', demoCode)
    await vi.advanceTimersByTimeAsync(350)
    await expect(verification).resolves.toEqual({ valid: true })

    const reset = passwordRecoveryApi.resetPassword(
      'laura.gomez@mycell.co',
      demoCode,
      'NuevaClave9',
    )
    await vi.advanceTimersByTimeAsync(350)
    await reset

    expect(getDemoPasswordForAccount('demo-manager')).toBe('NuevaClave9')
    expect(getDemoRecoveryCode('laura.gomez@mycell.co')).toBeUndefined()
    updateDemoPasswordForAccount('demo-manager', demoPassword)
  })

  it('reports an incorrect demo code as HTTP 400', async () => {
    vi.useFakeTimers()

    const request = passwordRecoveryApi.requestCode('laura.gomez@mycell.co')
    await vi.advanceTimersByTimeAsync(350)
    const { demoCode } = await request
    if (!demoCode) throw new Error('Demo recovery code was not created')
    const firstDigit = demoCode[0] === '0' ? '1' : '0'
    const incorrectCode = `${firstDigit}${demoCode.slice(1)}`

    const verification = expect(passwordRecoveryApi.verifyCode(
      'laura.gomez@mycell.co',
      incorrectCode,
    )).rejects.toMatchObject<Partial<PasswordRecoveryApiError>>({ status: 400 })
    await vi.advanceTimersByTimeAsync(350)
    await verification
  })

  it('locks a demo code after five failed attempts and allows a newly requested code', async () => {
    vi.useFakeTimers()

    const request = passwordRecoveryApi.requestCode('laura.gomez@mycell.co')
    await vi.advanceTimersByTimeAsync(350)
    const { demoCode } = await request
    if (!demoCode) throw new Error('Demo recovery code was not created')
    const wrongDigit = demoCode[0] === '0' ? '1' : '0'
    const incorrectCode = `${wrongDigit}${demoCode.slice(1)}`

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const verification = expect(passwordRecoveryApi.verifyCode(
        'laura.gomez@mycell.co',
        incorrectCode,
      )).rejects.toMatchObject<Partial<PasswordRecoveryApiError>>({ status: 400 })
      await vi.advanceTimersByTimeAsync(350)
      await verification
    }

    const lastAttempt = expect(passwordRecoveryApi.verifyCode(
      'laura.gomez@mycell.co',
      incorrectCode,
    )).rejects.toMatchObject<Partial<PasswordRecoveryApiError>>({ status: 429 })
    await vi.advanceTimersByTimeAsync(350)
    await lastAttempt

    const blockedVerification = expect(passwordRecoveryApi.verifyCode(
      'laura.gomez@mycell.co',
      demoCode,
    )).rejects.toMatchObject<Partial<PasswordRecoveryApiError>>({ status: 429 })
    await vi.advanceTimersByTimeAsync(350)
    await blockedVerification

    const resend = passwordRecoveryApi.requestCode('laura.gomez@mycell.co')
    await vi.advanceTimersByTimeAsync(350)
    const replacement = await resend
    expect(replacement.demoCode).toMatch(/^\d{6}$/)
    const success = passwordRecoveryApi.verifyCode(
      'laura.gomez@mycell.co',
      replacement.demoCode ?? '',
    )
    await vi.advanceTimersByTimeAsync(350)
    await expect(success).resolves.toEqual({ valid: true })
  })

  it('reports an expired demo code as HTTP 410', async () => {
    vi.useFakeTimers()

    const request = passwordRecoveryApi.requestCode('laura.gomez@mycell.co')
    await vi.advanceTimersByTimeAsync(350)
    const { demoCode } = await request
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000)

    const verification = expect(passwordRecoveryApi.verifyCode(
      'laura.gomez@mycell.co',
      demoCode ?? '',
    )).rejects.toMatchObject<Partial<PasswordRecoveryApiError>>({ status: 410 })
    await vi.advanceTimersByTimeAsync(350)
    await verification
  })
})
