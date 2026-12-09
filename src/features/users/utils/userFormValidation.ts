import type { UserFormErrors, UserFormValues } from '../types'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateUserForm(values: UserFormValues): UserFormErrors {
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

  if (values.role === 'ENCARGADO' && !values.assignedStore) {
    errors.assignedStore = 'Selecciona el local asignado.'
  }

  if (!values.acceptedAge) {
    errors.acceptedAge = 'Debes aceptar el aviso de mayoría de edad.'
  }

  return errors
}
