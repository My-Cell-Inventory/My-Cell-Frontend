import { useState } from 'react'
import { createManagedUser, UsersServiceError } from '../api/usersService'
import type { ManagedUser, UserFormErrors, UserFormValues } from '../types'

export function useCreateUser() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errors, setErrors] = useState<UserFormErrors>({})

  const createUser = async (values: UserFormValues): Promise<ManagedUser | null> => {
    setIsSubmitting(true)
    setErrors({})

    try {
      return await createManagedUser(values)
    } catch (error) {
      if (error instanceof UsersServiceError) {
        setErrors({
          ...error.fieldErrors,
          form: error.status === 400 || error.status === 409
            ? error.message
            : 'No fue posible registrar el usuario. Intenta de nuevo.',
        })
      } else {
        setErrors({ form: 'No fue posible registrar el usuario. Intenta de nuevo.' })
      }

      return null
    } finally {
      setIsSubmitting(false)
    }
  }

  const clearErrors = () => setErrors({})

  return { createUser, isSubmitting, errors, clearErrors }
}
