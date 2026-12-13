import { useCallback, useEffect, useState } from 'react'
import { listCatalog, ProductosServiceError } from '../api/productosService'
import type { CatalogProduct } from '../types'

export function useCatalog(localId: string) {
  const [products, setProducts] = useState<CatalogProduct[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadedLocalId, setLoadedLocalId] = useState<string>()
  const [error, setError] = useState<ProductosServiceError>()

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError(undefined)
    try {
      setProducts(await listCatalog(localId))
    } catch (requestError) {
      setError(requestError instanceof ProductosServiceError
        ? requestError
        : new ProductosServiceError('No fue posible cargar el catálogo.', 500))
    } finally {
      setIsLoading(false)
      setLoadedLocalId(localId)
    }
  }, [localId])

  useEffect(() => {
    let active = true
    listCatalog(localId)
      .then((loadedProducts) => {
        if (active) {
          setProducts(loadedProducts)
          setError(undefined)
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof ProductosServiceError
            ? requestError
            : new ProductosServiceError('No fue posible cargar el catálogo.', 500))
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
          setLoadedLocalId(localId)
        }
      })
    return () => {
      active = false
    }
  }, [localId])

  return {
    products,
    isLoading: isLoading || loadedLocalId !== localId,
    error,
    reload,
  }
}
