import { useCallback, useEffect, useState } from 'react'
import { listCatalog, listProducts, ProductosServiceError } from '../../productos/api/productosService'
import type { SaleCatalogProduct } from '../types'
import { toOwnerSaleCatalogProduct } from '../types'

export function useSaleCatalog(localId: string, isOwner: boolean) {
  const [products, setProducts] = useState<SaleCatalogProduct[]>([])
  const [loadedLocalId, setLoadedLocalId] = useState('')
  const [error, setError] = useState('')
  const [reloadVersion, setReloadVersion] = useState(0)

  const reload = useCallback(() => {
    setError('')
    setLoadedLocalId('')
    setReloadVersion((version) => version + 1)
  }, [])

  useEffect(() => {
    let active = true
    if (!localId) return

    const loadProducts = async () => {
      try {
        if (isOwner) {
          const records = await listProducts(localId)
          if (active) {
            setProducts(records.flatMap((product) => {
              const saleProduct = toOwnerSaleCatalogProduct(product, localId)
              return saleProduct ? [saleProduct] : []
            }))
          }
        } else {
          const records = await listCatalog(localId)
          if (active) {
            setProducts(records.map((product) => ({
              id: product.id,
              name: product.name,
              salePrice: product.salePrice,
              warrantyDays: product.warrantyDays,
            })))
          }
        }
        if (active) setError('')
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof ProductosServiceError
            ? requestError.message
            : requestError instanceof Error
              ? requestError.message
              : 'No fue posible cargar los productos para la venta.')
        }
      } finally {
        if (active) setLoadedLocalId(localId)
      }
    }

    void loadProducts()
    return () => {
      active = false
    }
  }, [isOwner, localId, reloadVersion])

  return {
    products: localId ? products : [],
    isLoading: Boolean(localId) && loadedLocalId !== localId,
    error: localId ? error : '',
    reload,
  }
}
