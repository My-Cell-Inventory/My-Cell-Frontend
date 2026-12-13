import type { UserFormErrors, UserFormValues } from '../types'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface UserFormValidationOptions {
  requireStore?: boolean
  requireAgeAcceptance?: boolean
}

export function validateUserForm(
  values: UserFormValues,
  options: UserFormValidationOptions = {},
): UserFormErrors {
  const errors: UserFormErrors = {}

  if (!values.firstName.trim()) errors.firstName = 'Ingresa los nombres.'
  if (!values.lastName.trim()) errors.lastName = 'Ingresa los apellidos.'

  if (!values.documentNumber.trim()) {
    errors.documentNumber = 'Ingresa el número de documento.'
  } else if (!/^\d+$/.test(values.documentNumber)) {
    errors.documentNumber = 'El documento solo permite números.'
  }

  if (!values.email.trim()) {
    errors.email = 'Ingresa el correo electrónico.'
  } else if (!emailPattern.test(values.email.trim())) {
    errors.email = 'Ingresa un correo electrónico válido.'
  }

  if (
    (options.requireStore ?? values.role === 'ENCARGADO')
    && !values.assignedStore
    && !values.assignedStoreId
  ) {
    errors.assignedStore = 'Selecciona el local asignado.'
  }

  if ((options.requireAgeAcceptance ?? true) && !values.acceptedAge) {
    errors.acceptedAge = 'Debes aceptar el aviso de mayoría de edad.'
  }

  return errors
}
