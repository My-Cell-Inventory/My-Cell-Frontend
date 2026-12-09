import { describe, expect, it } from 'vitest'
import { evaluatePasswordRequirements } from './passwordRequirements'

describe('password requirements', () => {
  it('accepts passwords with 8 to 15 characters, uppercase, lowercase, and a number', () => {
    for (const password of ['Abcdefg1', 'Abcdefghijklmn1']) {
      expect(evaluatePasswordRequirements(password).every((requirement) => requirement.valid))
        .toBe(true)
    }
  })

  it('rejects a password outside the length range or missing a required character type', () => {
    for (const password of [
      'Abcdef1',
      'Abcdefghijklmno1',
      'abcdefg1',
      'ABCDEFG1',
      'Abcdefgh',
    ]) {
      expect(evaluatePasswordRequirements(password).some((requirement) => !requirement.valid))
        .toBe(true)
    }
  })
})
