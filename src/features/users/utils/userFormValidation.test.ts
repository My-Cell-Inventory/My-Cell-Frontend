import { describe, expect, it } from 'vitest'
import type { UserFormValues } from '../types'
import { validateUserForm } from './userFormValidation'

const validOwnerForm: UserFormValues = {
  firstName: 'Valentina',
  lastName: 'Torres Gil',
  documentNumber: '12345678',
  email: 'valentina@example.com',
  password: 'Valentina1',
  role: 'DUEÑO_SECUNDARIO',
  enabledModules: ['catalog'],
  assignedStore: '',
  acceptedAge: true,
}

describe('validateUserForm', () => {
  it('requires numeric document, valid email, and acceptance of the age notice', () => {
    const errors = validateUserForm({
      ...validOwnerForm,
      documentNumber: '123AB',
      email: 'correo-invalido',
      acceptedAge: false,
    })

    expect(errors.documentNumber).toBe('El documento solo permite números.')
    expect(errors.email).toBe('Ingresa un correo electrónico válido.')
    expect(errors.acceptedAge).toBe('Debes aceptar el aviso de mayoría de edad.')
  })

  it('requires a store for a manager but not for a secondary owner', () => {
    expect(validateUserForm({
      ...validOwnerForm,
      role: 'ENCARGADO',
    }).assignedStore).toBe('Selecciona el local asignado.')
    expect(validateUserForm(validOwnerForm).assignedStore).toBeUndefined()
  })

  it('can validate edits without requiring registration-only fields', () => {
    const errors = validateUserForm({
      ...validOwnerForm,
      role: 'ENCARGADO',
      assignedStore: '',
    }, {
      requireStore: false,
      requireAgeAcceptance: false,
      requirePassword: false,
    })

    expect(errors).toEqual({})
  })
})
