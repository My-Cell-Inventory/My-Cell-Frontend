import { PendingProductCard } from '../components/PendingProductCard'
import { usePendingProducts } from '../hooks/usePendingProducts'
import type { ProductCategory, ProductRecord } from '../types'

interface PendingProductsScreenProps {
  localId: string
  categories: ProductCategory[]
  isSaving: boolean
  onEdit: (product: ProductRecord) => void
  onComplete: (
    product: ProductRecord,
    values: { categoryId: string; margin: number | null; salePrice: number | null },
  ) => Promise<string | undefined>
}

function PendingProductsSkeleton() {
  return (
    <div className="products-skeleton" role="status" aria-label="Cargando productos pendientes">
      {Array.from({ length: 4 }, (_, rowIndex) => (
        <div className="products-skeleton-row" key={rowIndex}>
          {Array.from({ length: 5 }, (_, cellIndex) => <span key={cellIndex} />)}
        </div>
      ))}
    </div>
  )
}

export function PendingProductsScreen({
  localId,
  categories,
  isSaving,
  onEdit,
  onComplete,
}: PendingProductsScreenProps) {
  const { products, isLoading, error, reload } = usePendingProducts(localId)

  return (
    <>
      <div className="product-pending-info" role="note">
        <span aria-hidden="true">⌛</span>
        <p>
          Estos productos llegaron en una carga o se crearon a mano, pero <strong>aún no tienen precio</strong>.
          No se ofrecen en ventas ni aparecen en el catálogo del Encargado hasta que los completes.
        </p>
      </div>

      {isLoading ? (
        <PendingProductsSkeleton />
      ) : error ? (
        <div className="products-empty-state" role="alert">
          <p>{error}</p>
          <button className="button-secondary" type="button" onClick={reload}>Reintentar</button>
        </div>
      ) : products.length === 0 ? (
        <div className="products-empty-state">
          <p>No hay productos pendientes.</p>
        </div>
      ) : (
        <div className="products-pending-grid">
          {products.map((product) => (
            <PendingProductCard
              key={product.id}
              product={product}
              categories={categories}
              isSaving={isSaving}
              onEdit={() => onEdit(product)}
              onComplete={(values) => onComplete(product, values)}
            />
          ))}
        </div>
      )}
    </>
  )
}
