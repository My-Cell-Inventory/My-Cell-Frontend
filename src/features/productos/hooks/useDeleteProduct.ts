import { useCallback, useRef, useState } from 'react'
import { deleteProduct } from '../api/productosService'
import type { ProductRecord } from '../types'

export function useDeleteProduct() {
  const [isDeleting, setIsDeleting] = useState(false)
  const requestInProgress = useRef(false)

  const removeProduct = useCallback(async (product: ProductRecord) => {
    if (requestInProgress.current) return
    requestInProgress.current = true
    setIsDeleting(true)
    try {
      await deleteProduct(product)
    } finally {
      requestInProgress.current = false
      setIsDeleting(false)
    }
  }, [])

  return { removeProduct, isDeleting }
}
