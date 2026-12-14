import axios from 'axios'
import { http } from '../../../shared/services/http'
import { isDemoAuthEnabled } from '../../identity/demo/isDemoAuthEnabled'
import { listLocals } from '../../locales/api/localesService'
import { listProducts } from '../../productos/api/productosService'
import { listSalesByDateRange } from '../../ventas/api/ventasService'
import type { SaleRecord } from '../../ventas/types'
import { listDamagedRecords } from '../../danados/api/danadosService'
import { listAfterSalesRecords } from '../../postventa/api/postventaService'
import { listPhysicalInventoryRecords } from '../../inventario-fisico/api/inventariosFisicosService'
import type {
  ReportLocalSummary,
  DamagedBySellerResult,
  LowStockReportProduct,
  ProfitLossProduct,
  ProfitLossReportResult,
  ReportPostSale,
  ReportProductSummary,
  ReportSellerDamage,
  ReportsResult,
  StockReportProduct,
  StockReportResult,
} from '../types'
import { ReportesServiceError } from '../types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function numberValue(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function todayInBogota() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: Intl.DateTimeFormatPartTypes) => (
    parts.find((value) => value.type === type)?.value ?? ''
  )
  return `${part('year')}-${part('month')}-${part('day')}`
}

function averageCostForLocal(
  product: Awaited<ReturnType<typeof listProducts>>[number] | undefined,
  localId: string,
) {
  return product?.averageCostByLocal?.[localId] ?? product?.averageCost ?? 0
}

function damageLossAtCost(
  record: Awaited<ReturnType<typeof listDamagedRecords>>[number],
  product: Awaited<ReturnType<typeof listProducts>>[number] | undefined,
) {
  return record.lossValue
    ?? record.quantity * (record.unitCost ?? averageCostForLocal(product, record.localId))
}

function filterInventoryRecordsByRange(
  records: Awaited<ReturnType<typeof listPhysicalInventoryRecords>>[],
  from: string,
  to: string,
) {
  return records.flat().filter((record) => record.date >= from && record.date <= to)
}

function physicalInventoryLossValue(
  record: Awaited<ReturnType<typeof listPhysicalInventoryRecords>>[number],
  productId?: string,
) {
  if (!productId) return record.missingValue
  if (!record.lossesByProduct) return 0
  return record.lossesByProduct
    .filter((line) => line.productId === productId)
    .reduce((sum, line) => sum + line.lossValue, 0)
}

function salesForProduct(
  sales: SaleRecord[],
  products: Awaited<ReturnType<typeof listProducts>>,
  productId?: string,
): SaleRecord[] {
  if (!productId) return sales
  return sales.flatMap((sale) => {
    const lines = sale.lines.filter((line) => (
      line.productId === productId
      || products.some((product) => product.id === productId && product.name === line.productName)
    ))
    if (!lines.length) return []
    const total = lines.reduce((sum, line) => {
      const product = products.find((item) => item.id === line.productId)
        ?? products.find((item) => item.name === line.productName)
      return sum + (line.unitPrice ?? product?.salePrice ?? 0) * line.quantity
    }, 0)
    return [{ ...sale, lines, total }]
  })
}

function isProductNameMatch(
  productName: string,
  productId: string | undefined,
  products: Awaited<ReturnType<typeof listProducts>>,
) {
  if (!productId) return true
  return products.some((product) => product.id === productId && product.name === productName)
}

function getError(error: unknown, fallback: string) {
  if (!axios.isAxiosError(error)) return new ReportesServiceError(fallback)
  const status = error.response?.status ?? 500
  const data = isRecord(error.response?.data) ? error.response.data : {}
  const message = typeof data.detail === 'string'
    ? data.detail
    : typeof data.message === 'string'
      ? data.message
      : fallback
  return new ReportesServiceError(status === 500 ? fallback : message, status)
}

