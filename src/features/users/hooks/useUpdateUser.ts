import { useState } from 'react'
import { updateManagedUser, UsersServiceError } from '../api/usersService'
import type {
  ManagedUser,
  UserFormErrors,
  UserFormValues,
} from '../types'

export function useUpdateUser() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errors, setErrors] = useState<UserFormErrors>({})

  const updateUser = async (
    user: ManagedUser,
    values: UserFormValues,
  ): Promise<ManagedUser | null> => {
    setIsSubmitting(true)
    setErrors({})

    try {
      return await updateManagedUser(user, values)
    } catch (error) {
      if (error instanceof UsersServiceError) {
        setErrors({
          ...error.fieldErrors,
          form: error.status === 400 || error.status === 409
            ? error.message
            : 'No fue posible actualizar el usuario. Intenta de nuevo.',
        })
      } else {
        setErrors({ form: 'No fue posible actualizar el usuario. Intenta de nuevo.' })
      }

      return null
    } finally {
      setIsSubmitting(false)
    }
  }

  return { updateUser, isSubmitting, errors }
}
