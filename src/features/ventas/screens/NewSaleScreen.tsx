import { useCallback, useEffect, useMemo, useState } from 'react'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { findDemoAccountByDocument } from '../../identity/demo/demoCredentials'
import { listLocals, listSellers } from '../../locales/api/localesService'
import type { LocalRecord, SellerRecord } from '../../locales/types'
import { useAuth } from '../../../shared/hooks/useAuth'
import { EmptyState } from '../../../shared/layout/EmptyState'
import { useToast } from '../../../shared/ui/toast/useToast'
import { createDemoSystemNotification } from '../../../shared/notifications/notificationsService'
import { useNotifications } from '../../../shared/notifications/useNotifications'
import { recordDemoAuditEntry } from '../../users/api/usersService'
import { listProducts } from '../../productos/api/productosService'
import { listPaymentMethods, VentasServiceError } from '../api/ventasService'
import { useNewSale } from '../hooks/useNewSale'
import { useSaleCatalog } from '../hooks/useSaleCatalog'
import type {
  PaymentMethodRecord,
  SaleCatalogProduct,
  SaleRequest,
} from '../types'

interface CartLine {
  product: SaleCatalogProduct
  quantity: number
}

interface SaleReceipt {
  saleNumber: string
  total: number
  localName: string
  paymentMethodName: string
  sellerName: string | null
  createdAt: Date
  lines: CartLine[]
}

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

function formatDate(value: Date) {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(value)
}

function SalesProductSkeleton() {
  return (
    <div className="sales-product-skeleton" role="status" aria-label="Cargando productos">
      {Array.from({ length: 5 }, (_, index) => <span key={index} />)}
    </div>
  )
}