export async function getStockReport(
  localIds: string[],
  localNames: Record<string, string> = {},
): Promise<StockReportResult> {
  if (!localIds.length) {
    return { products: [], totalValue: 0 }
  }
  if (isDemoAuthEnabled) {
    const products = await listProducts('all')
    const records: StockReportProduct[] = products.flatMap((product) => (
      localIds.flatMap((localId) => {
        const stock = product.stockByLocal?.[localId] ?? 0
        if (stock <= 0) return []
        return [{
          productId: product.id,
          productName: product.name,
          stock,
          averageCost: averageCostForLocal(product, localId),
          totalValue: stock * averageCostForLocal(product, localId),
          localId,
          localName: localNames[localId] ?? localId,
        }]
      })
    ))
    return {
      products: records,
      totalValue: records.reduce((sum, record) => sum + record.totalValue, 0),
    }
  }

  try {
    const responses = await Promise.all(localIds.map(async (localId) => {
      const { data } = await http.get<unknown>('/reportes/stock', {
        params: { local: localId },
        mycellSkipGlobalErrorToast: true,
      })
      if (!isRecord(data) || !Array.isArray(data.productos)) {
        throw new ReportesServiceError('La respuesta del reporte de stock no tiene un formato válido.')
      }
      const products = data.productos.map((value): StockReportProduct => {
        if (!isRecord(value)) {
          throw new ReportesServiceError('La respuesta del reporte de stock no tiene un formato válido.')
        }
        const productId = value.id_producto ?? value.id
        const productName = value.nombre_producto ?? value.nombre
        const stock = numberValue(value.stock ?? value.cantidad)
        const averageCost = numberValue(value.costo_promedio ?? value.costo)
        const totalValue = numberValue(value.valor_total ?? value.valor)
        if (
          (typeof productId !== 'string' && typeof productId !== 'number')
          || typeof productName !== 'string'
          || stock === undefined
          || averageCost === undefined
        ) {
          throw new ReportesServiceError('El reporte de stock tiene productos incompletos.')
        }
        return {
          productId: String(productId),
          productName,
          stock,
          averageCost,
          totalValue: totalValue ?? stock * averageCost,
          localId,
          localName: localNames[localId] ?? localId,
        }
      })
      return {
        products,
        totalValue: numberValue(data.total_valor)
          ?? products.reduce((sum, record) => sum + record.totalValue, 0),
      }
    }))
    const records = responses.flatMap((response) => response.products)
    const reportedTotal = responses.reduce((sum, response) => sum + response.totalValue, 0)
    return {
      products: records,
      totalValue: reportedTotal,
    }
  } catch (error) {
    if (error instanceof ReportesServiceError) throw error
    throw getError(error, 'No fue posible cargar el reporte de stock. Intenta de nuevo.')
  }
}

export async function getLowStockReport(
  localIds: string[],
  localNames: Record<string, string> = {},
  productId?: string,
): Promise<LowStockReportProduct[]> {
  if (!localIds.length) return []

  if (isDemoAuthEnabled) {
    const products = await listProducts('all')
    return localIds.flatMap((localId) => products.flatMap((product) => {
      if (productId && product.id !== productId) return []
      const stock = product.stockByLocal?.[localId] ?? 0
      if (product.status !== 'active' || stock >= product.minimumStock) return []
      return [{
        productId: product.id,
        productName: product.name,
        stock,
        minimumStock: product.minimumStock,
        localId,
        localName: localNames[localId] ?? localId,
      }]
    }))
  }

  try {
    const responses = await Promise.all(localIds.map(async (localId) => {
      const { data } = await http.get<unknown>('/reportes/stock-bajo', {
        params: { local: localId },
        mycellSkipGlobalErrorToast: true,
      })
      if (!Array.isArray(data)) {
        throw new ReportesServiceError('La respuesta del reporte de stock bajo no tiene un formato válido.')
      }
      return data.flatMap((value): LowStockReportProduct[] => {
        if (!isRecord(value)) {
          throw new ReportesServiceError('La respuesta del reporte de stock bajo no tiene un formato válido.')
        }
        const productId = value.id_producto ?? value.id
        const productName = value.nombre_producto ?? value.nombre
        const stock = numberValue(value.stock ?? value.stock_total ?? value.cantidad)
        const minimumStock = numberValue(value.stock_minimo ?? value.minimumStock ?? value.minimo)
        if (
          (typeof productId !== 'string' && typeof productId !== 'number')
          || typeof productName !== 'string'
          || stock === undefined
          || minimumStock === undefined
        ) {
          throw new ReportesServiceError('El reporte de stock bajo tiene productos incompletos.')
        }
        if (stock >= minimumStock) return []
        return [{
          productId: String(productId),
          productName,
          stock,
          minimumStock,
          localId,
          localName: localNames[localId] ?? localId,
        }]
      })
    }))
    return responses.flat().filter((product) => !productId || product.productId === productId)
  } catch (error) {
    if (error instanceof ReportesServiceError) throw error
    throw getError(error, 'No fue posible cargar el reporte de stock bajo. Intenta de nuevo.')
  }
}

