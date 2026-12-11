import { useCallback, useEffect, useState } from 'react'
import { listCategories } from '../../productos/api/productosService'
import type { ProductCategory } from '../../productos/types'

export function useInventoryCategories() {
  const [categories, setCategories] = useState<ProductCategory[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      setCategories(await listCategories())
    } catch (requestError) {
      setError(requestError instanceof Error
        ? requestError.message
        : 'No fue posible cargar las categorías.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    listCategories().then((loadedCategories) => {
      if (active) setCategories(loadedCategories)
    }).catch((requestError: unknown) => {
      if (active) {
        setError(requestError instanceof Error
          ? requestError.message
          : 'No fue posible cargar las categorías.')
      }
    }).finally(() => {
      if (active) setIsLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  return { categories, isLoading, error, reload }
}