export function NewSaleScreen() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const { reload: reloadNotifications } = useNotifications()
  const isOwner = user?.role !== 'ENCARGADO'
  const demoAccount = user && isDemoAuthEnabled
    ? findDemoAccountByDocument(user.documentNumber)
    : undefined
  const assignedLocalId = user?.assignedStoreId ?? demoAccount?.assignedStoreId ?? ''
  const assignedLocalName = user?.assignedStore ?? demoAccount?.assignedStore ?? 'Local asignado'
  const [localId, setLocalId] = useState(isOwner ? '' : assignedLocalId)
  const [locals, setLocals] = useState<LocalRecord[]>([])
  const [sellers, setSellers] = useState<SellerRecord[]>([])
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodRecord[]>([])
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState('')
  const [selectedSellerId, setSelectedSellerId] = useState('')
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])
  const [receipt, setReceipt] = useState<SaleReceipt | null>(null)
  const [loadedSellersLocalId, setLoadedSellersLocalId] = useState('')
  const [sellerReloadVersion, setSellerReloadVersion] = useState(0)
  const [localsError, setLocalsError] = useState('')
  const [sellersError, setSellersError] = useState('')
  const [paymentsError, setPaymentsError] = useState('')
  const [isLoadingLocals, setIsLoadingLocals] = useState(isOwner)
  const [isLoadingPayments, setIsLoadingPayments] = useState(true)
  const [cartError, setCartError] = useState('')
  const { products, isLoading: isLoadingProducts, error: productsError, reload: reloadProducts } =
    useSaleCatalog(localId, isOwner)
  const { submit, isSubmitting, error: submitError, fieldErrors, clearErrors } = useNewSale()

  const reloadLocals = useCallback(async () => {
    if (!isOwner) return
    setIsLoadingLocals(true)
    setLocalsError('')
    try {
      const records = await listLocals()
      setLocals(records.filter((local) => local.status === 'active'))
    } catch (error) {
      setLocalsError(error instanceof Error
        ? error.message
        : 'No fue posible cargar los locales.')
    } finally {
      setIsLoadingLocals(false)
    }
  }, [isOwner])

  const reloadPaymentMethods = useCallback(async () => {
    setIsLoadingPayments(true)
    setPaymentsError('')
    try {
      const methods = await listPaymentMethods()
      setPaymentMethods(methods)
      setSelectedPaymentMethodId((current) => (
        methods.some((method) => method.id === current)
          ? current
          : methods.find((method) => method.name === 'Efectivo')?.id ?? ''
      ))
    } catch (error) {
      setPaymentsError(error instanceof VentasServiceError
        ? error.message
        : 'No fue posible cargar las formas de pago.')
    } finally {
      setIsLoadingPayments(false)
    }
  }, [])

  useEffect(() => {
    if (!isOwner) return
    let active = true
    listLocals()
      .then((records) => {
        if (active) setLocals(records.filter((local) => local.status === 'active'))
      })
      .catch((error: unknown) => {
        if (active) {
          setLocalsError(error instanceof Error
            ? error.message
            : 'No fue posible cargar los locales.')
        }
      })
      .finally(() => {
        if (active) setIsLoadingLocals(false)
      })
    return () => {
      active = false
    }
  }, [isOwner])

  useEffect(() => {
    let active = true
    listPaymentMethods()
      .then((methods) => {
        if (!active) return
        setPaymentMethods(methods)
        setSelectedPaymentMethodId((current) => (
          methods.some((method) => method.id === current)
            ? current
            : methods.find((method) => method.name === 'Efectivo')?.id ?? ''
        ))
      })
      .catch((error: unknown) => {
        if (active) {
          setPaymentsError(error instanceof VentasServiceError
            ? error.message
            : 'No fue posible cargar las formas de pago.')
        }
      })
      .finally(() => {
        if (active) setIsLoadingPayments(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    if (!localId) {
      return
    }

    listSellers(localId)
      .then((records) => {
        if (active) {
          setSellers(records.filter((seller) => seller.status === 'active'))
          setSelectedSellerId('')
          setSellersError('')
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setSellersError(error instanceof Error
            ? error.message
            : 'No fue posible cargar los vendedores.')
        }
      })
      .finally(() => {
        if (active) setLoadedSellersLocalId(localId)
      })
    return () => {
      active = false
    }
  }, [localId, sellerReloadVersion])

  const selectedLocal = locals.find((local) => local.id === localId)
  const selectedSeller = sellers.find((seller) => seller.id === selectedSellerId)
  const selectedPaymentMethod = paymentMethods.find(
    (method) => method.id === selectedPaymentMethodId,
  )
  const isLoadingSellers = Boolean(localId) && loadedSellersLocalId !== localId
  const total = useMemo(
    () => cart.reduce((sum, line) => sum + line.product.salePrice * line.quantity, 0),
    [cart],
  )
  const visibleProducts = useMemo(() => {
    const query = normalizeText(search.trim())
    return products.filter((product) => normalizeText(product.name).includes(query))
  }, [products, search])

  if (!user) return null

  const addProduct = (product: SaleCatalogProduct) => {
    setCartError('')
    clearErrors()
    const existing = cart.find((line) => line.product.id === product.id)
    if (existing && product.stock !== undefined && existing.quantity >= product.stock) {
      setCartError(`No hay más unidades disponibles de ${product.name}.`)
      return
    }
    setCart((current) => {
      if (existing) {
        return current.map((line) => line.product.id === product.id
          ? { ...line, quantity: line.quantity + 1 }
          : line)
      }
      return [...current, { product, quantity: 1 }]
    })
  }

  const changeQuantity = (productId: string, delta: number) => {
    setCartError('')
    clearErrors()
    const existing = cart.find((line) => line.product.id === productId)
    if (
      existing
      && delta > 0
      && existing.product.stock !== undefined
      && existing.quantity + delta > existing.product.stock
    ) {
      setCartError(`No hay más unidades disponibles de ${existing.product.name}.`)
      return
    }
    setCart((current) => current.flatMap((line) => {
      if (line.product.id !== productId) return [line]
      const quantity = line.quantity + delta
      if (quantity <= 0) return []
      return [{ ...line, quantity }]
    }))
  }

  const handleLocalChange = (nextLocalId: string) => {
    setLocalId(nextLocalId)
    setCart([])
    setCartError('')
    setSellers([])
    setSelectedSellerId('')
    setLoadedSellersLocalId('')
    setSellersError('')
    clearErrors()
  }

  const reloadSellers = () => {
    setSellersError('')
    setLoadedSellersLocalId('')
    setSellerReloadVersion((version) => version + 1)
  }

  const handleRegisterSale = async () => {
    if (cart.length === 0) return
    const request: SaleRequest = {
      localId,
      paymentMethodId: selectedPaymentMethodId,
      ...(selectedSellerId ? { sellerId: selectedSellerId } : {}),
      lines: cart.map((line) => ({
        productId: line.product.id,
        quantity: line.quantity,
      })),
    }
    const result = await submit(request, {
      localName: isOwner ? selectedLocal?.name ?? '' : assignedLocalName,
      paymentMethodName: selectedPaymentMethod?.name ?? '',
      sellerName: selectedSeller?.name ?? null,
      lines: cart.map((line) => ({
        productId: line.product.id,
        productName: line.product.name,
        quantity: line.quantity,
        unitPrice: line.product.salePrice,
        ...(line.product.warrantyDays !== undefined
          ? { warrantyDays: line.product.warrantyDays }
          : {}),
      })),
    })
    if (!result || !selectedPaymentMethod) return
    try {
      await recordDemoAuditEntry({
        userName: user.name,
        userRole: user.role,
        store: isOwner ? selectedLocal?.name ?? '' : assignedLocalName,
        action: 'Venta',
        detail: `Registró la venta #${result.saleNumber} por $${result.total.toLocaleString('es-CO')}`,
      })
    } catch {
      showToast('Venta registrada, pero no se pudo actualizar la bitácora.', 'error')
    }
    try {
      if (isDemoAuthEnabled) {
        const currentProducts = await listProducts(localId)
        const localName = isOwner ? selectedLocal?.name ?? '' : assignedLocalName
        for (const line of cart) {
          const currentProduct = currentProducts.find((product) => product.id === line.product.id)
          if (!currentProduct) continue
          const unitCost = currentProduct.averageCostByLocal?.[localId] ?? currentProduct.averageCost
          if (line.product.salePrice < unitCost) {
            createDemoSystemNotification({
              type: 'venta_bajo_costo',
              message: `Venta #${result.saleNumber} registrada por debajo del costo: ${line.product.name} (${localName})`,
              store: localName,
              storeId: localId,
            })
          }
          const stockAfter = currentProduct.stockByLocal?.[localId] ?? 0
          if (stockAfter < currentProduct.minimumStock) {
            createDemoSystemNotification({
              type: 'stock',
              message: `Stock bajo: ${line.product.name} (${localName})`,
              store: localName,
              storeId: localId,
            })
          }
        }
      }
      await reloadNotifications()
    } catch {
      showToast('Venta registrada, pero no se pudo actualizar las notificaciones.', 'error')
    }

    const receiptData: SaleReceipt = {
      saleNumber: result.saleNumber,
      total: result.total,
      localName: isOwner ? selectedLocal?.name ?? '' : assignedLocalName,
      paymentMethodName: selectedPaymentMethod.name,
      sellerName: selectedSeller?.name ?? null,
      createdAt: new Date(),
      lines: cart.map((line) => ({ ...line })),
    }
    setCart([])
    setSelectedSellerId('')
    setCartError('')
    void reloadProducts()
    setReceipt(receiptData)
    showToast(`Venta registrada N.º ${result.saleNumber}`, 'success')
  }

  return (
    <section className="sales-page" aria-labelledby="sales-page-title">
      <header className="sales-page-heading">
        <div>
          <h1 id="sales-page-title">Ventas</h1>
          <p>Registra una venta y descuenta los productos del inventario del local.</p>
        </div>
      </header>

      <div className="sales-workspace">
        <section className="sales-product-panel" aria-label="Productos disponibles">
          <label className="sales-search">
            <span aria-hidden="true">⌕</span>
            <span className="sr-only">Buscar producto</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar producto disponible para venta…"
            />
          </label>
          <p className="sales-catalog-note">Los productos pendientes de precio no aparecen.</p>

          {!localId ? (
            <div className="sales-products-message">
              <EmptyState message="Selecciona el local donde se realizó la venta." />
            </div>
          ) : isLoadingProducts ? (
            <SalesProductSkeleton />
          ) : productsError ? (
            <div className="sales-products-message" role="alert">
              <EmptyState message={productsError} />
              <button className="button-secondary" type="button" onClick={() => void reloadProducts()}>
                Reintentar
              </button>
            </div>
          ) : products.length === 0 ? (
            <div className="sales-products-message">
              <EmptyState message="No hay productos disponibles para vender en este local." />
            </div>
          ) : visibleProducts.length === 0 ? (
            <div className="sales-products-message">
              <EmptyState message="No encontramos productos con ese nombre." />
            </div>
          ) : (
            <div className="sales-product-list">
              {visibleProducts.map((product) => (
                <article className="sales-product-row" key={product.id}>
                  <span className="sales-product-icon" aria-hidden="true">▣</span>
                  <div className="sales-product-info">
                    <strong>{product.name}</strong>
                    {isOwner && (
                      <small>
                        {product.categoryName || 'Producto'}
                        {product.stock !== undefined
                          ? ` · Disponible en ${selectedLocal?.name ?? 'el local'}: ${product.stock}`
                          : ''}
                      </small>
                    )}
                  </div>
                  <strong className="sales-product-price">{formatCurrency(product.salePrice)}</strong>
                  <button
                    className="sales-add-product"
                    type="button"
                    onClick={() => addProduct(product)}
                    disabled={isSubmitting}
                    aria-label={`Agregar ${product.name}`}
                  >
                    +
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        <aside className="sales-cart-panel" aria-label="Venta en curso">
          <header className="sales-cart-heading">
            <h2><span aria-hidden="true">🛒</span> Venta en curso</h2>
            {cart.length > 0 && (
              <button
                type="button"
                className="sales-clear-cart"
                disabled={isSubmitting}
                onClick={() => {
                  setCart([])
                  setCartError('')
                  clearErrors()
                }}
              >
                Vaciar
              </button>
            )}
          </header>

          <div
            className="sales-cart-lines"
            aria-invalid={Boolean(fieldErrors.lines)}
          >
            {cart.length === 0 ? (
              <div className="sales-cart-empty">
                <span aria-hidden="true">♧</span>
                <p>Agrega productos desde la lista</p>
              </div>
            ) : cart.map((line) => (
              <article className="sales-cart-line" key={line.product.id}>
                <div className="sales-cart-product">
                  <strong>{line.product.name}</strong>
                  <small>
                    {formatCurrency(line.product.salePrice)} c/u
                    {line.product.warrantyDays
                      ? ` · garantía ${line.product.warrantyDays} días`
                      : ''}
                  </small>
                </div>
                <div className="sales-quantity-control" aria-label={`Cantidad de ${line.product.name}`}>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => changeQuantity(line.product.id, -1)}
                    aria-label={`Quitar una unidad de ${line.product.name}`}
                  >
                    −
                  </button>
                  <span aria-live="polite">{line.quantity}</span>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => changeQuantity(line.product.id, 1)}
                    aria-label={`Agregar una unidad de ${line.product.name}`}
                  >
                    +
                  </button>
                </div>
                <strong className="sales-line-total">
                  {formatCurrency(line.product.salePrice * line.quantity)}
                </strong>
              </article>
            ))}
          </div>

          <div className="sales-cart-form">
            {isOwner && (
              <div className="sales-field">
                <label htmlFor="sale-local">Local de la venta</label>
                <select
                  id="sale-local"
                  value={localId}
                  onChange={(event) => handleLocalChange(event.target.value)}
                  disabled={isLoadingLocals || isSubmitting}
                  aria-invalid={Boolean(fieldErrors.localId)}
                  aria-describedby={fieldErrors.localId ? 'sale-local-error' : undefined}
                >
                  <option value="">Selecciona un local</option>
                  {locals.map((local) => <option key={local.id} value={local.id}>{local.name}</option>)}
                </select>
                {fieldErrors.localId && <small id="sale-local-error" className="form-error">{fieldErrors.localId}</small>}
                {localsError && (
                  <div className="sales-inline-error" role="alert">
                    <span>{localsError}</span>
                    <button type="button" onClick={() => void reloadLocals()}>Reintentar</button>
                  </div>
                )}
              </div>
            )}

            {isOwner && isLoadingLocals && (
              <p className="sales-muted" role="status">Cargando locales…</p>
            )}

            <div className="sales-field">
              <label htmlFor="sale-seller">Vendedor (opcional)</label>
              <select
                id="sale-seller"
                value={selectedSellerId}
                onChange={(event) => setSelectedSellerId(event.target.value)}
                disabled={!localId || isLoadingSellers || sellersError !== '' || isSubmitting}
                aria-invalid={Boolean(fieldErrors.sellerId)}
                aria-describedby={fieldErrors.sellerId ? 'sale-seller-error' : undefined}
              >
                <option value="">Sin vendedor</option>
                {sellers.map((seller) => <option key={seller.id} value={seller.id}>{seller.name}</option>)}
              </select>
              {fieldErrors.sellerId && <small id="sale-seller-error" className="form-error">{fieldErrors.sellerId}</small>}
              <small>Solo aparecen los vendedores activos del local.</small>
              {sellersError && (
                <div className="sales-inline-error" role="alert">
                  <span>{sellersError}</span>
                  <button type="button" onClick={reloadSellers}>Reintentar</button>
                </div>
              )}
            </div>

            <fieldset
              className="sales-payment-fieldset"
              aria-invalid={Boolean(fieldErrors.paymentMethodId)}
            >
              <legend>Forma de pago</legend>
              {paymentsError ? (
                <div className="sales-inline-error" role="alert">
                  <span>{paymentsError}</span>
                  <button type="button" onClick={() => void reloadPaymentMethods()}>Reintentar</button>
                </div>
              ) : (
                <div className="sales-payment-options">
                  {paymentMethods.map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      className={selectedPaymentMethodId === method.id ? 'is-selected' : ''}
                      onClick={() => {
                        setSelectedPaymentMethodId(method.id)
                        clearErrors()
                      }}
                      disabled={isLoadingPayments || isSubmitting}
                      aria-pressed={selectedPaymentMethodId === method.id}
                    >
                      <span aria-hidden="true">{method.name === 'Efectivo' ? '▣' : '▤'}</span>
                      {method.name}
                      {selectedPaymentMethodId === method.id && <span aria-hidden="true">✓</span>}
                    </button>
                  ))}
                </div>
              )}
              {isLoadingPayments && <small role="status">Cargando formas de pago…</small>}
              {fieldErrors.paymentMethodId && (
                <small className="form-error">{fieldErrors.paymentMethodId}</small>
              )}
            </fieldset>

            {cartError && <p className="form-error" role="alert">{cartError}</p>}
            {fieldErrors.lines && <p className="form-error" role="alert">{fieldErrors.lines}</p>}
            {submitError && <p className="form-error" role="alert">{submitError}</p>}

            <div className="sales-total">
              <span>Total a cobrar</span>
              <strong>{formatCurrency(total)}</strong>
            </div>
            <button
              className="button-primary sales-submit-button"
              type="button"
              onClick={() => void handleRegisterSale()}
              disabled={
                cart.length === 0
                || !localId
                || !selectedPaymentMethodId
                || isSubmitting
                || isLoadingPayments
                || (isOwner && (!selectedLocal || isLoadingLocals))
              }
            >
              {isSubmitting
                ? <><span className="spinner" aria-hidden="true" /> Registrando…</>
                : <><span aria-hidden="true">✓</span> Registrar venta</>}
            </button>
          </div>
        </aside>
      </div>

      {receipt && (
        <div className="sales-receipt-backdrop">
          <section
            className="sales-receipt-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sales-receipt-title"
          >
            <header className="sales-receipt-heading">
              <h2 id="sales-receipt-title">Venta registrada</h2>
              <button
                type="button"
                aria-label="Cerrar recibo"
                onClick={() => setReceipt(null)}
              >
                ×
              </button>
            </header>
            <div className="sales-receipt-content">
              <div className="sales-receipt-success" aria-hidden="true">✓</div>
              <div className="sales-receipt-card">
                <div className="sales-receipt-meta">
                  <div>
                    <small>Recibo de venta</small>
                    <strong>#{receipt.saleNumber}</strong>
                  </div>
                  <div>
                    <span>{receipt.localName}</span>
                    <time>{formatDate(receipt.createdAt)}</time>
                  </div>
                </div>
                <div className="sales-receipt-items">
                  {receipt.lines.map((line) => (
                    <div className="sales-receipt-item" key={line.product.id}>
                      <div>
                        <strong>{line.quantity} × {line.product.name}</strong>
                        {line.product.warrantyDays ? (
                          <small>Garantía de {line.product.warrantyDays} días</small>
                        ) : null}
                      </div>
                      <strong>{formatCurrency(line.product.salePrice * line.quantity)}</strong>
                    </div>
                  ))}
                </div>
                <footer className="sales-receipt-total">
                  <div>
                    <span>Pago: <strong>{receipt.paymentMethodName}</strong></span>
                    <span>Vendedor: <strong>{receipt.sellerName ?? '—'}</strong></span>
                  </div>
                  <strong>{formatCurrency(receipt.total)}</strong>
                </footer>
              </div>
            </div>
            <footer className="sales-receipt-actions">
              <button className="button-secondary" type="button" onClick={() => setReceipt(null)}>
                Cerrar
              </button>
              <button className="button-primary" type="button" onClick={() => setReceipt(null)}>
                <span aria-hidden="true">＋</span> Nueva venta
              </button>
            </footer>
          </section>
        </div>
      )}
    </section>
  )
}