export async function getDamagedBySellerReport(
  localIds: string[],
  from: string,
  to: string,
): Promise<DamagedBySellerResult> {
  if (!from || !to || from > to) {
    throw new ReportesServiceError('Selecciona un rango de fechas válido.', 400)
  }
  if (!localIds.length) return { sellers: [], totalUnits: 0, totalCost: 0 }

  if (isDemoAuthEnabled) {
    const [damages, products] = await Promise.all([
      Promise.all(localIds.map((localId) => listDamagedRecords(localId, from, to))),
      listProducts('all'),
    ])
    const sellerMap = new Map<string, ReportSellerDamage>()
    for (const record of damages.flat()) {
      const product = products.find((item) => item.id === record.productId)
      const current = sellerMap.get(record.sellerId) ?? {
        sellerId: record.sellerId,
        sellerName: record.sellerName,
        units: 0,
        lossAtCost: 0,
      }
      current.units += record.quantity
      current.lossAtCost += damageLossAtCost(record, product)
      sellerMap.set(record.sellerId, current)
    }
    const sellers = [...sellerMap.values()].sort((left, right) => right.lossAtCost - left.lossAtCost)
    return {
      sellers,
      totalUnits: sellers.reduce((sum, seller) => sum + seller.units, 0),
      totalCost: sellers.reduce((sum, seller) => sum + seller.lossAtCost, 0),
    }
  }

  try {
    const responses = await Promise.all(localIds.map(async (localId) => {
      const { data } = await http.get<unknown>('/reportes/danados-por-vendedor', {
        params: { desde: from, hasta: to, local: localId },
        mycellSkipGlobalErrorToast: true,
      })
      if (!Array.isArray(data)) {
        throw new ReportesServiceError('La respuesta del reporte de dañados por vendedor no tiene un formato válido.')
      }
      return data.map((value): ReportSellerDamage => {
        if (!isRecord(value)) {
          throw new ReportesServiceError('La respuesta del reporte de dañados por vendedor no tiene un formato válido.')
        }
        const seller = value.vendedor
        const sellerId = value.id_vendedor ?? value.id
          ?? (typeof seller === 'string' ? seller : undefined)
        const sellerName = typeof seller === 'string'
          ? seller
          : typeof value.nombre_vendedor === 'string'
            ? value.nombre_vendedor
            : isRecord(seller) && typeof seller.nombre === 'string'
              ? seller.nombre
              : undefined
        const units = numberValue(value.total_danados)
        const lossAtCost = numberValue(value.costo_total)
        if (
          (typeof sellerId !== 'string' && typeof sellerId !== 'number')
          || !sellerName
          || units === undefined
          || lossAtCost === undefined
        ) {
          throw new ReportesServiceError('El reporte de dañados por vendedor tiene registros incompletos.')
        }
        return {
          sellerId: String(sellerId),
          sellerName,
          units,
          lossAtCost,
        }
      })
    }))
    const sellerMap = new Map<string, ReportSellerDamage>()
    for (const seller of responses.flat()) {
      const current = sellerMap.get(seller.sellerId) ?? { ...seller, units: 0, lossAtCost: 0 }
      current.units += seller.units
      current.lossAtCost += seller.lossAtCost
      sellerMap.set(seller.sellerId, current)
    }
    const sellers = [...sellerMap.values()].sort((left, right) => right.lossAtCost - left.lossAtCost)
    return {
      sellers,
      totalUnits: sellers.reduce((sum, seller) => sum + seller.units, 0),
      totalCost: sellers.reduce((sum, seller) => sum + seller.lossAtCost, 0),
    }
  } catch (error) {
    if (error instanceof ReportesServiceError) throw error
    throw getError(error, 'No fue posible cargar el reporte de dañados por vendedor. Intenta de nuevo.')
  }
}

