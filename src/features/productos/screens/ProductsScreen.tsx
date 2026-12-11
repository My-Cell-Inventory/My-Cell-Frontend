import { useMemo, useState } from 'react'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useToast } from '../../../shared/ui/toast/useToast'
import { useLocalSelection } from '../../../shared/hooks/useLocalSelection'
import { recordDemoAuditEntry } from '../../users/api/usersService'
import {
  createCategory,
  createProduct,
  deleteCategory,
  ProductosServiceError,
  updateCategory,
  updateCategoryStatus,
  updateProduct,
  updateProductStatus,
} from '../api/productosService'
import { CategoryFormDialog } from '../components/CategoryFormDialog'
import { PendingProductCard } from '../components/PendingProductCard'
import { ProductFormDialog } from '../components/ProductFormDialog'
import { useProductos } from '../hooks/useProductos'
import type { ProductCategory, ProductFormValues, ProductRecord } from '../types'

type CatalogTab = 'catalog' | 'pending' | 'categories' | 'history'

function formatCurrency(value: number | null) {
  if (value === null) return 'Sin precio'
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

function getProductStock(product: ProductRecord, localId: string) {
  return localId === 'all' ? product.stockTotal : product.stockByLocal?.[localId]
}

function ProductsSkeleton({ loadingCategories = false }: { loadingCategories?: boolean }) {
  return (
    <div className="products-skeleton" role="status" aria-label={loadingCategories ? 'Cargando categorías' : 'Cargando productos'}>
      {Array.from({ length: 6 }, (_, rowIndex) => (
        <div className="products-skeleton-row" key={rowIndex}>
          {Array.from({ length: 7 }, (_, cellIndex) => (
            <span key={cellIndex} />
          ))}
        </div>
      ))}
    </div>
  )
}

export function ProductsScreen() {
  const { user: actor } = useAuth()
  const { showToast } = useToast()
  const { locals, selectedLocalId } = useLocalSelection()
  const selectedLocalName = locals.find((local) => local.id === selectedLocalId)?.name
  const { products, categories, history, isLoading, error, reload } = useProductos(selectedLocalId)
  const [tab, setTab] = useState<CatalogTab>('catalog')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selectedProduct, setSelectedProduct] = useState<ProductRecord>()
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [statusProduct, setStatusProduct] = useState<ProductRecord>()
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>()
  const [categoryToDelete, setCategoryToDelete] = useState<ProductCategory>()
  const [isCategoryFormOpen, setIsCategoryFormOpen] = useState(false)
  const [categorySaveError, setCategorySaveError] = useState<{
    message: string
    fields: Partial<Record<'name' | 'margin', string>>
  }>()
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<{
    message: string
    fields: Partial<Record<'name' | 'categoryId' | 'margin' | 'salePrice' | 'minimumStock' | 'warrantyDays', string>>
  }>()
  const isOwner = actor?.role === 'DUEÑO_PRINCIPAL' || actor?.role === 'DUEÑO_SECUNDARIO'
  const pendingCount = products.filter((product) => product.status === 'active' && product.salePrice === null).length

  const visibleProducts = useMemo(() => {
    const normalizedSearch = search.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
    return products.filter((product) => {
      const normalizedName = product.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
      if (normalizedSearch && !normalizedName.includes(normalizedSearch)) return false
      if (categoryFilter !== 'all' && product.categoryId !== categoryFilter) return false
      if (statusFilter === 'available' && (product.status !== 'active' || product.salePrice === null)) return false
      if (statusFilter === 'pending' && (product.status !== 'active' || product.salePrice !== null)) return false
      if (statusFilter === 'inactive' && product.status !== 'inactive') return false
      return true
    })
  }, [categoryFilter, products, search, statusFilter])

  if (!actor) return null

  const closeForm = () => {
    if (isSaving) return
    setIsFormOpen(false)
    setSelectedProduct(undefined)
    setSaveError(undefined)
  }

  const openForm = (product?: ProductRecord) => {
    setSelectedProduct(product)
    setSaveError(undefined)
    setIsFormOpen(true)
  }

  const saveProduct = async (values: ProductFormValues) => {
    setSaveError(undefined)
    setIsSaving(true)
    try {
      const saved = selectedProduct
        ? await updateProduct(selectedProduct, values)
        : await createProduct(values)
      await recordDemoAuditEntry({
        userName: actor.name,
        userRole: actor.role,
        store: 'Todos los locales',
        action: 'Productos',
        detail: `${selectedProduct ? 'Editó' : 'Creó'} el producto ${saved.name}${saved.salePrice === null ? ' como pendiente' : ''}`,
      })
      showToast(saved.salePrice === null ? `${saved.name} guardado como pendiente de completar` : 'Producto guardado', saved.salePrice === null ? 'error' : 'success')
      closeForm()
      await reload()
    } catch (requestError) {
      if (requestError instanceof ProductosServiceError && [400, 409].includes(requestError.status)) {
        setSaveError({
          message: requestError.status === 409
            ? 'Ya existe un producto con ese nombre.'
            : requestError.message,
          fields: requestError.fieldErrors,
        })
      } else {
        showToast(requestError instanceof ProductosServiceError
          ? requestError.message
          : 'No fue posible guardar el producto.', 'error')
      }
    } finally {
      setIsSaving(false)
    }
  }

  const toggleStatus = async () => {
    if (!statusProduct) return
    setIsSaving(true)
    try {
      const nextStatus = statusProduct.status === 'active' ? 'inactive' : 'active'
      const updated = await updateProductStatus(statusProduct, nextStatus)
      await recordDemoAuditEntry({
        userName: actor.name,
        userRole: actor.role,
        store: 'Todos los locales',
        action: 'Productos',
        detail: `${nextStatus === 'active' ? 'Reactivó' : 'Desactivó'} el producto ${updated.name}`,
      })
      showToast(nextStatus === 'active' ? 'Producto reactivado' : 'Producto desactivado', 'success')
      setStatusProduct(undefined)
      await reload()
    } catch (requestError) {
      showToast(requestError instanceof ProductosServiceError
        ? requestError.message
        : 'No fue posible actualizar el estado del producto.', 'error')
    } finally {
      setIsSaving(false)
    }
  }

  const completePendingProduct = async (
    product: ProductRecord,
    values: { categoryId: string; margin: number | null; salePrice: number | null },
  ) => {
    setIsSaving(true)
    try {
      const saved = await updateProduct(product, {
        name: product.name,
        categoryId: values.categoryId,
        margin: values.margin,
        salePrice: values.salePrice,
        minimumStock: product.minimumStock,
        warrantyDays: product.warrantyDays,
      })
      await recordDemoAuditEntry({
        userName: actor.name,
        userRole: actor.role,
        store: 'Todos los locales',
        action: 'Productos',
        detail: `Completó ${saved.name}: precio ${formatCurrency(saved.salePrice)}`,
      })
      showToast(`${saved.name} ya está disponible para la venta`, 'success')
      await reload()
      return undefined
    } catch (requestError) {
      if (requestError instanceof ProductosServiceError && [400, 409].includes(requestError.status)) {
        return requestError.message
      }
      showToast(requestError instanceof ProductosServiceError
        ? requestError.message
        : 'No fue posible completar el producto.', 'error')
      return undefined
    } finally {
      setIsSaving(false)
    }
  }

  const saveCategory = async (values: { name: string; defaultMargin: number }) => {
    setCategorySaveError(undefined)
    setIsSaving(true)
    try {
      if (selectedCategory) {
        await updateCategory(selectedCategory.id, values)
        showToast('Categoría actualizada', 'success')
      } else {
        await createCategory(values.name, values.defaultMargin)
        showToast('Categoría creada', 'success')
      }
      setIsCategoryFormOpen(false)
      setSelectedCategory(undefined)
      await reload()
    } catch (requestError) {
      if (requestError instanceof ProductosServiceError && [400, 409].includes(requestError.status)) {
        setCategorySaveError({
          message: requestError.message,
          fields: requestError.fieldErrors,
        })
      } else {
        showToast(requestError instanceof ProductosServiceError
          ? requestError.message
          : 'No fue posible guardar la categoría.', 'error')
      }
    } finally {
      setIsSaving(false)
    }
  }

  const toggleCategoryStatus = async (category: ProductCategory) => {
    setIsSaving(true)
    try {
      const nextStatus = category.status === 'active' ? 'inactive' : 'active'
      await updateCategoryStatus(category, nextStatus)
      showToast(nextStatus === 'active' ? 'Categoría reactivada' : 'Categoría desactivada', 'success')
      await reload()
    } catch (requestError) {
      showToast(requestError instanceof ProductosServiceError
        ? requestError.message
        : 'No fue posible actualizar el estado de la categoría.', 'error')
    } finally {
      setIsSaving(false)
    }
  }

  const removeCategory = async () => {
    if (!categoryToDelete) return
    const assignedCount = products.filter((product) => product.categoryId === categoryToDelete.id).length
    setIsSaving(true)
    try {
      await deleteCategory(categoryToDelete.id, assignedCount)
      showToast('Categoría eliminada', 'success')
      setCategoryToDelete(undefined)
      await reload()
    } catch (requestError) {
      showToast(requestError instanceof ProductosServiceError
        ? requestError.message
        : 'No fue posible eliminar la categoría.', 'error')
    } finally {
      setIsSaving(false)
    }
  }

  const productState = (product: ProductRecord) => {
    if (product.status === 'inactive') return { label: 'Inactivo', className: 'is-inactive' }
    if (product.salePrice === null) return { label: 'Pendiente', className: 'is-pending' }
    return { label: 'Disponible', className: 'is-active' }
  }

  return (
    <section className="products-page" aria-labelledby="products-title">
      <header className="products-heading">
        <div>
          <h1 id="products-title">Productos y precios</h1>
          <p>Cada producto se identifica por su nombre único. El costo viene de las entradas de mercancía.</p>
        </div>
        {isOwner && (
          <button className="button-primary" type="button" onClick={() => openForm()}>
            <span aria-hidden="true">＋</span> Nuevo producto
          </button>
        )}
      </header>

      <nav className="products-tabs" aria-label="Secciones del catálogo">
        <button className={tab === 'catalog' ? 'is-active' : ''} type="button" onClick={() => setTab('catalog')}>
          Catálogo <span>{products.length}</span>
        </button>
        {isOwner && (
          <button className={tab === 'pending' ? 'is-active' : ''} type="button" onClick={() => setTab('pending')}>
            Pendientes de completar <span>{pendingCount}</span>
          </button>
        )}
        {isOwner && (
          <button className={tab === 'categories' ? 'is-active' : ''} type="button" onClick={() => setTab('categories')}>
            Categorías <span>{categories.length}</span>
          </button>
        )}
        {isOwner && (
          <button className={tab === 'history' ? 'is-active' : ''} type="button" onClick={() => setTab('history')}>
            Historial de precios
          </button>
        )}
      </nav>

      {isLoading ? <ProductsSkeleton loadingCategories={tab === 'categories'} /> : error ? (
        <div className="products-empty-state">
          <p>{error}</p>
          <button className="button-secondary" type="button" onClick={() => void reload()}>Reintentar</button>
        </div>
      ) : tab === 'catalog' ? (
        <>
          <div className="products-toolbar">
            <div className="products-search">
              <span aria-hidden="true">⌕</span>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por nombre (ignora mayúsculas y tildes)…" />
            </div>
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} aria-label="Filtrar por categoría">
              <option value="all">Todas las categorías</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filtrar por estado">
              <option value="all">Todos los estados</option>
              <option value="available">Disponibles</option>
              <option value="pending">Pendientes</option>
              <option value="inactive">Inactivos</option>
            </select>
          </div>

          {visibleProducts.length === 0 ? (
            <div className="products-empty-state">
              <p>No encontramos productos con los filtros seleccionados.</p>
              {isOwner && <button className="button-primary" type="button" onClick={() => openForm()}>Registrar producto</button>}
            </div>
          ) : (
            <>
              <div className="products-table-wrap">
                <table className="products-table">
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th>Categoría</th>
                      <th>Costo prom.</th>
                      <th>Margen</th>
                      <th>Precio venta</th>
                      <th>{selectedLocalName ? `Stock · ${selectedLocalName}` : 'Stock total'}</th>
                      <th>Garantía</th>
                      <th>Estado</th>
                      {isOwner && <th aria-label="Acciones" />}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleProducts.map((product) => {
                      const state = productState(product)
                      const stock = getProductStock(product, selectedLocalId)
                      const isLowStock = product.status === 'active'
                        && stock !== undefined
                        && stock < product.minimumStock
                      return (
                        <tr key={product.id} className={product.status === 'inactive' ? 'is-inactive-row' : ''}>
                          <td><strong>{product.name}</strong></td>
                          <td>{product.categoryName || 'Sin categoría'}</td>
                          <td>{product.averageCost ? formatCurrency(product.averageCost) : '—'}</td>
                          <td>{product.margin === null ? '—' : `${product.margin} %`}</td>
                          <td className={product.salePrice === null ? 'is-pending-price' : ''}>{formatCurrency(product.salePrice)}</td>
                          <td>
                            <span
                              className={isLowStock ? 'product-stock-low' : undefined}
                              title={isLowStock ? `Bajo mínimo (mínimo ${product.minimumStock})` : undefined}
                            >
                              {stock ?? '—'}
                              {isLowStock && <span className="product-stock-low-indicator" aria-label="Stock bajo"> ↓</span>}
                            </span>
                          </td>
                          <td>{product.warrantyDays} días</td>
                          <td><span className={`product-status-badge ${state.className}`}>{state.label}</span></td>
                          {isOwner && (
                            <td>
                              <div className="products-row-actions">
                                <button className="button-secondary" type="button" onClick={() => openForm(product)}>Editar</button>
                                <button className="button-secondary" type="button" onClick={() => setStatusProduct(product)}>
                                  {product.status === 'active' ? 'Desactivar' : 'Reactivar'}
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="products-card-list">
                {visibleProducts.map((product) => {
                  const state = productState(product)
                  const stock = getProductStock(product, selectedLocalId)
                  const isLowStock = product.status === 'active'
                    && stock !== undefined
                    && stock < product.minimumStock
                  return (
                    <article className="product-card" key={product.id}>
                      <div className="product-card-header">
                        <div>
                          <h2>{product.name}</h2>
                          <p>{product.categoryName || 'Sin categoría'}</p>
                        </div>
                        <span className={`product-status-badge ${state.className}`}>{state.label}</span>
                      </div>
                      <dl>
                        <div><dt>Precio</dt><dd className={product.salePrice === null ? 'is-pending-price' : ''}>{formatCurrency(product.salePrice)}</dd></div>
                        <div>
                          <dt>{selectedLocalName ? `Stock · ${selectedLocalName}` : 'Stock total'}</dt>
                          <dd className={isLowStock ? 'product-stock-low' : undefined}>
                            {stock ?? '—'}
                            {isLowStock && <span className="product-stock-low-indicator" aria-label={`Bajo mínimo: ${product.minimumStock}`}> ↓</span>}
                          </dd>
                        </div>
                        <div><dt>Margen</dt><dd>{product.margin === null ? '—' : `${product.margin} %`}</dd></div>
                        <div><dt>Garantía</dt><dd>{product.warrantyDays} días</dd></div>
                      </dl>
                      {isOwner && (
                        <footer>
                          <button className="button-secondary" type="button" onClick={() => openForm(product)}>Editar</button>
                          <button className="button-secondary" type="button" onClick={() => setStatusProduct(product)}>
                            {product.status === 'active' ? 'Desactivar' : 'Reactivar'}
                          </button>
                        </footer>
                      )}
                    </article>
                  )
                })}
              </div>
            </>
          )}
        </>
      ) : tab === 'pending' ? (
        <>
          <div className="product-pending-info" role="note">
            <span aria-hidden="true">⌛</span>
            <p>
              Estos productos llegaron en una carga o se crearon a mano, pero <strong>aún no tienen precio</strong>.
              No se ofrecen en ventas ni aparecen en el catálogo del Encargado hasta que los completes.
            </p>
          </div>
          {pendingCount === 0 ? (
            <div className="products-empty-state">
              <p>No hay productos pendientes de completar. Todos los productos activos tienen precio.</p>
            </div>
          ) : (
            <div className="products-pending-grid">
              {products.filter((product) => product.status === 'active' && product.salePrice === null).map((product) => (
                <PendingProductCard
                  key={product.id}
                  product={product}
                  categories={categories.filter((category) => category.status === 'active')}
                  isSaving={isSaving}
                  onEdit={() => openForm(product)}
                  onComplete={(values) => completePendingProduct(product, values)}
                />
              ))}
            </div>
          )}
        </>
      ) : tab === 'categories' ? (
        <section className="products-category-section">
          <header className="products-category-heading">
            <div>
              <h2>Categorías de productos</h2>
              <p>Organiza tus productos y define el margen sugerido para cada categoría.</p>
            </div>
            <button
              className="button-primary"
              type="button"
              onClick={() => {
                setSelectedCategory(undefined)
                setCategorySaveError(undefined)
                setIsCategoryFormOpen(true)
              }}
            >
              <span aria-hidden="true">＋</span> Crear categoría
            </button>
          </header>
          {categories.length === 0 ? (
            <div className="products-empty-state">
              <p>Aún no hay categorías. Crea una para asignarla a tus productos.</p>
              <button
                className="button-primary"
                type="button"
                onClick={() => {
                  setSelectedCategory(undefined)
                  setCategorySaveError(undefined)
                  setIsCategoryFormOpen(true)
                }}
              >
                Crear categoría
              </button>
            </div>
          ) : (
            <>
              <div className="products-category-table-wrap">
                <table className="products-table">
                  <thead><tr><th>Categoría</th><th>Productos asignados</th><th>Margen por defecto</th><th>Estado</th><th>Acciones</th></tr></thead>
                  <tbody>
                    {categories.map((category) => {
                      const count = products.filter((product) => product.categoryId === category.id).length
                      return (
                        <tr className={category.status === 'inactive' ? 'is-inactive-row' : ''} key={category.id}>
                          <td><strong>{category.name}</strong></td>
                          <td>{count}</td>
                          <td>{category.defaultMargin} %</td>
                          <td>
                            <span className={`product-status-badge ${category.status === 'active' ? 'is-active' : 'is-inactive'}`}>
                              {category.status === 'active' ? 'Activa' : 'Inactiva'}
                            </span>
                          </td>
                          <td>
                            <div className="products-row-actions">
                              <button
                                className="button-secondary"
                                type="button"
                                onClick={() => {
                                  setSelectedCategory(category)
                                  setCategorySaveError(undefined)
                                  setIsCategoryFormOpen(true)
                                }}
                              >
                                Editar
                              </button>
                              <button
                                className="button-secondary"
                                type="button"
                                onClick={() => void toggleCategoryStatus(category)}
                                disabled={isSaving}
                              >
                                {category.status === 'active' ? 'Desactivar' : 'Reactivar'}
                              </button>
                              <button
                                className="button-secondary"
                                type="button"
                                onClick={() => setCategoryToDelete(category)}
                                disabled={count > 0 || isSaving}
                                title={count > 0 ? 'Reasigna primero los productos de esta categoría' : 'Eliminar categoría'}
                              >
                                Eliminar
                              </button>
                            </div>
                            {count > 0 && (
                              <small className="products-category-note">
                                Reasigna sus {count} {count === 1 ? 'producto' : 'productos'} antes de eliminarla.
                              </small>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="products-category-card-list">
                {categories.map((category) => {
                  const count = products.filter((product) => product.categoryId === category.id).length
                  return (
                    <article className="products-category-card" key={category.id}>
                      <div className="products-category-card-heading">
                        <div>
                          <h3>{category.name}</h3>
                          <p>{count} {count === 1 ? 'producto asignado' : 'productos asignados'}</p>
                        </div>
                        <span className={`product-status-badge ${category.status === 'active' ? 'is-active' : 'is-inactive'}`}>
                          {category.status === 'active' ? 'Activa' : 'Inactiva'}
                        </span>
                      </div>
                      <p className="products-category-margin">
                        Margen por defecto: <strong>{category.defaultMargin} %</strong>
                      </p>
                      <div className="products-row-actions">
                        <button
                          className="button-secondary"
                          type="button"
                          onClick={() => {
                            setSelectedCategory(category)
                            setCategorySaveError(undefined)
                            setIsCategoryFormOpen(true)
                          }}
                        >
                          Editar
                        </button>
                        <button
                          className="button-secondary"
                          type="button"
                          onClick={() => void toggleCategoryStatus(category)}
                          disabled={isSaving}
                        >
                          {category.status === 'active' ? 'Desactivar' : 'Reactivar'}
                        </button>
                        <button
                          className="button-secondary"
                          type="button"
                          onClick={() => setCategoryToDelete(category)}
                          disabled={count > 0 || isSaving}
                          title={count > 0 ? 'Reasigna primero los productos de esta categoría' : 'Eliminar categoría'}
                        >
                          Eliminar
                        </button>
                      </div>
                      {count > 0 && (
                        <small className="products-category-note">
                          Reasigna los productos antes de eliminarla.
                        </small>
                      )}
                    </article>
                  )
                })}
              </div>
            </>
          )}
        </section>
      ) : (
        <div className="products-history-table">
          {history.length === 0 ? (
            <div className="products-empty-state"><p>Aún no hay cambios de precio o margen registrados.</p></div>
          ) : (
            <table className="products-table">
              <thead><tr><th>Fecha</th><th>Usuario</th><th>Producto</th><th>Campo</th><th>Antes</th><th>Después</th></tr></thead>
              <tbody>
                {history.map((record) => (
                  <tr key={record.id}>
                    <td>{new Date(record.date).toLocaleString('es-CO')}</td>
                    <td>{record.userName}</td>
                    <td><strong>{record.productName}</strong></td>
                    <td>{record.field}</td>
                    <td>{typeof record.before === 'number' ? formatCurrency(record.before) : record.before ?? '—'}</td>
                    <td>{typeof record.after === 'number' ? formatCurrency(record.after) : record.after ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {isFormOpen && (
        <ProductFormDialog
          product={selectedProduct}
          categories={categories.filter((category) => (
            category.status === 'active' || category.id === selectedProduct?.categoryId
          ))}
          selectedLocalId={selectedLocalId}
          selectedLocalName={selectedLocalName}
          isSaving={isSaving}
          serverError={saveError?.message}
          serverErrors={saveError?.fields}
          onClearServerError={(field) => setSaveError((current) => current ? {
            ...current,
            fields: Object.fromEntries(Object.entries(current.fields).filter(([key]) => key !== field)),
          } : undefined)}
          onCancel={closeForm}
          onSubmit={(values) => void saveProduct(values)}
        />
      )}

      {isCategoryFormOpen && (
        <CategoryFormDialog
          category={selectedCategory}
          isSaving={isSaving}
          serverError={categorySaveError?.message}
          serverErrors={categorySaveError?.fields}
          onCancel={() => {
            if (isSaving) return
            setIsCategoryFormOpen(false)
            setSelectedCategory(undefined)
            setCategorySaveError(undefined)
          }}
          onSubmit={(values) => void saveCategory(values)}
        />
      )}

      {categoryToDelete && (
        <div className="users-dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isSaving) setCategoryToDelete(undefined)
        }}>
          <section className="users-dialog user-status-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="category-delete-title">
            <header className="users-dialog-header">
              <h2 id="category-delete-title">Eliminar categoría</h2>
              <button className="users-dialog-close" type="button" aria-label="Cerrar" onClick={() => setCategoryToDelete(undefined)} disabled={isSaving}>×</button>
            </header>
            <div className="users-dialog-form">
              <p className="users-dialog-intro">¿Eliminar la categoría «{categoryToDelete.name}»?</p>
              <footer className="users-dialog-actions">
                <button className="button-secondary" type="button" onClick={() => setCategoryToDelete(undefined)} disabled={isSaving}>Cancelar</button>
                <button className="button-danger" type="button" onClick={() => void removeCategory()} disabled={isSaving}>
                  {isSaving ? <><span className="spinner" aria-hidden="true" /> Eliminando…</> : 'Eliminar'}
                </button>
              </footer>
            </div>
          </section>
        </div>
      )}

      {statusProduct && (
        <div className="users-dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isSaving) setStatusProduct(undefined)
        }}>
          <section className="users-dialog user-status-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="product-status-title">
            <header className="users-dialog-header">
              <h2 id="product-status-title">{statusProduct.status === 'active' ? 'Desactivar producto' : 'Reactivar producto'}</h2>
              <button className="users-dialog-close" type="button" aria-label="Cerrar" onClick={() => setStatusProduct(undefined)} disabled={isSaving}>×</button>
            </header>
            <div className="users-dialog-form">
              <p className="users-dialog-intro">
                {statusProduct.status === 'active'
                  ? `¿Desactivar «${statusProduct.name}»? Dejará de estar disponible para venta y no aparecerá en el catálogo.`
                  : `¿Reactivar «${statusProduct.name}»? Volverá a estar disponible si tiene precio de venta.`}
              </p>
              <footer className="users-dialog-actions">
                <button className="button-secondary" type="button" onClick={() => setStatusProduct(undefined)} disabled={isSaving}>Cancelar</button>
                <button className={statusProduct.status === 'active' ? 'button-danger' : 'button-primary'} type="button" onClick={() => void toggleStatus()} disabled={isSaving}>
                  {isSaving ? <><span className="spinner" aria-hidden="true" /> Procesando…</> : statusProduct.status === 'active' ? 'Desactivar' : 'Reactivar'}
                </button>
              </footer>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}
