import { useCallback, useRef, useState } from 'react'
import { registerInitialInventory } from '../api/inventarioService'
import type { InitialInventoryRecord, InitialInventoryRequest } from '../types'

export function useInitialInventory() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const requestInProgress = useRef(false)

  const register = useCallback(async (request: InitialInventoryRequest): Promise<InitialInventoryRecord> => {
    if (requestInProgress.current) throw new Error('El inventario inicial ya se está registrando.')
    requestInProgress.current = true
    setIsSubmitting(true)
    try {
      return await registerInitialInventory(request)
    } finally {
      requestInProgress.current = false
      setIsSubmitting(false)
    }
  }, [])

  return { register, isSubmitting }
}