export async function getProfitLossReport(
  localIds: string[],
  localNames: Record<string, string>,
  from: string,
  to: string,
  productId?: string,
): Promise<ProfitLossReportResult> {
  if (!localIds.length) {
    throw new ReportesServiceError('Selecciona al menos un local para generar el reporte.', 400)
  }
  if (!from || !to || from > to) {
    throw new ReportesServiceError('Selecciona un rango de fechas válido.', 400)
  }

  if (isDemoAuthEnabled) {
    const [products, salesByLocal, damages, inventoriesByLocal] = await Promise.all([
      listProducts('all'),
      Promise.all(localIds.map((localId) => listSalesByDateRange(localId, from, to, localNames[localId] ?? ''))),
      Promise.all(localIds.map((localId) => listDamagedRecords(localId, from, to))),
      Promise.all(localIds.map((localId) => listPhysicalInventoryRecords(localId))),
    ])
    const sales = salesByLocal.flat().filter((sale) => sale.status !== 'Anulada')
    const productMap = new Map<string, ProfitLossProduct>()

    for (const sale of sales) {
      for (const line of sale.lines) {
        const product = products.find((item) => item.id === line.productId)
          ?? products.find((item) => item.name === line.productName)
        if (productId && product?.id !== productId && line.productId !== productId) continue
        const reportProductId = product?.id ?? line.productName
        const current = productMap.get(reportProductId) ?? {
          productId: reportProductId,
          productName: line.productName,
          unitsSold: 0,
          sales: 0,
          profit: 0,
          loss: 0,
          realMargin: 0,
        }
        const unitPrice = line.unitPrice ?? product?.salePrice ?? 0
        const averageCost = line.unitCostAtSale ?? averageCostForLocal(product, sale.localId)
        const lineProfit = (unitPrice - averageCost) * line.quantity
        current.unitsSold += line.quantity
        current.sales += unitPrice * line.quantity
        current.profit += lineProfit
        current.loss += Math.max(0, -lineProfit)
        productMap.set(reportProductId, current)
      }
    }

    for (const record of damages.flat()) {
      const product = products.find((item) => item.id === record.productId)
      if (!product) continue
      if (productId && product.id !== productId) continue
      const current = productMap.get(product.id) ?? {
        productId: product.id,
        productName: product.name,
        unitsSold: 0,
        sales: 0,
        profit: 0,
        loss: 0,
        realMargin: 0,
      }
      current.loss += damageLossAtCost(record, product)
      productMap.set(product.id, current)
    }

    const physicalRecords = filterInventoryRecordsByRange(inventoriesByLocal, from, to)
    for (const record of physicalRecords) {
      if (record.lossesByProduct?.length) {
        for (const missing of record.lossesByProduct) {
          if (productId && missing.productId !== productId) continue
          const current = productMap.get(missing.productId) ?? {
            productId: missing.productId,
            productName: missing.productName,
            unitsSold: 0,
            sales: 0,
            profit: 0,
            loss: 0,
            realMargin: 0,
          }
          current.loss += missing.lossValue
          productMap.set(missing.productId, current)
        }
      } else if (!productId && record.missingValue > 0) {
        const key = `physical-inventory-${record.localId}-${record.date}`
        productMap.set(key, {
          productId: key,
          productName: `Faltantes de inventario (${record.localName})`,
          unitsSold: 0,
          sales: 0,
          profit: 0,
          loss: record.missingValue,
          realMargin: 0,
        })
      }
    }

    const result = [...productMap.values()].map((product) => {
      const costBasis = Math.max(0, product.sales - product.profit)
      return {
        ...product,
        realMargin: costBasis > 0 ? Math.round(product.profit / costBasis * 100) : 0,
      }
    }).sort((left, right) => (right.profit - right.loss) - (left.profit - left.loss))

    const totalSales = result.reduce((sum, product) => sum + product.sales, 0)
    const totalProfit = result.reduce((sum, product) => sum + product.profit, 0)
    const totalLoss = result.reduce((sum, product) => sum + product.loss, 0)
    const salesCost = totalSales - totalProfit
    return {
      products: result,
      totalSales,
      totalProfit,
      totalLoss,
      realMargin: salesCost > 0 ? Math.round(totalProfit / salesCost * 100) : 0,
    }
  }

  try {
    const { data } = await http.get<unknown>('/reportes/ganancias', {
      params: {
        desde: from,
        hasta: to,
        local: localIds.length === 1 ? localIds[0] : 'all',
      },
      mycellSkipGlobalErrorToast: true,
    })
    if (!Array.isArray(data)) {
      throw new ReportesServiceError('La respuesta del reporte de ganancias no tiene un formato válido.')
    }
    const products = data.map((value): ProfitLossProduct => {
      if (!isRecord(value)) {
        throw new ReportesServiceError('La respuesta del reporte de ganancias no tiene un formato válido.')
      }
      const productId = value.id_producto ?? value.id
      const productName = value.producto ?? value.nombre_producto ?? value.nombre
      const unitsSold = numberValue(value.unidades_vendidas ?? value.unidades) ?? 0
      const sales = numberValue(value.ventas) ?? 0
      const profit = numberValue(value.ganancia) ?? 0
      const loss = numberValue(value.perdida ?? value.perdidas) ?? 0
      const realMargin = numberValue(value.margen_real) ?? 0
      if (
        (typeof productId !== 'string' && typeof productId !== 'number')
        || typeof productName !== 'string'
      ) {
        throw new ReportesServiceError('El reporte de ganancias tiene productos incompletos.')
      }
      return {
        productId: String(productId),
        productName,
        unitsSold,
        sales,
        profit,
        loss,
        realMargin,
      }
    })
    const filteredProducts = productId
      ? products.filter((product) => product.productId === productId)
      : products
    return {
      products: filteredProducts,
      totalSales: filteredProducts.reduce((sum, product) => sum + product.sales, 0),
      totalProfit: filteredProducts.reduce((sum, product) => sum + product.profit, 0),
      totalLoss: filteredProducts.reduce((sum, product) => sum + product.loss, 0),
      realMargin: filteredProducts.length
        ? Math.round(filteredProducts.reduce((sum, product) => sum + product.realMargin, 0) / filteredProducts.length)
        : 0,
    }
  } catch (error) {
    if (error instanceof ReportesServiceError) throw error
    throw getError(error, 'No fue posible cargar las ganancias y pérdidas. Intenta de nuevo.')
  }
}

