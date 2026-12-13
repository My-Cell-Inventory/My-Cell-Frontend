import { useCallback, useRef, useState } from 'react'
import { cancelManualLoad } from '../api/inventarioService'
import type { ManualLoadRecord } from '../types'

export function useAnularCarga() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const requestInProgress = useRef(false)

  const anular = useCallback(async (load: ManualLoadRecord, reason: string) => {
    if (requestInProgress.current) {
      throw new Error('La anulación ya está en curso.')
    }
    requestInProgress.current = true
    setIsSubmitting(true)
    try {
      return await cancelManualLoad(load, reason)
    } finally {
      requestInProgress.current = false
      setIsSubmitting(false)
    }
  }, [])

  return { anular, isSubmitting }
}
