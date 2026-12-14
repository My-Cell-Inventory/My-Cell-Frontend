import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useLocalSelection } from '../../../shared/hooks/useLocalSelection'
import { useToast } from '../../../shared/ui/toast/useToast'
import { useProductos } from '../../productos/hooks/useProductos'
import { getProductAverageCost } from '../../productos/api/productosService'
import type { ProductRecord } from '../../productos/types'
import { recordDemoAuditEntry } from '../../users/api/usersService'
import { CsvEntryForm } from '../components/CsvEntryForm'
import { AnularCargaModal } from '../components/AnularCargaModal'
import { InitialInventoryForm } from '../components/InitialInventoryForm'
import { ManualEntryForm } from '../components/ManualEntryForm'
import { KardexModal } from '../components/KardexModal'
import { useInventoryCategories } from '../hooks/useInventoryCategories'
import { useInitialInventory } from '../hooks/useInitialInventory'
import { useAnularCarga } from '../hooks/useAnularCarga'
import { useInventory } from '../hooks/useInventory'
import { useManualEntry } from '../hooks/useManualEntry'
import { useProveedores } from '../hooks/useProveedores'
import type { ManualEntryRequest, ManualLoadRecord } from '../types'

type InventoryTab = 'inventory' | 'register' | 'history'
type EntryMode = 'manual' | 'csv' | 'initial'

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value)
}

function formatDate(value: string) {
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-CO', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date)
}

function getLocalStock(product: ProductRecord, localId: string, localCount: number) {
  if (product.stockByLocal && product.stockByLocal[localId] !== undefined) {
    return product.stockByLocal[localId]
  }
  return localCount === 1 ? product.stockTotal : undefined
}

function InventorySkeleton() {
  return (
    <div className="inventory-skeleton" role="status" aria-label="Cargando inventario">
      <span /><span /><span /><span />
      <div>{Array.from({ length: 5 }, (_, index) => <i key={index} />)}</div>
    </div>
  )
}

