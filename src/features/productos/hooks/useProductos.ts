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
  const [isLoadingProducts, setIsLoadingProducts] = useState(true)
  const [isLoadingCategories, setIsLoadingCategories] = useState(includeCategories)
  const [loadedLocalId, setLoadedLocalId] = useState<string>()
  const [productsError, setProductsError] = useState<string>()
  const [categoriesError, setCategoriesError] = useState<string>()

  const reloadProducts = useCallback(async () => {
    setIsLoadingProducts(true)
    setProductsError(undefined)
    try {
      setProducts(await listProducts(localId))
    } catch (requestError) {
      setProductsError(requestError instanceof Error ? requestError.message : 'No fue posible cargar el catálogo.')
    } finally {
      setIsLoadingProducts(false)
      setLoadedLocalId(localId)
    }
  }, [localId])

  const reloadCategories = useCallback(async () => {
    if (!includeCategories) return
    setIsLoadingCategories(true)
    setCategoriesError(undefined)
    try {
      setCategories(await listCategories())
    } catch (requestError) {
      setCategoriesError(requestError instanceof Error ? requestError.message : 'No fue posible cargar las categorías.')
    } finally {
      setIsLoadingCategories(false)
    }
  }, [includeCategories])

  const reload = useCallback(async () => {
    await Promise.all([reloadProducts(), reloadCategories()])
  }, [reloadCategories, reloadProducts])

  useEffect(() => {
    let active = true
    void listProducts(localId).then((loadedProducts) => {
      if (active) setProducts(loadedProducts)
    }).catch((requestError: unknown) => {
      if (active) {
        setProductsError(requestError instanceof Error ? requestError.message : 'No fue posible cargar el catálogo.')
      }
    }).finally(() => {
      if (active) {
        setIsLoadingProducts(false)
        setLoadedLocalId(localId)
      }
    })

    if (includeCategories) {
      void listCategories().then((loadedCategories) => {
        if (active) setCategories(loadedCategories)
      }).catch((requestError: unknown) => {
        if (active) {
          setCategoriesError(requestError instanceof Error ? requestError.message : 'No fue posible cargar las categorías.')
        }
      }).finally(() => {
        if (active) setIsLoadingCategories(false)
      })
    } else {
      void Promise.resolve().then(() => {
        if (active) {
          setCategories([])
          setCategoriesError(undefined)
          setIsLoadingCategories(false)
        }
      })
    }
    return () => {
      active = false
    }
  }, [includeCategories, localId])

  return {
    products,
    categories,
    isLoading: isLoadingProducts || isLoadingCategories || loadedLocalId !== localId,
    isLoadingProducts,
    isLoadingCategories,
    error: productsError,
    categoriesError,
    reload,
    reloadProducts,
    reloadCategories,
  }
}
