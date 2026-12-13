import { useEffect, useState } from 'react'
import { listUpcomingPhysicalInventoryReminders } from '../../inventario-fisico/api/inventariosFisicosService'
import { PhysicalInventoryServiceError, type PhysicalInventoryReminder } from '../../inventario-fisico/types'

export function useInventoryReminder() {
  const [reminders, setReminders] = useState<PhysicalInventoryReminder[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    listUpcomingPhysicalInventoryReminders()
      .then((loadedReminders) => {
        if (active) setReminders(loadedReminders)
      })
      .catch((cause: unknown) => {
        if (!active) return
        setError(cause instanceof PhysicalInventoryServiceError
          ? cause.message
          : 'No fue posible cargar los próximos inventarios.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [reload])

  const retry = () => {
    setError('')
    setIsLoading(true)
    setReload((current) => current + 1)
  }

  return { reminders, isLoading, error, retry }
}