export async function getReports(
  localIds: string[],
  localNames: Record<string, string>,
  from: string,
  to: string,
  productId?: string,
): Promise<ReportsResult> {
  if (!localIds.length) {
    throw new ReportesServiceError('Selecciona al menos un local para generar el reporte.', 400)
  }

  if (isDemoAuthEnabled) {
    const [locals, products, salesByLocal, damages, postSaleRecords, inventoriesByLocal] = await Promise.all([
      listLocals(),
      listProducts('all'),
      Promise.all(localIds.map((localId) => (
        listSalesByDateRange(localId, from, to, localNames[localId] ?? '')
      ))),
      Promise.all(localIds.map((localId) => listDamagedRecords(localId, from, to))),
      listAfterSalesRecords(localIds, from, to),
      Promise.all(localIds.map((localId) => listPhysicalInventoryRecords(localId))),
    ])
    const storedSales = salesByLocal.flat()
    const today = todayInBogota()
    const demoSales: SaleRecord[] = storedSales.length || from > today || to < today
      ? []
      : localIds.flatMap((localId, index) => {
        const lines = [
          { productId: 'demo-product-1', quantity: 3 + index },
          { productId: 'demo-product-3', quantity: 2 },
          { productId: 'demo-product-5', quantity: 1 },
        ].flatMap(({ productId, quantity }) => {
          const product = products.find((item) => (
            item.id === productId
            && item.status === 'active'
            && item.salePrice !== null
          ))
          if (!product || product.salePrice === null) return []
          return [{
            productId: product.id,
            productName: product.name,
            quantity,
            unitPrice: product.salePrice,
          }]
        })
        if (!lines.length) return []
        const total = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)
        return [{
          id: `demo-report-sale-${localId}`,
          saleNumber: `DEMO-${index + 1}`,
          soldAt: `${today}T12:00:00-05:00`,
          localId,
          localName: localNames[localId] ?? locals.find((local) => local.id === localId)?.name ?? localId,
          lines,
          sellerName: 'Demo',
          paymentMethodName: 'Efectivo',
          total,
          status: 'Completada',
        }]
      })
    const allSales = storedSales.length ? storedSales : demoSales
    const sales = salesForProduct(allSales, products, productId)
    const damageRecords = damages.flat().filter((record) => (
      !productId || record.productId === productId
    ))
    const physicalRecords = filterInventoryRecordsByRange(inventoriesByLocal, from, to)
    const reportPostSaleRecords = postSaleRecords.filter((record) => (
      isProductNameMatch(record.returnedProductName, productId, products)
    ))
    const localSummaries: ReportLocalSummary[] = localIds.map((localId) => {
      const localSales = sales.filter((sale) => sale.localId === localId && sale.status !== 'Anulada')
      const salesTotal = localSales.reduce((sum, sale) => sum + sale.total, 0)
      const cost = localSales.reduce((sum, sale) => (
        sum + sale.lines.reduce((lineSum, line) => {
          const product = products.find((item) => item.id === line.productId)
            ?? products.find((item) => item.name === line.productName)
          return lineSum + (line.unitCostAtSale ?? averageCostForLocal(product, localId)) * line.quantity
        }, 0)
      ), 0)
      const profit = localSales.reduce((sum, sale) => sum + sale.lines.reduce((lineSum, line) => {
        const product = products.find((item) => item.id === line.productId)
          ?? products.find((item) => item.name === line.productName)
        const unitPrice = line.unitPrice ?? product?.salePrice ?? 0
        const unitCost = line.unitCostAtSale ?? averageCostForLocal(product, localId)
        return lineSum + (unitPrice - unitCost) * line.quantity
      }, 0), 0)
      const localDamage = damageRecords.filter((record) => record.localId === localId)
      const losses = localDamage.reduce((sum, record) => {
        const product = products.find((item) => item.id === record.productId)
        return sum + damageLossAtCost(record, product)
      }, 0) + localSales.reduce((sum, sale) => sum + sale.lines.reduce((lineSum, line) => {
        const product = products.find((item) => item.id === line.productId)
          ?? products.find((item) => item.name === line.productName)
        const unitPrice = line.unitPrice ?? product?.salePrice ?? 0
        const unitCost = line.unitCostAtSale ?? averageCostForLocal(product, localId)
        return lineSum + Math.max(0, unitCost - unitPrice) * line.quantity
      }, 0), 0) + physicalRecords
        .filter((record) => record.localId === localId)
        .reduce((sum, record) => sum + physicalInventoryLossValue(record, productId), 0)
      return {
        localId,
        localName: localNames[localId] ?? locals.find((local) => local.id === localId)?.name ?? localId,
        salesCount: localSales.length,
        salesTotal,
        profit,
        cost,
        realMargin: cost > 0 ? Math.round(profit / cost * 100) : 0,
        losses,
        lossCount: localDamage.reduce((sum, record) => sum + record.quantity, 0),
      }
    })

    const productMap = new Map<string, ReportProductSummary>()
    for (const sale of sales.filter((item) => item.status !== 'Anulada')) {
      for (const line of sale.lines) {
        const product = products.find((item) => item.id === line.productId)
          ?? products.find((item) => item.name === line.productName)
        const key = product?.id ?? line.productName
        const current = productMap.get(key) ?? {
          productId: key,
          productName: line.productName,
          units: 0,
          sales: 0,
          profit: 0,
          averageCost: averageCostForLocal(product, sale.localId),
        }
        const unitPrice = line.unitPrice ?? product?.salePrice ?? 0
        const averageCost = line.unitCostAtSale ?? averageCostForLocal(product, sale.localId)
        current.units += line.quantity
        current.sales += unitPrice * line.quantity
        current.profit += (unitPrice - averageCost) * line.quantity
        current.averageCost = ((current.averageCost * (current.units - line.quantity))
          + averageCost * line.quantity) / current.units
        productMap.set(key, current)
      }
    }
    const productSummaries = [...productMap.values()]
      .sort((left, right) => right.units - left.units)
    const soldProductNames = new Set(productSummaries.map((item) => item.productName))
    const productsWithoutMovement = products
      .filter((product) => product.status === 'active'
        && (!productId || product.id === productId)
        && !soldProductNames.has(product.name))
      .map((product) => product.name)

    const sellerMap = new Map<string, ReportSellerDamage>()
    for (const record of damageRecords) {
      const product = products.find((item) => item.id === record.productId)
      const current = sellerMap.get(record.sellerId) ?? {
        sellerId: record.sellerId,
        sellerName: record.sellerName,
        units: 0,
        lossAtCost: 0,
      }
      current.units += record.quantity
      current.lossAtCost += damageLossAtCost(record, product)
      sellerMap.set(record.sellerId, current)
    }

    const postSales: ReportPostSale[] = postSalesRecords(reportPostSaleRecords, localNames)
    const salesTotal = sales
      .filter((sale) => sale.status !== 'Anulada')
      .reduce((sum, sale) => sum + sale.total, 0)
    const cost = localSummaries.reduce((sum, local) => sum + local.cost, 0)
    const profit = sales.filter((sale) => sale.status !== 'Anulada').reduce((sum, sale) => (
      sum + sale.lines.reduce((lineSum, line) => {
        const product = products.find((item) => item.id === line.productId)
          ?? products.find((item) => item.name === line.productName)
        const unitPrice = line.unitPrice ?? product?.salePrice ?? 0
        const unitCost = line.unitCostAtSale ?? averageCostForLocal(product, sale.localId)
        return lineSum + (unitPrice - unitCost) * line.quantity
      }, 0)
    ), 0)
    const losses = damageRecords.reduce((sum, record) => {
      const product = products.find((item) => item.id === record.productId)
      return sum + damageLossAtCost(record, product)
    }, 0) + sales.filter((sale) => sale.status !== 'Anulada').reduce((sum, sale) => sum + sale.lines.reduce((lineSum, line) => {
      const product = products.find((item) => item.id === line.productId)
        ?? products.find((item) => item.name === line.productName)
      const unitPrice = line.unitPrice ?? product?.salePrice ?? 0
      const unitCost = line.unitCostAtSale ?? averageCostForLocal(product, sale.localId)
      return lineSum + Math.max(0, unitCost - unitPrice) * line.quantity
    }, 0), 0) + physicalRecords.reduce((sum, record) => (
      sum + physicalInventoryLossValue(record, productId)
    ), 0)
    const stock = await getStockReport(localIds, localNames)
    const reportStock = stock.products.filter((item) => !productId || item.productId === productId)

    return {
      salesCount: sales.filter((sale) => sale.status !== 'Anulada').length,
      salesTotal,
      profit,
      cost,
      realMargin: cost > 0 ? Math.round(profit / cost * 100) : 0,
      losses,
      locals: localSummaries,
      products: productSummaries,
      productsWithoutMovement,
      damagedBySeller: [...sellerMap.values()].sort((left, right) => right.lossAtCost - left.lossAtCost),
      postSales,
      stock: reportStock,
      stockTotalValue: reportStock.reduce((sum, item) => sum + item.totalValue, 0),
    }
  }

  try {
    const [locals, products, salesByLocal, damages, postSaleRecords, inventoriesByLocal] = await Promise.all([
      listLocals(),
      listProducts('all'),
      Promise.all(localIds.map((localId) => (
        listSalesByDateRange(localId, from, to, localNames[localId] ?? '')
      ))),
      Promise.all(localIds.map((localId) => listDamagedRecords(localId, from, to))),
      listAfterSalesRecords(localIds, from, to),
      Promise.all(localIds.map((localId) => listPhysicalInventoryRecords(localId))),
    ])
    const sales = salesForProduct(salesByLocal.flat(), products, productId)
    const damageRecords = damages.flat().filter((record) => (
      !productId || record.productId === productId
    ))
    const physicalRecords = filterInventoryRecordsByRange(inventoriesByLocal, from, to)
    const reportPostSaleRecords = postSaleRecords.filter((record) => (
      isProductNameMatch(record.returnedProductName, productId, products)
    ))
    const localSummaries: ReportLocalSummary[] = localIds.map((localId) => {
      const localSales = sales.filter((sale) => sale.localId === localId && sale.status !== 'Anulada')
      const salesTotal = localSales.reduce((sum, sale) => sum + sale.total, 0)
      const cost = localSales.reduce((sum, sale) => (
        sum + sale.lines.reduce((lineSum, line) => {
          const product = products.find((item) => item.id === line.productId)
            ?? products.find((item) => item.name === line.productName)
          return lineSum + (line.unitCostAtSale ?? averageCostForLocal(product, localId)) * line.quantity
        }, 0)
      ), 0)
      const profit = localSales.reduce((sum, sale) => sum + sale.lines.reduce((lineSum, line) => {
        const product = products.find((item) => item.id === line.productId)
          ?? products.find((item) => item.name === line.productName)
        const unitPrice = line.unitPrice ?? product?.salePrice ?? 0
        const unitCost = line.unitCostAtSale ?? averageCostForLocal(product, localId)
        return lineSum + (unitPrice - unitCost) * line.quantity
      }, 0), 0)
      const localDamage = damageRecords.filter((record) => record.localId === localId)
      const losses = localDamage.reduce((sum, record) => {
        const product = products.find((item) => item.id === record.productId)
        return sum + damageLossAtCost(record, product)
      }, 0) + localSales.reduce((sum, sale) => sum + sale.lines.reduce((lineSum, line) => {
        const product = products.find((item) => item.id === line.productId)
          ?? products.find((item) => item.name === line.productName)
        const unitPrice = line.unitPrice ?? product?.salePrice ?? 0
        const unitCost = line.unitCostAtSale ?? averageCostForLocal(product, localId)
        return lineSum + Math.max(0, unitCost - unitPrice) * line.quantity
      }, 0), 0) + physicalRecords
        .filter((record) => record.localId === localId)
        .reduce((sum, record) => sum + physicalInventoryLossValue(record, productId), 0)
      return {
        localId,
        localName: localNames[localId] ?? locals.find((local) => local.id === localId)?.name ?? localId,
        salesCount: localSales.length,
        salesTotal,
        profit,
        cost,
        realMargin: cost > 0 ? Math.round(profit / cost * 100) : 0,
        losses,
        lossCount: localDamage.reduce((sum, record) => sum + record.quantity, 0),
      }
    })
    const productMap = new Map<string, ReportProductSummary>()
    for (const sale of sales.filter((item) => item.status !== 'Anulada')) {
      for (const line of sale.lines) {
        const product = products.find((item) => item.id === line.productId)
          ?? products.find((item) => item.name === line.productName)
        const key = product?.id ?? line.productName
        const current = productMap.get(key) ?? {
          productId: key,
          productName: line.productName,
          units: 0,
          sales: 0,
          profit: 0,
          averageCost: averageCostForLocal(product, sale.localId),
        }
        const unitPrice = line.unitPrice ?? product?.salePrice ?? 0
        const averageCost = line.unitCostAtSale ?? averageCostForLocal(product, sale.localId)
        current.units += line.quantity
        current.sales += unitPrice * line.quantity
        current.profit += (unitPrice - averageCost) * line.quantity
        current.averageCost = ((current.averageCost * (current.units - line.quantity))
          + averageCost * line.quantity) / current.units
        productMap.set(key, current)
      }
    }
    const productSummaries = [...productMap.values()]
      .sort((left, right) => right.units - left.units)
    const soldNames = new Set(productSummaries.map((item) => item.productName))
    const productsWithoutMovement = products
      .filter((product) => product.status === 'active'
        && (!productId || product.id === productId)
        && !soldNames.has(product.name))
      .map((product) => product.name)
    const sellerMap = new Map<string, ReportSellerDamage>()
    for (const record of damageRecords) {
      const product = products.find((item) => item.id === record.productId)
      const current = sellerMap.get(record.sellerId) ?? {
        sellerId: record.sellerId,
        sellerName: record.sellerName,
        units: 0,
        lossAtCost: 0,
      }
      current.units += record.quantity
      current.lossAtCost += damageLossAtCost(record, product)
      sellerMap.set(record.sellerId, current)
    }
    const salesTotal = sales
      .filter((sale) => sale.status !== 'Anulada')
      .reduce((sum, sale) => sum + sale.total, 0)
    const cost = localSummaries.reduce((sum, local) => sum + local.cost, 0)
    const profit = sales.filter((sale) => sale.status !== 'Anulada').reduce((sum, sale) => (
      sum + sale.lines.reduce((lineSum, line) => {
        const product = products.find((item) => item.id === line.productId)
          ?? products.find((item) => item.name === line.productName)
        const unitPrice = line.unitPrice ?? product?.salePrice ?? 0
        const unitCost = line.unitCostAtSale ?? averageCostForLocal(product, sale.localId)
        return lineSum + (unitPrice - unitCost) * line.quantity
      }, 0)
    ), 0)
    const losses = damageRecords.reduce((sum, record) => {
      const product = products.find((item) => item.id === record.productId)
      return sum + damageLossAtCost(record, product)
    }, 0) + sales.filter((sale) => sale.status !== 'Anulada').reduce((sum, sale) => sum + sale.lines.reduce((lineSum, line) => {
      const product = products.find((item) => item.id === line.productId)
        ?? products.find((item) => item.name === line.productName)
      const unitPrice = line.unitPrice ?? product?.salePrice ?? 0
      const unitCost = line.unitCostAtSale ?? averageCostForLocal(product, sale.localId)
      return lineSum + Math.max(0, unitCost - unitPrice) * line.quantity
    }, 0), 0) + physicalRecords.reduce((sum, record) => (
      sum + physicalInventoryLossValue(record, productId)
    ), 0)
    const stock = await getStockReport(localIds, localNames)
    const reportStock = stock.products.filter((item) => !productId || item.productId === productId)
    return {
      salesCount: sales.filter((sale) => sale.status !== 'Anulada').length,
      salesTotal,
      profit,
      cost,
      realMargin: cost > 0 ? Math.round(profit / cost * 100) : 0,
      losses,
      locals: localSummaries,
      products: productSummaries,
      productsWithoutMovement,
      damagedBySeller: [...sellerMap.values()].sort((left, right) => right.lossAtCost - left.lossAtCost),
      postSales: postSalesRecords(reportPostSaleRecords, localNames),
      stock: reportStock,
      stockTotalValue: reportStock.reduce((sum, item) => sum + item.totalValue, 0),
    }
  } catch (error) {
    if (error instanceof ReportesServiceError) throw error
    throw getError(error, 'No fue posible cargar los reportes. Intenta de nuevo.')
  }
}

function postSalesRecords(
  records: Awaited<ReturnType<typeof listAfterSalesRecords>>,
  localNames: Record<string, string>,
): ReportPostSale[] {
  return records.map((record) => ({
    id: record.id,
    date: record.recordedAt.slice(0, 10),
    type: record.type,
    saleNumber: record.saleNumber,
    localName: localNames[record.localId] ?? record.localName,
    productName: record.returnedProductName,
    detail: record.detail,
    priceDifference: record.priceDifference,
  }))
}
