import { beforeEach, describe, expect, it, vi } from 'vitest'
import { http } from '../../../shared/services/http'
import {
  getCashExpectedForClose,
  listCashDashboard,
  listCashClosures,
  registerCashClosure,
  registerWithdrawal,
  summarizeCashDashboard,
  validateCashWithdrawalAvailability,
} from './cajaService'
import type { CashMovement } from '../types'

vi.mock('../../../shared/services/http', () => ({
  http: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

vi.mock('../../identity/demo/isDemoAuthEnabled', () => ({
  isDemoAuthEnabled: false,
}))

vi.mock('../../ventas/api/ventasService', () => ({
  listDailySales: vi.fn(),
}))

function apiError(status: number, data: unknown) {
  return {
    isAxiosError: true,
    response: { status, data },
    config: { method: 'post', url: '/caja/retiros' },
  }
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

describe('caja service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads today movements and excludes transfers and non-cash withdrawals from physical cash', async () => {
    const today = todayInBogota()
    vi.mocked(http.get).mockResolvedValue({
      data: [
        { id: 1, fecha: today, hora: '09:00', tipo: 'Ingreso', medio_pago: 'Efectivo', monto: 100000 },
        { id: 2, fecha: today, hora: '10:00', tipo: 'Ingreso', medio_pago: 'Transferencia', monto: 50000 },
        { id: 3, fecha: today, hora: '11:00', tipo: 'Egreso', medio_pago: 'Efectivo', monto: 20000 },
        { id: 4, fecha: today, hora: '12:00', tipo: 'Egreso', medio_pago: 'Transferencia', monto: 3000 },
        { id: 5, fecha: '2000-01-01', hora: '12:00', tipo: 'Ingreso', medio_pago: 'Efectivo', monto: 999999 },
      ],
    } as never)

    await expect(listCashDashboard('local-1')).resolves.toMatchObject({
      cashSales: 100000,
      transfers: 50000,
      expenses: 23000,
      expectedCash: 80000,
      movements: expect.arrayContaining([
        expect.objectContaining({ id: '1', time: '09:00' }),
      ]),
    })
    expect(http.get).toHaveBeenCalledWith('/caja/movimientos', {
      params: { local: 'local-1', fecha: today },
      mycellSkipGlobalErrorToast: true,
    })
    const result = await listCashDashboard('local-1')
    expect(result.movements).toHaveLength(4)
  })

  it('subtracts only cash expenses from physical expected cash', () => {
    const movements: CashMovement[] = [
      { id: 'cash-sale', recordedAt: '2026-01-01T10:00:00-05:00', direction: 'income', concept: 'Venta', paymentMethodName: 'Efectivo', amount: 80000 },
      { id: 'transfer-sale', recordedAt: '2026-01-01T10:30:00-05:00', direction: 'income', concept: 'Venta', paymentMethodName: 'Transferencia', amount: 40000 },
      { id: 'cash-withdrawal', recordedAt: '2026-01-01T11:00:00-05:00', direction: 'expense', concept: 'Retiro', paymentMethodName: 'Efectivo', amount: 15000 },
      { id: 'transfer-expense', recordedAt: '2026-01-01T11:30:00-05:00', direction: 'expense', concept: 'Retiro', paymentMethodName: 'Transferencia', amount: 5000 },
    ]

    expect(summarizeCashDashboard(movements)).toMatchObject({
      cashSales: 80000,
      transfers: 40000,
      expenses: 20000,
      expectedCash: 65000,
    })
  })

  it('prevents cash withdrawals from exceeding the physical cash available', () => {
    let error: unknown
    try {
      validateCashWithdrawalAvailability(11000, 'Efectivo', 10000)
    } catch (caught) {
      error = caught
    }
    expect(error).toMatchObject({
      status: 400,
      fieldErrors: { amount: 'El monto supera el efectivo disponible en caja.' },
    })
    expect(() => validateCashWithdrawalAvailability(11000, 'Transferencia', 10000))
      .not.toThrow()
  })

  it('loads the full expected amount for a close, including transfers', async () => {
    vi.mocked(http.get).mockResolvedValue({ data: { monto_esperado: 159900 } } as never)

    await expect(getCashExpectedForClose('local-1')).resolves.toBe(159900)
    expect(http.get).toHaveBeenCalledWith('/caja/esperado', {
      params: { local: 'local-1' },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('loads closure history with the local and difference details', async () => {
    vi.mocked(http.get).mockResolvedValue({
      data: {
        cierres: [{
          id_cierre: 7,
          id_local: 'local-1',
          local: 'Local Centro',
          fecha_cierre: todayInBogota(),
          monto_esperado: 85000,
          monto_contado: 84900,
          diferencia: -100,
          cerrado_por: { nombre: 'Laura Gómez' },
        }],
      },
    } as never)

    await expect(listCashClosures('local-1')).resolves.toMatchObject([{
      id: '7',
      localId: 'local-1',
      localName: 'Local Centro',
      expectedAmount: 85000,
      countedAmount: 84900,
      difference: -100,
      closedBy: 'Laura Gómez',
    }])
    expect(http.get).toHaveBeenCalledWith('/caja/cierres', {
      params: { local: 'local-1' },
      mycellSkipGlobalErrorToast: true,
    })
  })

  it('registers a counted total and calculates the difference', async () => {
    vi.mocked(http.post).mockResolvedValue({ data: { id_cierre: 9 } } as never)

    await expect(registerCashClosure({
      localId: 'local-1',
      countedAmount: 99900,
    }, 100000, {
      localName: 'Local Centro',
      closedBy: 'Laura Gómez',
    })).resolves.toMatchObject({
      id: '9',
      localId: 'local-1',
      expectedAmount: 100000,
      countedAmount: 99900,
      difference: -100,
      closedBy: 'Laura Gómez',
    })
    expect(http.post).toHaveBeenCalledWith('/caja/cierres', {
      id_local: 'local-1',
      monto_contado: 99900,
    }, { mycellSkipGlobalErrorToast: true })
  })

  it('maps an existing daily close to a specific conflict error', async () => {
    vi.mocked(http.post).mockRejectedValue(apiError(409, { message: 'Conflict' }) as never)

    await expect(registerCashClosure({
      localId: 'local-1',
      countedAmount: 100000,
    }, 100000, {
      localName: 'Local Centro',
      closedBy: 'Laura Gómez',
    })).rejects.toMatchObject({
      status: 409,
      message: 'Ya existe un cierre para hoy.',
    })
  })

  it('maps counted amount validation errors to the close input', async () => {
    vi.mocked(http.post).mockRejectedValue(apiError(400, {
      errors: [{ loc: ['body', 'monto_contado'], msg: 'Ingresa un monto válido.' }],
    }) as never)

    await expect(registerCashClosure({
      localId: 'local-1',
      countedAmount: 100000,
    }, 100000, {
      localName: 'Local Centro',
      closedBy: 'Laura Gómez',
    })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { countedAmount: 'Ingresa un monto válido.' },
    })
  })

  it('registers a withdrawal with the selected local, amount, and payment method', async () => {
    vi.mocked(http.post).mockResolvedValue({ status: 201 } as never)
    const request = {
      localId: 'local-1',
      amount: 12000,
      paymentMethodId: 'payment-cash',
      description: 'Consignación',
    }

    await expect(registerWithdrawal(request, {
      paymentMethodName: 'Efectivo',
      concept: 'Retiro del Dueño · Consignación',
    })).resolves.toMatchObject({
      direction: 'expense',
      amount: 12000,
      paymentMethodName: 'Efectivo',
    })
    expect(http.post).toHaveBeenCalledWith('/caja/retiros', {
      id_local: 'local-1',
      monto: 12000,
      id_medio_pago: 'payment-cash',
      descripcion: 'Consignación',
    }, { mycellSkipGlobalErrorToast: true })
  })

  it('rejects invalid withdrawal amounts without sending a request', async () => {
    await expect(registerWithdrawal({
      localId: 'local-1',
      amount: 0,
      paymentMethodId: 'payment-cash',
      description: '',
    }, {
      paymentMethodName: 'Efectivo',
      concept: 'Retiro del Encargado',
    })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { amount: 'Ingresa un monto mayor a $0.' },
    })
    expect(http.post).not.toHaveBeenCalled()
  })

  it('maps bad-request fields and keeps server errors retryable', async () => {
    vi.mocked(http.post).mockRejectedValueOnce(apiError(400, {
      errors: [{ loc: ['body', 'monto'], msg: 'El monto no es válido.' }],
    }) as never)
    vi.mocked(http.post).mockRejectedValueOnce(apiError(500, {
      message: 'Sensitive backend detail',
    }) as never)
    const request = {
      localId: 'local-1',
      amount: 12000,
      paymentMethodId: 'payment-cash',
      description: '',
    }
    const metadata = { paymentMethodName: 'Efectivo', concept: 'Retiro del Dueño' }

    await expect(registerWithdrawal(request, metadata)).rejects.toMatchObject({
      status: 400,
      fieldErrors: { amount: 'El monto no es válido.' },
    })
    await expect(registerWithdrawal(request, metadata)).rejects.toMatchObject({
      status: 500,
      message: 'No fue posible registrar el retiro. Intenta de nuevo.',
    })
  })
})
