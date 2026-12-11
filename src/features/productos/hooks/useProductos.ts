import { useCallback, useEffect, useState } from 'react'
import { listCategories, listProducts } from '../api/productosService'
import type { ProductCategory, ProductRecord } from '../types'

export function useProductos(
  localId = 'all',
  options: { includeCategories?: boolean } = {},
) {
  const includeCategories = options.includeCategories ?? true
  const [products, setProducts] = useState<ProductRecord[]>([])
  const [categories, setCategories] = useState<ProductCategory[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadedLocalId, setLoadedLocalId] = useState<string>()
  const [error, setError] = useState<string>()

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError(undefined)
    try {
      const [nextProducts, nextCategories] = await Promise.all([
        listProducts(localId),
        includeCategories ? listCategories() : Promise.resolve([]),
      ])
      setProducts(nextProducts)
      setCategories(nextCategories)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'No fue posible cargar el catálogo.')
    } finally {
      setIsLoading(false)
    }
  }, [includeCategories, localId])

  useEffect(() => {
    let active = true
    Promise.all([
      listProducts(localId),
      includeCategories ? listCategories() : Promise.resolve([]),
    ]).then(([loadedProducts, loadedCategories]) => {
      if (!active) return
      setProducts(loadedProducts)
      setCategories(loadedCategories)
      setError(undefined)
    }).catch((requestError: unknown) => {
      if (active) {
        setError(requestError instanceof Error ? requestError.message : 'No fue posible cargar el catálogo.')
      }
    }).finally(() => {
      if (active) {
        setIsLoading(false)
        setLoadedLocalId(localId)
      }
    })
    return () => {
      active = false
    }
  }, [includeCategories, localId])

  return { products, categories, isLoading: isLoading || loadedLocalId !== localId, error, reload }
}
