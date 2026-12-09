import { afterEach, describe, expect, it, vi } from 'vitest'
import { getDemoRecoveryCode, passwordRecoveryApi } from './passwordRecoveryApi'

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
    expect(unknownEmailResult.demoCode).toMatch(/^\d{6}$/)
    expect(getDemoRecoveryCode('nobody@example.com')).toBeUndefined()
  })
})
