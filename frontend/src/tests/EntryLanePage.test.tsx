// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OPERATOR, TestApp, type FakeResponse } from './support/testApp'

const recognize = vi.fn<() => Promise<string>>()
vi.mock('../features/entries/plateOcr', async (importOriginal) => ({
  ...await importOriginal<typeof import('../features/entries/plateOcr')>(),
  createPlateOcr: () => ({ recognize, dispose: vi.fn() }),
  capturePlateRegion: () => document.createElement('canvas'),
}))

// HU-10, HU-11 y HU-13 en el carril de entrada: resultado autorizado, LLENO, ingreso activo y acceso denegado.
const ENTRY = '/api/v1/entries/manual'
let app: TestApp

beforeEach(() => { app = new TestApp() })
afterEach(async () => {
  await app.unmount()
  vi.restoreAllMocks()
  recognize.mockReset()
})

async function registerEntry(plate: string) {
  await app.render('/operator/entry', OPERATOR)
  await app.type('#entry-plate', plate)
  await app.submit()
}

describe('carril de entrada', () => {
  it('registra la placa digitada (origen MANUAL) y confirma el ingreso autorizado', async () => {
    let sent: unknown
    app.on('POST', ENTRY, (init) => {
      sent = JSON.parse(String(init.body))
      return { status: 201, body: { resultado: 'AUTORIZADO', barreraAbierta: true, plate: 'ABC123' } }
    })

    await registerEntry('abc123')

    expect(sent).toEqual({ plate: 'ABC123' })
    expect(app.role('status').join(' ')).toContain('ABC123 · Ingreso autorizado.')
    expect(app.container.querySelector('a[href="/operator/charges"]')).not.toBeNull()
  })

  it('HU-13: sin cupo muestra LLENO y no confirma el ingreso', async () => {
    app.on('POST', ENTRY, {
      status: 409, body: { resultado: 'LLENO', motivo: 'LLENO', barreraAbierta: false, plate: 'ABC123' },
    })

    await registerEntry('ABC123')

    expect(app.role('alert')).toEqual(['No hay cupo disponible para este tipo de vehículo.'])
    expect(app.text()).not.toContain('Ingreso autorizado.')
  })

  it('una placa con ingreso activo se rechaza con su motivo', async () => {
    app.on('POST', ENTRY, {
      status: 409, body: { resultado: 'INGRESO_ACTIVO', motivo: 'INGRESO_ACTIVO', barreraAbierta: false },
    })

    await registerEntry('ABC123')

    expect(app.role('alert')).toEqual(['La placa ya tiene un ingreso activo en esta sede.'])
  })

  it('no confirma el ingreso si el backend no autoriza explícitamente la barrera', async () => {
    app.on('POST', ENTRY, { status: 201, body: { resultado: 'AUTORIZADO', barreraAbierta: false, plate: 'ABC123' } })

    await registerEntry('ABC123')

    expect(app.role('alert')).toEqual(['El servidor no confirmó el registro del ingreso.'])
  })

  it('una placa inválida muestra el mensaje del backend', async () => {
    const message = 'La placa debe tener el formato ABC123 (carro) o ABC12D (moto).'
    app.on('POST', ENTRY, { status: 400, body: { code: 'INVALID_PLATE', message } })

    await registerEntry('AB123')

    expect(app.role('alert')).toEqual([message])
  })
})

function button(label: string) {
  return [...app.container.querySelectorAll('button')].find((item) => item.textContent === label)!
}

function plateField() {
  return app.container.querySelector<HTMLInputElement>('#entry-plate')!
}

async function click(label: string) {
  await act(async () => button(label).click())
}

async function openCamera() {
  const track = Object.assign(new EventTarget(), { stop: vi.fn() })
  vi.spyOn(window, 'navigator', 'get').mockReturnValue({
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track], getVideoTracks: () => [track] }) },
  } as unknown as Navigator)
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  await app.render('/operator/entry', OPERATOR)
  const video = app.container.querySelector('video')!
  Object.defineProperties(video, {
    readyState: { value: HTMLMediaElement.HAVE_CURRENT_DATA },
    videoWidth: { value: 1280 },
    videoHeight: { value: 720 },
  })
  await click('Activar cámara')
}

async function captureCandidate() {
  recognize.mockResolvedValueOnce(' abc-123\n')
  await click('Capturar')
  expect(plateField().value).toBe('ABC123')
  expect(app.sent('POST', ENTRY)).toHaveLength(0)
}

