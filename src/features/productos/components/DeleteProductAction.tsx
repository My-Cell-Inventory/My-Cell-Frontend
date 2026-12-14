import { useState } from 'react'
import { useToast } from '../../../shared/ui/toast/useToast'
import { ProductosServiceError } from '../api/productosService'
import { useDeleteProduct } from '../hooks/useDeleteProduct'
import type { ProductRecord } from '../types'

interface DeleteProductActionProps {
  product: ProductRecord
  onDeleted: (product: ProductRecord) => Promise<void>
  onDeactivate: (product: ProductRecord) => void
}

export function DeleteProductAction({
  product,
  onDeleted,
  onDeactivate,
}: DeleteProductActionProps) {
  const { showToast } = useToast()
  const { removeProduct, isDeleting } = useDeleteProduct()
  const [isOpen, setIsOpen] = useState(false)

  const confirmDelete = async () => {
    try {
      await removeProduct(product)
    } catch (error) {
      if (error instanceof ProductosServiceError && error.status === 409) {
        setIsOpen(false)
        showToast(
          'No se puede eliminar: tiene historial. Puedes desactivarlo.',
          'error',
          {
            label: 'Desactivar',
            onClick: () => onDeactivate(product),
          },
        )
        return
      }

      const message = error instanceof ProductosServiceError
        ? error.message
        : 'No fue posible eliminar el producto.'
      showToast(message, 'error', error instanceof ProductosServiceError && error.status >= 500
        ? { label: 'Reintentar', onClick: () => void confirmDelete() }
        : undefined)
      return
    }

    setIsOpen(false)
    showToast('Producto eliminado', 'success')
    try {
      await onDeleted(product)
    } catch {
      showToast('Producto eliminado, pero no fue posible actualizar la lista.', 'error')
    }
  }

  return (
    <>
      <button
        className="button-secondary"
        type="button"
        onClick={() => setIsOpen(true)}
        disabled={product.hasMovements}
        aria-label={`Eliminar ${product.name}`}
        title={product.hasMovements
          ? 'El producto tiene movimientos y solo se puede desactivar'
          : 'Eliminar producto'}
      >
        Eliminar
      </button>
      {isOpen && (
        <div
          className="users-dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isDeleting) setIsOpen(false)
          }}
        >
          <section
            className="users-dialog user-status-confirm-dialog product-delete-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`product-delete-title-${product.id}`}
          >
            <header className="users-dialog-header">
              <h2 id={`product-delete-title-${product.id}`}>Eliminar producto</h2>
              <button
                className="users-dialog-close"
                type="button"
                aria-label="Cerrar"
                onClick={() => setIsOpen(false)}
                disabled={isDeleting}
              >
                ×
              </button>
            </header>
            <div className="users-dialog-form">
              <p className="users-dialog-intro">
                ¿Eliminar «{product.name}»? Esta acción solo es posible si el producto no tiene movimientos.
              </p>
              <footer className="users-dialog-actions">
                <button
                  className="button-secondary"
                  type="button"
                  onClick={() => setIsOpen(false)}
                  disabled={isDeleting}
                >
                  Cancelar
                </button>
                <button
                  className="button-danger"
                  type="button"
                  onClick={() => void confirmDelete()}
                  disabled={isDeleting}
                >
                  {isDeleting
                    ? <><span className="spinner" aria-hidden="true" /> Eliminando…</>
                    : 'Eliminar'}
                </button>
              </footer>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
