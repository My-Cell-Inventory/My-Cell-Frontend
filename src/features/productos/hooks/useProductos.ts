import { useCallback, useEffect, useState } from 'react'
import { listCategories, listPriceHistory, listProducts } from '../api/productosService'
import type { PriceHistoryRecord, ProductCategory, ProductRecord } from '../types'

export function useProductos() {
  const [products, setProducts] = useState<ProductRecord[]>([])
  const [categories, setCategories] = useState<ProductCategory[]>([])
  const [history, setHistory] = useState<PriceHistoryRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string>()

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError(undefined)
    try {
      const [nextProducts, nextCategories, nextHistory] = await Promise.all([
        listProducts(),
        listCategories(),
        listPriceHistory(),
      ])
      setProducts(nextProducts)
      setCategories(nextCategories)
      setHistory(nextHistory)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'No fue posible cargar el catálogo.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      listProducts(),
      listCategories(),
      listPriceHistory(),
    ]).then(([loadedProducts, loadedCategories, loadedHistory]) => {
      if (!active) return
      setProducts(loadedProducts)
      setCategories(loadedCategories)
      setHistory(loadedHistory)
    }).catch((requestError: unknown) => {
      if (active) {
        setError(requestError instanceof Error ? requestError.message : 'No fue posible cargar el catálogo.')
      }
    }).finally(() => {
      if (active) setIsLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  return { products, categories, history, isLoading, error, reload }
}
