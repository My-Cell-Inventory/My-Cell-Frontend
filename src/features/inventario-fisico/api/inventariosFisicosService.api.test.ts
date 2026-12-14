import { beforeEach, describe, expect, it, vi } from 'vitest'
import { http } from '../../../shared/services/http'
import {
  closePhysicalInventory,
  createPhysicalInventory,
  getManagerPhysicalInventoryResult,
  getPhysicalInventoryResults,
  listPhysicalInventoryRecords,
  listUpcomingPhysicalInventoryReminders,
} from './inventariosFisicosService'

vi.mock('../../../shared/services/http', () => ({
  http: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}))

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

const countRequest = {
  localId: 'local-1',
  localName: 'Local Centro',
  lines: [{
    productId: 'product-1',
    productName: 'Funda iPhone',
    systemStock: 10,
    averageCost: 2500,
    countedQuantity: 8,
  }],
  damagedUnits: 1,
  damagedCost: 2500,
}
const closeRequest = {
  finalAmount: 7000,
  resultType: 'charge' as const,
  observation: 'Faltante confirmado',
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

  it('maps the close contract fields in owner history', async () => {
    vi.mocked(http.get).mockResolvedValueOnce({
      data: [{
        id_inventario_fisico: 20,
        id_local: 1,
        nombre_local: 'Local Centro',
        fecha: '2026-12-10',
        faltantes: 1,
        sobrantes: 0,
        valor_faltante: 5000,
        monto_resultante: 7000,
        sentido: 'cargo',
        observacion: 'Faltante confirmado',
      }],
    } as never)

    await expect(listPhysicalInventoryRecords('local-1')).resolves.toContainEqual(
      expect.objectContaining({
        id: '20',
        finalAmount: 7000,
        resultType: 'charge',
      }),
    )
  })

  it('loads the manager result without returning product costs', async () => {
    vi.mocked(http.get).mockResolvedValueOnce({
      data: {
        monto_resultante: 180000,
        sentido: 'favor',
        observacion: 'Porcentaje pactado del periodo.',
        fecha: '2026-12-10',
        productos_faltantes: 3,
        productos_sobrantes: 1,
      },
    } as never)

    await expect(getManagerPhysicalInventoryResult('local-1')).resolves.toEqual({
      date: '2026-12-10',
      finalAmount: 180000,
      resultType: 'favor',
      observation: 'Porcentaje pactado del periodo.',
      shortageProducts: 3,
      surplusProducts: 1,
    })
    expect(http.get).toHaveBeenCalledWith('/inventarios-fisicos/resultado', {
      params: { local: 'local-1' },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('returns no result for a missing closed inventory and preserves forbidden/server errors', async () => {
    vi.mocked(http.get).mockRejectedValueOnce(apiError(404, { detail: 'Not found' }) as never)
    await expect(getManagerPhysicalInventoryResult('local-1')).resolves.toBeNull()

    vi.mocked(http.get).mockRejectedValueOnce(apiError(403, { detail: 'Forbidden' }) as never)
    await expect(getManagerPhysicalInventoryResult('local-1')).rejects.toMatchObject({
      status: 403,
      message: 'Forbidden',
    })

    vi.mocked(http.get).mockRejectedValueOnce(apiError(500, { detail: 'Internal error' }) as never)
    await expect(getManagerPhysicalInventoryResult('local-1')).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible cargar el resultado del inventario físico.',
    })
  })

  it('loads upcoming reminders for every local and sorts by urgency', async () => {
    vi.mocked(http.get).mockResolvedValueOnce({
      data: [
        {
          local: 'Local Unicentro',
          proximo_inventario: '2027-03-08',
          dias_restantes: 85,
        },
        {
          local: { id: 1, nombre: 'Local Centro' },
          proximo_inventario: '2026-12-25',
          dias_restantes: 12,
        },
      ],
    } as never)

    await expect(listUpcomingPhysicalInventoryReminders()).resolves.toEqual([
      {
        localId: '1',
        localName: 'Local Centro',
        nextInventoryDate: '2026-12-25',
        daysRemaining: 12,
      },
      {
        localId: 'Local Unicentro',
        localName: 'Local Unicentro',
        nextInventoryDate: '2027-03-08',
        daysRemaining: 85,
      },
    ])
    expect(http.get).toHaveBeenCalledWith('/inventarios-fisicos/proximos', {
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('surfaces reminder server failures', async () => {
    vi.mocked(http.get).mockRejectedValueOnce(apiError(500, { detail: 'Internal error' }) as never)

    await expect(listUpcomingPhysicalInventoryReminders()).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible cargar los próximos inventarios.',
    })
  })

  it('posts only the local and counted quantities and returns the created inventory id', async () => {
    vi.mocked(http.post).mockResolvedValueOnce({
      data: { id_inventario_fisico: 21 },
    } as never)

    await expect(createPhysicalInventory(countRequest)).resolves.toBe('21')
    expect(http.post).toHaveBeenCalledWith('/inventarios-fisicos', {
      id_local: 'local-1',
      lineas: [{ id_producto: 'product-1', cantidad_contada: 8 }],
    }, { mycellSkipGlobalErrorToast: true })
  })

  it('does not fabricate an id when the API fails to return one', async () => {
    vi.mocked(http.post).mockResolvedValueOnce({ data: { ok: true } } as never)

    await expect(createPhysicalInventory(countRequest)).rejects.toMatchObject({
      status: 502,
      message: 'El conteo se guardó, pero la respuesta no incluyó el identificador del inventario.',
    })
  })

  it('loads comparisons from the results endpoint for the created inventory', async () => {
    vi.mocked(http.get).mockResolvedValueOnce({
      data: [{
        producto: 'Funda iPhone',
        stock_sistema: 10,
        cantidad_contada: 8,
        diferencia: -2,
      }],
    } as never)

    await expect(getPhysicalInventoryResults('21')).resolves.toEqual([{
      productId: 'Funda iPhone',
      productName: 'Funda iPhone',
      systemStock: 10,
      countedQuantity: 8,
      difference: -2,
    }])
    expect(http.get).toHaveBeenCalledWith('/inventarios-fisicos/21/resultados', {
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('surfaces comparison server errors for retry in the results step', async () => {
    vi.mocked(http.get).mockRejectedValueOnce(apiError(500, { detail: 'Internal error' }) as never)

    await expect(getPhysicalInventoryResults('21')).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible cargar los resultados del inventario físico.',
    })
  })

  it('patches the close details using the HU contract', async () => {
    vi.mocked(http.patch).mockResolvedValueOnce({ data: { ok: true } } as never)

    await expect(closePhysicalInventory('21', closeRequest)).resolves.toBeUndefined()
    expect(http.patch).toHaveBeenCalledWith(
      '/inventarios-fisicos/21/cerrar',
      {
        monto_resultante: 7000,
        sentido: 'cargo',
        observacion: 'Faltante confirmado',
      },
      { mycellSkipGlobalErrorToast: true },
    )
  })

  it('maps bad-request fields to the corresponding count input', async () => {
    vi.mocked(http.post).mockRejectedValueOnce(apiError(400, {
      errors: [{ loc: ['body', 'lineas', 0, 'cantidad_contada'], msg: 'Ingresa una cantidad válida.' }],
    }) as never)

    await expect(createPhysicalInventory(countRequest)).rejects.toMatchObject({
      status: 400,
      countErrors: { 'product-1': 'Ingresa una cantidad válida.' },
    })
  })

  it('returns a specific conflict and retryable server error', async () => {
    vi.mocked(http.post).mockRejectedValueOnce(apiError(409, {
      detail: 'Ya existe un conteo abierto.',
    }) as never)
    await expect(createPhysicalInventory(countRequest)).rejects.toMatchObject({
      status: 409,
      message: 'Ya existe un conteo abierto.',
    })

    vi.mocked(http.post).mockRejectedValueOnce(apiError(500, {
      detail: 'Internal error',
    }) as never)
    await expect(createPhysicalInventory(countRequest)).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible guardar el conteo del inventario físico. Intenta de nuevo.',
    })
  })

  it('maps closure validation errors and conflicts without changing the count request', async () => {
    await expect(closePhysicalInventory('21', {
      ...closeRequest,
      observation: '   ',
    })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { observation: 'Registra una observación para cerrar el inventario.' },
    })

    vi.mocked(http.patch).mockRejectedValueOnce(apiError(400, {
      errors: [{ loc: ['body', 'monto_resultante'], msg: 'Monto obligatorio.' }],
    }) as never)
    await expect(closePhysicalInventory('21', closeRequest)).rejects.toMatchObject({
      status: 400,
      fieldErrors: { finalAmount: 'Monto obligatorio.' },
    })

    vi.mocked(http.patch).mockRejectedValueOnce(apiError(409, {
      detail: 'El inventario ya fue cerrado.',
    }) as never)
    await expect(closePhysicalInventory('21', closeRequest)).rejects.toMatchObject({
      status: 409,
      message: 'El inventario ya fue cerrado.',
    })

    vi.mocked(http.patch).mockRejectedValueOnce(apiError(500, {
      detail: 'Internal error',
    }) as never)
    await expect(closePhysicalInventory('21', closeRequest)).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible cerrar el inventario físico. Intenta de nuevo.',
    })
  })
})
