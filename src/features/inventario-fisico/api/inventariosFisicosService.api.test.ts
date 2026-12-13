import { beforeEach, describe, expect, it, vi } from 'vitest'
import { http } from '../../../shared/services/http'
import {
  createPhysicalInventory,
  listPhysicalInventoryRecords,
} from './inventariosFisicosService'

vi.mock('../../../shared/services/http', () => ({
  http: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

const request = {
  localId: 'local-1',
  localName: 'Local Centro',
  lines: [{
    productId: 'product-1',
    productName: 'Funda iPhone',
    systemStock: 10,
    averageCost: 2500,
    countedQuantity: 8,
  }],
  finalAmount: 7000,
  resultType: 'charge' as const,
  observation: 'Faltante confirmado',
  damagedUnits: 1,
  damagedCost: 2500,
}

function apiError(status: number, data: unknown) {
  return {
    isAxiosError: true,
    response: { status, data },
    config: { method: 'post', url: '/inventarios-fisicos' },
  }
}

describe('physical inventory API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads physical inventory history scoped to a local', async () => {
    vi.mocked(http.get).mockResolvedValueOnce({
      data: [{
        id_inventario_fisico: 19,
        id_local: 1,
        nombre_local: 'Local Centro',
        fecha: '2026-12-10',
        faltantes: 1,
        sobrantes: 0,
        valor_faltante: 5000,
        monto_final: 7000,
        tipo_resultado: 'cargo',
        danados_periodo: 1,
        valor_danados: 2500,
        observacion: 'Faltante confirmado',
      }],
    } as never)

    await expect(listPhysicalInventoryRecords('local-1')).resolves.toEqual([{
      id: '19',
      localId: '1',
      localName: 'Local Centro',
      date: '2026-12-10',
      shortageProducts: 1,
      surplusProducts: 0,
      missingValue: 5000,
      finalAmount: 7000,
      resultType: 'charge',
      damagedUnits: 1,
      damagedCost: 2500,
      observation: 'Faltante confirmado',
    }])
    expect(http.get).toHaveBeenCalledWith('/inventarios-fisicos', {
      params: { local: 'local-1' },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('posts the counted lines and settlement details, excluding the stock snapshot', async () => {
    vi.mocked(http.post).mockResolvedValueOnce({
      data: { id_inventario_fisico: 21 },
    } as never)

    await expect(createPhysicalInventory(request)).resolves.toMatchObject({
      localId: 'local-1',
      localName: 'Local Centro',
      shortageProducts: 1,
      missingValue: 5000,
      finalAmount: 7000,
      resultType: 'charge',
    })
    expect(http.post).toHaveBeenCalledWith('/inventarios-fisicos', {
      id_local: 'local-1',
      lineas: [{ id_producto: 'product-1', cantidad_contada: 8 }],
      monto_final: 7000,
      tipo_resultado: 'charge',
      observacion: 'Faltante confirmado',
    }, { mycellSkipGlobalErrorToast: true })
  })

  it('maps bad-request fields to the corresponding count input', async () => {
    vi.mocked(http.post).mockRejectedValueOnce(apiError(400, {
      errors: [{ loc: ['body', 'lineas', 0, 'cantidad_contada'], msg: 'Ingresa una cantidad válida.' }],
    }) as never)

    await expect(createPhysicalInventory(request)).rejects.toMatchObject({
      status: 400,
      countErrors: { 'product-1': 'Ingresa una cantidad válida.' },
    })
  })

  it('returns a specific conflict and retryable server error', async () => {
    vi.mocked(http.post).mockRejectedValueOnce(apiError(409, {
      detail: 'Ya existe un conteo abierto.',
    }) as never)
    await expect(createPhysicalInventory(request)).rejects.toMatchObject({
      status: 409,
      message: 'Ya existe un conteo abierto.',
    })

    vi.mocked(http.post).mockRejectedValueOnce(apiError(500, {
      detail: 'Internal error',
    }) as never)
    await expect(createPhysicalInventory(request)).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible guardar el inventario físico. Intenta de nuevo.',
    })
  })
})
