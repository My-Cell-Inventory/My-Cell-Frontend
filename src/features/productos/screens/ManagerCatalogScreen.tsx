import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { routes } from '../../../shared/constants/routes'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useToast } from '../../../shared/ui/toast/useToast'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { findDemoAccountByDocument } from '../../identity/demo/demoCredentials'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { useCatalog } from '../hooks/useCatalog'

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

function normalizeText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
}

function CatalogSkeleton() {
  return (
    <div className="manager-catalog-skeleton" role="status" aria-label="Cargando catálogo">
      {Array.from({ length: 6 }, (_, index) => <span key={index} />)}
    </div>
  )
}

export function ManagerCatalogScreen() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const demoLocalId = user
    ? findDemoAccountByDocument(user.documentNumber)?.assignedStoreId
    : undefined
  const localId = user?.assignedStoreId ?? (isDemoAuthEnabled ? demoLocalId : undefined) ?? ''
  const { products, isLoading, error, reload } = useCatalog(localId)
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (error?.status !== 403) return
    showToast('No tienes permiso', 'error')
    navigate(routes.manager.root, { replace: true })
  }, [error, navigate, showToast])

  const visibleProducts = useMemo(() => {
    const query = normalizeText(search.trim())
    return products.filter((product) => normalizeText(product.name).includes(query))
  }, [products, search])

  if (!user || error?.status === 403) return null

  return (
    <section className="manager-catalog-page" aria-labelledby="manager-catalog-title">
      <header className="products-heading">
        <div>
          <h1 id="manager-catalog-title">Catálogo</h1>
          <p>Productos disponibles para registrar ventas.</p>
        </div>
      </header>

      <label className="manager-catalog-search">
        <span aria-hidden="true">⌕</span>
        <span className="sr-only">Buscar producto</span>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar producto por nombre…"
        />
      </label>

      {isLoading ? <CatalogSkeleton /> : error ? (
        <div className="manager-catalog-error" role="alert">
          <EmptyState message={error.message} />
          {error.status >= 500 && (
            <button className="button-secondary" type="button" onClick={() => void reload()}>
              Reintentar
            </button>
          )}
        </div>
      ) : products.length === 0 ? (
        <div className="manager-catalog-empty">
          <EmptyState message="Sin productos disponibles" />
        </div>
      ) : visibleProducts.length === 0 ? (
        <div className="manager-catalog-empty">
          <EmptyState message="No encontramos productos con ese nombre." />
        </div>
      ) : (
        <div className="manager-catalog-grid" aria-label="Catálogo de productos">
          {visibleProducts.map((product) => (
            <article className="manager-catalog-card" key={product.id}>
              <h2>{product.name}</h2>
              <strong>{formatCurrency(product.salePrice)}</strong>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