export function ManualEntryScreen() {
  const [searchParams] = useSearchParams()
  const { user } = useAuth()
  const { showToast } = useToast()
  const {
    locals,
    selectedLocalId,
    isLoadingLocals,
    localsError,
    reloadLocals,
  } = useLocalSelection()
  const {
    products,
    isLoading: isLoadingProducts,
    error: productsError,
    reload: reloadProducts,
  } = useProductos('all', { includeCategories: false })
  const {
    suppliers,
    isLoading: isLoadingSuppliers,
    error: suppliersError,
    reload: reloadSuppliers,
  } = useProveedores()
  const {
    categories,
    isLoading: isLoadingCategories,
    error: categoriesError,
    reload: reloadCategories,
  } = useInventoryCategories()
  const {
    loads,
    register,
    updateLoad,
    isSubmitting,
    isLoadingLoads,
    loadsError,
    reloadLoads,
  } = useManualEntry()
  const { anular: anularCarga, isSubmitting: isCancellingLoad } = useAnularCarga()
  const { register: registerInitial, isSubmitting: isSubmittingInitial } = useInitialInventory()
  const [tab, setTab] = useState<InventoryTab>(() => (
    searchParams.get('tab') === 'register' ? 'register' : 'inventory'
  ))
  const [entryMode, setEntryMode] = useState<EntryMode>('manual')
  const [inventorySearch, setInventorySearch] = useState('')
  const [selectedLoad, setSelectedLoad] = useState<ManualLoadRecord>()
  const [selectedCancelLoad, setSelectedCancelLoad] = useState<ManualLoadRecord>()
  const [selectedKardexProduct, setSelectedKardexProduct] = useState<ProductRecord>()
  const {
    inventory,
    isLoading: isLoadingInventory,
    error: inventoryError,
    reload: reloadInventory,
  } = useInventory(selectedLocalId)

  if (!user) return null

  const isLoading = isLoadingProducts || isLoadingLocals || isLoadingInventory
  const hasCatalogError = Boolean(productsError || localsError || inventoryError)
  const inventoryLocals = selectedLocalId === 'all'
    ? locals
    : locals.filter((local) => local.id === selectedLocalId)
  const activeProducts = selectedLocalId === 'all'
    ? products.filter((product) => (
      product.status === 'active'
      && inventoryLocals.some((local) => (getLocalStock(product, local.id, locals.length) ?? 0) > 0)
    ))
    : inventory.map((item) => {
      const product = products.find((candidate) => candidate.id === item.productId)
      return {
        id: item.productId,
        name: item.name,
        categoryId: product?.categoryId ?? '',
        categoryName: product?.categoryName ?? '',
        averageCost: item.averageCost,
        margin: product?.margin ?? null,
        salePrice: product?.salePrice ?? null,
        minimumStock: product?.minimumStock ?? 0,
        warrantyDays: product?.warrantyDays ?? 0,
        stockTotal: item.stock,
        stockByLocal: { [selectedLocalId]: item.stock },
        status: 'active' as const,
        hasMovements: product?.hasMovements ?? item.stock > 0,
      }
    })
  const normalizedInventorySearch = inventorySearch
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase()
  const visibleInventoryProducts = activeProducts.filter((product) => {
    const searchableText = `${product.name} ${product.categoryName}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase()
    return searchableText.includes(normalizedInventorySearch)
  })
  const selectedLocal = locals.find((local) => local.id === selectedLocalId)
  const visibleLoads = selectedLocalId === 'all'
    ? loads
    : loads.filter((load) => (
      load.localId === selectedLocalId
      || load.localName === selectedLocal?.name
    ))
  const lowStockCount = activeProducts.reduce((count, product) => (
    count + inventoryLocals.filter((local) => {
      const stock = getLocalStock(product, local.id, locals.length)
      return stock !== undefined && stock < product.minimumStock
    }).length
  ), 0)
  const inventoryValue = activeProducts.reduce((total, product) => (
    total + inventoryLocals.reduce<number>((localTotal, local) => (
      localTotal
      + getProductAverageCost(product, local.id)
      * (getLocalStock(product, local.id, locals.length) ?? 0)
    ), 0)
  ), 0)
  const totalInventoryValue = selectedLocalId === 'all'
    ? inventoryValue
    : inventory.reduce((total, item) => total + item.totalValue, 0)
  const totalInventoryUnits = activeProducts.reduce((total, product) => (
    total + inventoryLocals.reduce<number>((localTotal, local) => (
      localTotal + (getLocalStock(product, local.id, locals.length) ?? 0)
    ), 0)
  ), 0)
  const inventoryValueByProduct = (product: ProductRecord) => (
    selectedLocalId === 'all'
      ? inventoryLocals.reduce<number>((total, local) => (
        total + getProductAverageCost(product, local.id)
        * (getLocalStock(product, local.id, locals.length) ?? 0)
      ), 0)
      : inventory.find((item) => item.productId === product.id)?.totalValue ?? 0
  )

  const submitEntry = (request: ManualEntryRequest) => register(request)
  const submitInitialInventory = (request: Parameters<typeof registerInitial>[0]) => registerInitial(request)

  const handleCancelLoad = async (load: ManualLoadRecord, reason: string) => {
    try {
      const cancelledLoad = await anularCarga(load, reason)
      updateLoad(cancelledLoad)
      showToast('Carga anulada', 'success')
      try {
        await recordDemoAuditEntry({
          userName: user.name,
          userRole: user.role,
          store: load.localName,
          action: 'Inventario',
          detail: `Anuló la carga ${load.documentNumber} de ${load.supplierName}. Motivo: ${reason}`,
        })
      } catch {
        showToast('Carga anulada, pero no se pudo actualizar la bitácora.', 'error')
      }
      setSelectedCancelLoad(undefined)
      void reloadProducts()
      void reloadInventory()
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'No fue posible anular la carga. Intenta de nuevo.',
        'error',
      )
    }
  }

  const openCancelLoad = (load: ManualLoadRecord) => {
    setSelectedLoad(undefined)
    setSelectedCancelLoad(load)
  }

  const handleRegistered = async (load: ManualLoadRecord) => {
    showToast('Carga registrada', 'success')
    setTab('history')
    try {
      await recordDemoAuditEntry({
        userName: user.name,
        userRole: user.role,
        store: load.localName,
        action: 'Inventario',
        detail: `Registró carga ${load.documentNumber} de ${load.supplierName}`,
      })
      await reloadProducts()
      await reloadInventory()
      await reloadLoads()
    } catch {
      showToast('Carga registrada, pero no se pudo actualizar el inventario mostrado.', 'error')
    }
  }

  const handleInitialInventoryRegistered = async (record: Awaited<ReturnType<typeof registerInitial>>) => {
    showToast('Inventario inicial registrado', 'success')
    setEntryMode('manual')
    setTab('inventory')
    try {
      await recordDemoAuditEntry({
        userName: user.name,
        userRole: user.role,
        store: record.localName,
        action: 'Inventario',
        detail: `Registró el inventario inicial de ${record.localName} con ${record.lines.length} productos`,
      })
      await reloadProducts()
      await reloadInventory()
    } catch {
      showToast('Inventario inicial registrado, pero no se pudo actualizar el inventario mostrado.', 'error')
    }
  }

  const retryDependencies = () => {
    void reloadProducts()
    void reloadLocals()
    void reloadInventory()
    void reloadSuppliers()
    void reloadCategories()
  }

  const renderInventory = () => {
    if (isLoading) return <InventorySkeleton />
    if (hasCatalogError) {
      return (
        <div className="inventory-empty-state" role="alert">
          <p>{inventoryError || productsError || localsError}</p>
          <button className="button-secondary" type="button" onClick={retryDependencies}>Reintentar</button>
        </div>
      )
    }
    if (!activeProducts.length) {
      return (
        <div className="inventory-empty-state">
          <p>Sin productos en inventario</p>
        </div>
      )
    }

    return (
      <>
        <div className="inventory-summary-grid">
          {inventoryLocals.map((local) => {
            const units = activeProducts.reduce((total, product) => (
              total + (getLocalStock(product, local.id, locals.length) ?? 0)
            ), 0)
            const value = activeProducts.reduce((total, product) => (
              total
              + getProductAverageCost(product, local.id)
              * (getLocalStock(product, local.id, locals.length) ?? 0)
            ), 0)
            const localValue = selectedLocalId === local.id
              ? totalInventoryValue
              : value
            return (
              <article className="inventory-summary-card" key={local.id}>
                <span>{local.name}</span>
                <strong>{formatCurrency(localValue)}</strong>
                <small>{units} unidades</small>
              </article>
            )
          })}
          <article className="inventory-summary-card is-total">
            <span>Valor total</span>
            <strong>{formatCurrency(totalInventoryValue)}</strong>
            <small>A costo promedio</small>
          </article>
          <article className="inventory-summary-card is-warning">
            <span>Bajo el mínimo</span>
            <strong>{lowStockCount}</strong>
            <small>producto-local</small>
          </article>
        </div>

        <section className="inventory-panel inventory-stock-panel">
          <header className="inventory-panel-heading inventory-stock-heading">
            <div>
              <h2>Stock por producto</h2>
              {selectedLocal && <p>Unidades disponibles en {selectedLocal.name}.</p>}
            </div>
            <label className="inventory-product-search">
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                value={inventorySearch}
                onChange={(event) => setInventorySearch(event.target.value)}
                placeholder="Buscar producto..."
                aria-label="Buscar producto por nombre o categoría"
              />
            </label>
          </header>
          {visibleInventoryProducts.length === 0 ? (
            <div className="inventory-empty-state">
              <p>No encontramos productos que coincidan con la búsqueda.</p>
              <button className="button-secondary" type="button" onClick={() => setInventorySearch('')}>
                Limpiar búsqueda
              </button>
            </div>
          ) : (
            <>
              <div className="inventory-table-wrap">
                <table className="inventory-table">
                  <thead>
                    <tr>
                      <th>Producto</th>
                      {inventoryLocals.map((local) => <th key={local.id}>{local.name}</th>)}
                      <th>Mínimo</th>
                      <th>Costo prom.</th>
                      <th>Precio venta</th>
                      <th>Margen</th>
                      <th>Garantía</th>
                      <th>Valor</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleInventoryProducts.map((product) => {
                      const stocks = inventoryLocals.map((local) => getLocalStock(product, local.id, locals.length))
                      const isLow = stocks.some((stock) => stock !== undefined && stock < product.minimumStock)
                      return (
                        <tr key={product.id}>
                          <td>
                            <strong>{product.name}</strong>
                            {product.categoryName && <small className="inventory-product-category">{product.categoryName}</small>}
                            {product.salePrice === null && <span className="inventory-pending-badge">Pendiente</span>}
                          </td>
                          {stocks.map((stock, index) => {
                            const local = inventoryLocals[index]
                            const localAverageCost = getProductAverageCost(product, local.id)
                            const localValue = (stock ?? 0) * localAverageCost
                            return (
                              <td
                                className={stock !== undefined && stock < product.minimumStock ? 'inventory-low-stock' : ''}
                                key={local.id}
                              >
                                {stock ?? '—'}
                                {stock !== undefined && (
                                  <small className="inventory-local-stock-value">
                                    Costo {formatCurrency(localAverageCost)} · Valor {formatCurrency(localValue)}
                                  </small>
                                )}
                              </td>
                            )
                          })}
                          <td>{product.minimumStock}</td>
                          <td>
                            {selectedLocalId === 'all'
                              ? 'Por local'
                              : getProductAverageCost(product, selectedLocalId) > 0
                                ? formatCurrency(getProductAverageCost(product, selectedLocalId))
                                : '—'}
                          </td>
                          <td>{product.salePrice === null ? 'Pendiente' : formatCurrency(product.salePrice)}</td>
                          <td>{product.margin === null ? '—' : `${product.margin} %`}</td>
                          <td>{product.warrantyDays} días</td>
                          <td>{formatCurrency(inventoryValueByProduct(product))}</td>
                          <td>
                            <span className={`inventory-stock-badge ${isLow ? 'is-low' : 'is-sufficient'}`}>
                              {isLow ? 'Bajo mínimo' : 'Suficiente'}
                            </span>
                          </td>
                          <td>
                            <button
                              className="button-secondary inventory-kardex-button"
                              type="button"
                              aria-label={`Ver kardex de ${product.name}`}
                              onClick={() => setSelectedKardexProduct(product)}
                            >
                              Ver kardex
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th>Total general</th>
                      {inventoryLocals.map((local) => (
                        <th key={local.id}>
                          {activeProducts.reduce((total, product) => (
                            total + (getLocalStock(product, local.id, locals.length) ?? 0)
                          ), 0)} unidades
                        </th>
                      ))}
                      <th colSpan={5}>—</th>
                      <th>{formatCurrency(totalInventoryValue)}</th>
                      <th />
                      <th />
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="inventory-product-cards">
                {visibleInventoryProducts.map((product) => {
                  const isLow = inventoryLocals.some((local) => {
                    const stock = getLocalStock(product, local.id, locals.length)
                    return stock !== undefined && stock < product.minimumStock
                  })
                  return (
                    <article className="inventory-product-card" key={product.id}>
                      <header>
                        <strong>{product.name}</strong>
                        <span className={`inventory-stock-badge ${isLow ? 'is-low' : 'is-sufficient'}`}>
                          {isLow ? 'Bajo mínimo' : 'Suficiente'}
                        </span>
                      </header>
                      {product.categoryName && <p className="inventory-product-category">{product.categoryName}</p>}
                      {product.salePrice === null && <span className="inventory-pending-badge">Pendiente</span>}
                      <dl>
                        {inventoryLocals.map((local) => {
                          const stock = getLocalStock(product, local.id, locals.length)
                          const localAverageCost = getProductAverageCost(product, local.id)
                          return (
                            <div key={local.id}>
                              <dt>{local.name}</dt>
                              <dd>
                                {stock ?? '—'}
                                {stock !== undefined && (
                                  <small className="inventory-local-stock-value">
                                    Costo {formatCurrency(localAverageCost)} · Valor {formatCurrency(stock * localAverageCost)}
                                  </small>
                                )}
                              </dd>
                            </div>
                          )
                        })}
                        <div><dt>Mínimo</dt><dd>{product.minimumStock}</dd></div>
                        <div>
                          <dt>Costo prom.</dt>
                          <dd>{selectedLocalId === 'all' ? 'Por local' : formatCurrency(getProductAverageCost(product, selectedLocalId))}</dd>
                        </div>
                        <div><dt>Precio venta</dt><dd>{product.salePrice === null ? 'Pendiente' : formatCurrency(product.salePrice)}</dd></div>
                        <div><dt>Margen</dt><dd>{product.margin === null ? '—' : `${product.margin} %`}</dd></div>
                        <div><dt>Garantía</dt><dd>{product.warrantyDays} días</dd></div>
                        <div><dt>Valor total</dt><dd>{formatCurrency(inventoryValueByProduct(product))}</dd></div>
                      </dl>
                      <button
                        className="button-secondary inventory-kardex-button"
                        type="button"
                        aria-label={`Ver kardex de ${product.name}`}
                        onClick={() => setSelectedKardexProduct(product)}
                      >
                        Ver kardex
                      </button>
                    </article>
                  )
                })}
              </div>
              <div className="inventory-mobile-total" aria-label="Totales del inventario">
                <span>{totalInventoryUnits} unidades en inventario</span>
                <strong>{formatCurrency(totalInventoryValue)}</strong>
              </div>
            </>
          )}
        </section>
      </>
    )
  }

  const renderHistory = () => (
    <section className="inventory-panel inventory-history-panel">
      <header className="inventory-panel-heading">
        <div>
          <h2>Historial de cargas</h2>
          <p>{selectedLocal ? `Cargas registradas en ${selectedLocal.name}.` : 'Cargas registradas en todos los locales.'}</p>
        </div>
        <span className="inventory-count-badge">{visibleLoads.length}</span>
      </header>
      {isLoadingLoads ? (
        <InventorySkeleton />
      ) : loadsError ? (
        <div className="inventory-empty-state" role="alert">
          <p>{loadsError}</p>
          <button className="button-secondary" type="button" onClick={() => void reloadLoads()}>Reintentar</button>
        </div>
      ) : visibleLoads.length === 0 ? (
        <div className="inventory-empty-state">
          <p>{selectedLocal ? `No hay cargas registradas en ${selectedLocal.name}.` : 'Aún no hay cargas registradas.'}</p>
          <button className="button-primary" type="button" onClick={() => setTab('register')}>Registrar carga</button>
        </div>
      ) : (
        <>
          <div className="inventory-table-wrap">
            <table className="inventory-table">
              <thead>
                <tr><th>Registro</th><th>Proveedor</th><th>Documento</th><th>Fecha del doc.</th><th>Local</th><th>Líneas</th><th>Total</th><th>Estado</th><th>Acciones</th></tr>
              </thead>
              <tbody>
                {visibleLoads.map((load) => (
                  <tr key={load.id}>
                    <td>{formatDate(load.createdAt)}</td>
                    <td>{load.supplierName}</td>
                    <td>{load.documentNumber || 'Sin número'}</td>
                    <td>{formatDate(load.documentDate)}</td>
                    <td>{load.localName}</td>
                    <td>{load.lines.length}</td>
                    <td>{formatCurrency(load.totalCost)}</td>
                    <td>
                      <span className={`inventory-load-status-badge ${load.status === 'cancelled' ? 'is-cancelled' : 'is-active'}`}>
                        {load.status === 'cancelled' ? 'Anulada' : 'Activa'}
                      </span>
                    </td>
                    <td>
                      <div className="inventory-load-actions">
                        <button className="button-secondary inventory-detail-button" type="button" onClick={() => setSelectedLoad(load)}>
                          Ver detalle
                        </button>
                        {load.status !== 'cancelled' && (
                          <button className="button-danger inventory-cancel-button" type="button" onClick={() => openCancelLoad(load)}>
                            Anular
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="inventory-load-cards">
            {visibleLoads.map((load) => (
              <article className="inventory-product-card" key={load.id}>
                <header><strong>{load.supplierName}</strong><span>{formatCurrency(load.totalCost)}</span></header>
                <dl>
                  <div><dt>Documento</dt><dd>{load.documentNumber || 'Sin número'}</dd></div>
                  <div><dt>Fecha del documento</dt><dd>{formatDate(load.documentDate)}</dd></div>
                  <div><dt>Local</dt><dd>{load.localName}</dd></div>
                  <div><dt>Líneas</dt><dd>{load.lines.length}</dd></div>
                  <div>
                    <dt>Estado</dt>
                    <dd>
                      <span className={`inventory-load-status-badge ${load.status === 'cancelled' ? 'is-cancelled' : 'is-active'}`}>
                        {load.status === 'cancelled' ? 'Anulada' : 'Activa'}
                      </span>
                    </dd>
                  </div>
                  {load.cancellationReason && (
                    <div><dt>Motivo de anulación</dt><dd>{load.cancellationReason}</dd></div>
                  )}
                </dl>
                <button className="button-secondary inventory-detail-button" type="button" onClick={() => setSelectedLoad(load)}>
                  Ver detalle
                </button>
                {load.status !== 'cancelled' && (
                  <button className="button-danger inventory-cancel-button" type="button" onClick={() => openCancelLoad(load)}>
                    Anular carga
                  </button>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  )

  return (
    <section className="products-page inventory-page" aria-labelledby="inventory-title">
      <header className="products-heading inventory-page-heading">
        <div>
          <h1 id="inventory-title">Cargas e inventario</h1>
          <p>El stock se calcula con las entradas y salidas registradas.</p>
        </div>
        <button className="button-primary" type="button" onClick={() => setTab('register')}>
          <span aria-hidden="true">↥</span> Nueva carga
        </button>
      </header>

      <nav className="products-tabs inventory-tabs" aria-label="Secciones de inventario">
        <button className={tab === 'inventory' ? 'is-active' : ''} type="button" onClick={() => setTab('inventory')}>
          Inventario por local
        </button>
        <button className={tab === 'register' ? 'is-active' : ''} type="button" onClick={() => setTab('register')}>
          Registrar carga
        </button>
        <button className={tab === 'history' ? 'is-active' : ''} type="button" onClick={() => setTab('history')}>
          Historial de cargas <span>{visibleLoads.length}</span>
        </button>
      </nav>

      {tab === 'inventory' && renderInventory()}
      {tab === 'history' && renderHistory()}
      {tab === 'register' && (
        isLoadingProducts || isLoadingLocals || isLoadingSuppliers || isLoadingCategories ? <InventorySkeleton /> : (
          productsError || localsError || suppliersError || categoriesError
            ? (
              <div className="inventory-empty-state" role="alert">
                <p>{productsError || localsError || suppliersError || categoriesError}</p>
                <button className="button-secondary" type="button" onClick={retryDependencies}>Reintentar</button>
              </div>
            )
            : (
              <>
                {entryMode === 'initial' ? (
                  <InitialInventoryForm
                    products={products}
                    locals={locals}
                    selectedLocalId={selectedLocalId}
                    isSubmitting={isSubmittingInitial}
                    onRegister={submitInitialInventory}
                    onRegistered={(record) => void handleInitialInventoryRegistered(record)}
                    onCancel={() => setTab('inventory')}
                    onSelectManual={() => setEntryMode('manual')}
                    onSelectCsv={() => setEntryMode('csv')}
                  />
                ) : entryMode === 'manual' ? (
                  <ManualEntryForm
                    suppliers={suppliers}
                    products={products.filter((product) => product.status === 'active')}
                    categories={categories}
                    locals={locals}
                    loads={loads}
                    selectedLocalId={selectedLocalId}
                    isSubmitting={isSubmitting}
                    onRegister={submitEntry}
                    onRegistered={(load) => void handleRegistered(load)}
                    onCancel={() => setTab('inventory')}
                    onSelectCsv={() => setEntryMode('csv')}
                    onSelectInitial={() => setEntryMode('initial')}
                  />
                ) : (
                  <CsvEntryForm
                    suppliers={suppliers}
                    products={products}
                    categories={categories}
                    locals={locals}
                    selectedLocalId={selectedLocalId}
                    loads={loads}
                    isSubmitting={isSubmitting}
                    onRegister={submitEntry}
                    onRegistered={(load) => void handleRegistered(load)}
                    onSelectManual={() => setEntryMode('manual')}
                    onSelectInitial={() => setEntryMode('initial')}
                  />
                )}
              </>
            )
        )
      )}
      {selectedLoad && (
        <div className="users-dialog-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedLoad(undefined)
        }}>
            <section className="users-dialog inventory-load-dialog" role="dialog" aria-modal="true" aria-labelledby="load-detail-title">
              <header className="users-dialog-header">
                <h2 id="load-detail-title">Detalle de carga</h2>
                <button className="users-dialog-close" type="button" aria-label="Cerrar detalle" onClick={() => setSelectedLoad(undefined)}>×</button>
              </header>
              <div className="inventory-load-detail-meta">
                <div><span>Proveedor</span><strong>{selectedLoad.supplierName}</strong></div>
                <div><span>Documento</span><strong>{selectedLoad.documentNumber || 'Sin número'}</strong></div>
                <div><span>Fecha del documento</span><strong>{formatDate(selectedLoad.documentDate)}</strong></div>
                <div><span>Fecha de registro</span><strong>{formatDate(selectedLoad.createdAt)}</strong></div>
                <div><span>Local</span><strong>{selectedLoad.localName}</strong></div>
                <div><span>Estado</span><strong>{selectedLoad.status === 'cancelled' ? 'Anulada' : 'Activa'}</strong></div>
                {selectedLoad.cancellationReason && (
                  <div><span>Motivo de anulación</span><strong>{selectedLoad.cancellationReason}</strong></div>
                )}
              </div>
              <div className="inventory-table-wrap">
                {selectedLoad.lines.length > 0 ? (
                  <table className="inventory-table">
                    <thead><tr><th>Producto</th><th>Categoría</th><th>Cantidad</th><th>Costo unitario</th><th>Subtotal</th></tr></thead>
                    <tbody>
                      {selectedLoad.lines.map((line, index) => (
                        <tr key={`${line.productId}-${index}`}>
                          <td>{line.productName}</td>
                          <td>{line.categoryName || 'Sin categoría'}</td>
                          <td>{line.quantity}</td>
                          <td>{formatCurrency(line.unitCost)}</td>
                          <td>{formatCurrency(line.quantity * line.unitCost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="form-error" role="status">
                    El listado no incluye el detalle de productos de esta carga.
                  </p>
                )}
              </div>
              <div className="inventory-load-detail-cards">
                {selectedLoad.lines.map((line, index) => (
                  <article className="inventory-product-card" key={`${line.productId}-${index}`}>
                    <strong>{line.productName}</strong>
                    <dl>
                      <div><dt>Categoría</dt><dd>{line.categoryName || 'Sin categoría'}</dd></div>
                      <div><dt>Cantidad</dt><dd>{line.quantity}</dd></div>
                      <div><dt>Costo unitario</dt><dd>{formatCurrency(line.unitCost)}</dd></div>
                      <div><dt>Subtotal</dt><dd>{formatCurrency(line.quantity * line.unitCost)}</dd></div>
                    </dl>
                  </article>
                ))}
              </div>
              <footer className="users-dialog-actions">
                <strong>Total: {formatCurrency(selectedLoad.totalCost)}</strong>
                {selectedLoad.status !== 'cancelled' && (
                  <button className="button-danger" type="button" onClick={() => openCancelLoad(selectedLoad)}>
                    Anular carga
                  </button>
                )}
                <button className="button-primary" type="button" onClick={() => setSelectedLoad(undefined)}>Cerrar</button>
              </footer>
            </section>
        </div>
      )}
      {selectedKardexProduct && (
        <KardexModal
          product={selectedKardexProduct}
          onClose={() => setSelectedKardexProduct(undefined)}
        />
      )}
      {selectedCancelLoad && (
        <AnularCargaModal
          load={selectedCancelLoad}
          isSubmitting={isCancellingLoad}
          onClose={() => setSelectedCancelLoad(undefined)}
          onConfirm={(load, reason) => void handleCancelLoad(load, reason)}
        />
      )}
    </section>
  )
}