function authorized(plate: string): FakeResponse {
  return { status: 201, body: { resultado: 'AUTORIZADO', barreraAbierta: true, plate } }
}

function expectEntry(plate: string) {
  const requests = app.sent('POST', ENTRY)
  expect(requests).toHaveLength(1)
  expect(JSON.parse(String(requests[0].init.body))).toEqual({ plate })
}

describe('HU-30: confirmación de placa capturada', () => {
  it.each([
    ['CP-HU-30-E01', 'ABC123'],
    ['CP-HU-30-E02', 'ABC128'],
  ])('%s registra la placa final %s al confirmar', async (_, plate) => {
    app.on('POST', ENTRY, authorized(plate))
    await openCamera()
    await captureCandidate()
    if (plate === 'ABC128') await app.type('#entry-plate', ' abc128 ')
    expect(app.sent('POST', ENTRY)).toHaveLength(0)

    await click('Registrar ingreso')

    expectEntry(plate)
    expect(app.role('status')).toContain(`${plate} · Ingreso autorizado.`)
  })

  it('CP-HU-30-X01 no registra si el operador abandona el carril', async () => {
    await openCamera()
    await captureCandidate()
    await act(async () => app.container.querySelector<HTMLAnchorElement>('a[href="/operator"]')!.click())

    expect(plateField()).toBeNull()
    expect(app.sent('POST', ENTRY)).toHaveLength(0)
  })

  it.each([
    {
      code: 'LLENO', plate: 'ABC123',
      response: { status: 409, body: { resultado: 'LLENO', motivo: 'LLENO', barreraAbierta: false } },
      message: 'No hay cupo disponible para este tipo de vehículo.',
    },
    {
      code: 'INGRESO_ACTIVO', plate: 'ABC123',
      response: { status: 409, body: { resultado: 'INGRESO_ACTIVO', motivo: 'INGRESO_ACTIVO', barreraAbierta: false } },
      message: 'La placa ya tiene un ingreso activo en esta sede.',
    },
    {
      code: 'INVALID_PLATE', plate: 'AB123',
      response: { status: 400, body: { code: 'INVALID_PLATE', message: 'Formato de placa inválido.' } },
      message: 'Formato de placa inválido.',
    },
  ])('CP-HU-30-X02 muestra $code sin confirmar el ingreso', async ({ code, plate, response, message }) => {
    app.on('POST', ENTRY, response)
    await openCamera()
    await captureCandidate()
    if (code === 'INVALID_PLATE') await app.type('#entry-plate', 'ab123')
    await click('Registrar ingreso')

    expectEntry(plate)
    expect(app.role('alert')).toEqual([message])
    expect(app.text()).not.toContain('Ingreso autorizado.')
  })

  it('CP-HU-30-X03 bloquea el doble envío y descarta el prellenado durante el registro', async () => {
    let resolveRequest!: (value: FakeResponse) => void
    let resolveCapture!: (value: string) => void
    const request = new Promise<FakeResponse>((resolve) => { resolveRequest = resolve })
    const capture = new Promise<string>((resolve) => { resolveCapture = resolve })
    app.on('POST', ENTRY, () => request)
    await openCamera()
    await captureCandidate()
    recognize.mockReturnValueOnce(capture)
    await click('Capturar')
    const submitButton = button('Registrar ingreso')
    await act(async () => {
      submitButton.click()
      submitButton.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(submitButton.disabled).toBe(true)
    expect(plateField().disabled).toBe(true)
    expectEntry('ABC123')
    await act(async () => resolveCapture('XYZ789'))
    expect(recognize).toHaveBeenCalledTimes(2)
    expect(plateField().value).toBe('ABC123')
    expectEntry('ABC123')

    await act(async () => resolveRequest(authorized('ABC124')))
    expect(plateField().disabled).toBe(false)
    expect(app.role('status')).toContain('ABC124 · Ingreso autorizado.')
    expectEntry('ABC123')
  })

  it('aplica de nuevo la misma candidata y limpia el mensaje de registro previo', async () => {
    app.on('POST', ENTRY, { status: 400, body: { code: 'INVALID_PLATE', message: 'Formato de placa inválido.' } })
    await openCamera()
    await captureCandidate()
    await app.type('#entry-plate', 'AB123')
    await click('Registrar ingreso')
    expect(app.role('alert')).toEqual(['Formato de placa inválido.'])

    recognize.mockResolvedValueOnce('ABC123')
    await click('Capturar')

    expect(plateField().value).toBe('ABC123')
    expect(app.role('alert')).toEqual([])
    expectEntry('AB123')
  })
})
