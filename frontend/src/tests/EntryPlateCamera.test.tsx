// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ROUTES } from '../app/router/routes'
import { EntryLanePage } from '../features/entries/EntryLanePage'
import { normalizePlateCandidate } from '../features/entries/plateOcr'

type Packet = { action: string; jobId: string; payload: unknown }

class MockOcrWorker {
  onmessage?: (event: { data: unknown }) => void
  terminate = vi.fn()
  postMessage = vi.fn((packet: Packet) => {
    void replyToOcr(packet).then(
      (data) => this.reply(packet, 'resolve', data),
      (error) => this.reply(packet, 'reject', String(error)),
    )
  })

  constructor() {
    workers.push(this)
  }

  reply(packet: Packet, status: string, data: unknown) {
    this.onmessage?.({ data: { jobId: packet.jobId, status, data } })
  }
}

let root: Root
let container: HTMLDivElement
let workers: MockOcrWorker[]
const replyToOcr = vi.fn<(packet: Packet) => Promise<unknown>>()
const recognize = vi.fn<() => Promise<{ text: string }>>()
const getUserMedia = vi.fn<() => Promise<MediaStream>>()
const fetchMock = vi.fn()
const drawImage = vi.fn()

function fakeStream() {
  const track = Object.assign(new EventTarget(), { stop: vi.fn() })
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream
  return { track, stream }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('Worker', MockOcrWorker)
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(window, 'navigator', 'get').mockReturnValue({
    mediaDevices: { getUserMedia },
  } as unknown as Navigator)
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage, getImageData: () => ({ data: new Uint8ClampedArray() }) } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
    callback({ arrayBuffer: async () => new ArrayBuffer(8) } as Blob)
  })
  fetchMock.mockImplementation(async (url: string) => {
    if (!/\.gz(?:\?|$)/.test(url)) throw new Error(`Solicitud inesperada a ${url}`)
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }
  })
  replyToOcr.mockImplementation(async ({ action }) => action === 'recognize' ? recognize() : {})
  workers = []
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

async function render() {
  await act(async () => root.render(
    <MemoryRouter initialEntries={[ROUTES.entry]}>
      <Routes>
        <Route path={ROUTES.entry} element={<EntryLanePage />} />
        <Route path={ROUTES.operator} element={<h1>Panel de operador</h1>} />
      </Routes>
    </MemoryRouter>,
  ))
}

function button(text: string) {
  return [...container.querySelectorAll('button')].find((item) => item.textContent === text)!
}

async function click(text: string) {
  await act(async () => button(text).click())
}

async function enablePreview(video: HTMLVideoElement) {
  Object.defineProperties(video, {
    videoWidth: { value: 1280 },
    videoHeight: { value: 720 },
    readyState: { value: HTMLMediaElement.HAVE_CURRENT_DATA },
  })
  vi.spyOn(video, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 50, 400, 300))
  vi.spyOn(video.nextElementSibling!, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 200, 75))
  await act(async () => video.dispatchEvent(new Event('loadeddata')))
}

async function openCamera() {
  const { track, stream } = fakeStream()
  getUserMedia.mockResolvedValueOnce(stream)
  await render()
  await click('Activar cámara')
  const video = container.querySelector('video')!
  expect(video.srcObject).toBe(stream)
  expect(video.parentElement?.hidden).toBe(false)
  expect(button('Capturar').disabled).toBe(true)
  await enablePreview(video)
  expect(button('Capturar').disabled).toBe(false)
  return { track, video }
}

async function typePlate(plate: string) {
  const input = container.querySelector<HTMLInputElement>('#entry-plate')!
  await act(async () => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    setValue.call(input, plate)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  return input
}

async function leaveLane() {
  await act(async () => container.querySelector<HTMLAnchorElement>(`a[href="${ROUTES.operator}"]`)!.click())
  expect(container.querySelector('h1')?.textContent).toBe('Panel de operador')
}

describe('cámara del carril de entrada', () => {
  it.each([
    ['CP-HU-29-E01', ' abc-123\n', 'ABC123'],
    ['CP-HU-29-E02', 'aBc 12d\n', 'ABC12D'],
  ])('%s muestra la candidata sin solicitar un ingreso ni actualizar ocupación', async (_, text, plate) => {
    recognize.mockResolvedValueOnce({ text })
    const { video } = await openCamera()
    expect(getUserMedia).toHaveBeenCalledWith({ video: true, audio: false })
    expect(workers).toHaveLength(0)
    expect(fetchMock).not.toHaveBeenCalled()
    const input = await typePlate('xyz789')

    await click('Capturar')
    expect(drawImage).toHaveBeenCalledWith(video, expect.closeTo(328), 120, 480, 180, 0, 0, 480, 180)
    expect(container.querySelector('[role="status"]')?.textContent).toContain(`Placa candidata ${plate}`)
    expect(input.value).toBe(plate)
    expect(button('Registrar ingreso').disabled).toBe(false)
    expect(fetchMock.mock.calls).toEqual([[expect.stringMatching(/\.gz(?:\?|$)/), { signal: expect.any(AbortSignal) }]])
    expect(workers[0].postMessage.mock.calls.map(([packet]) => packet.action)).toEqual([
      'load', 'loadLanguage', 'initialize', 'setParameters', 'recognize',
    ])
    expect(workers[0].postMessage.mock.calls[3][0].payload).toEqual({
      params: { tessedit_pageseg_mode: '11', tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' },
    })
  })

  it.each(['', 'ABCIO3', 'XABC123'])('CP-HU-29-X01 permite reintentar una lectura inválida (%j)', async (text) => {
    const failedRead = deferred<{ text: string }>()
    recognize.mockResolvedValueOnce({ text: 'ABC123' })
      .mockReturnValueOnce(failedRead.promise)
      .mockResolvedValueOnce({ text: 'ABC12D' })
    await openCamera()
    await click('Capturar')
    expect(container.textContent).toContain('Placa candidata ABC123')

    await act(async () => {
      button('Capturar').click()
      button('Capturar').click()
    })
    expect(recognize).toHaveBeenCalledTimes(2)
    expect(container.textContent).not.toContain('Placa candidata ABC123')
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Reconociendo')
    expect(button('Capturar').disabled).toBe(true)
    expect((await typePlate('xyz789')).value).toBe('XYZ789')

    await act(async () => failedRead.resolve({ text }))
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('vuelve a capturar')
    expect(container.querySelector<HTMLInputElement>('#entry-plate')?.value).toBe('XYZ789')
    expect(button('Capturar').disabled).toBe(false)
    await click('Capturar')
    expect(container.textContent).toContain('Placa candidata ABC12D')
    expect(container.querySelector('[role="alert"]')).toBeNull()
    expect(workers).toHaveLength(1)
  })

  it('CP-HU-29-X01 libera un worker fallido y vuelve a reconocer en la próxima captura', async () => {
    replyToOcr.mockRejectedValueOnce(new Error('Fallo al cargar el motor'))
    recognize.mockResolvedValueOnce({ text: 'ABC123' })
    await openCamera()
    await click('Capturar')
    expect(workers[0].terminate).toHaveBeenCalledOnce()
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('No se pudo procesar')
    expect(button('Capturar').disabled).toBe(false)
    await click('Capturar')
    expect(workers).toHaveLength(2)
    expect(container.textContent).toContain('Placa candidata ABC123')
  })

  it.each([
    ['NotAllowedError', 'Permiso de cámara denegado'],
    ['NotFoundError', 'No se encontró una cámara'],
    ['NotReadableError', 'No se pudo abrir la cámara'],
  ])('CP-HU-29-X02 conserva el formulario si la cámara falla con %s', async (name, message) => {
    getUserMedia.mockRejectedValueOnce(new DOMException('', name))
    await render()
    await click('Activar cámara')
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(message)
    expect(button('Activar cámara')).toBeTruthy()
    expect((await typePlate('abc123')).value).toBe('ABC123')
    expect(button('Registrar ingreso').disabled).toBe(false)
  })

  it('informa cuando el navegador carece de acceso a la API de cámara', async () => {
    vi.spyOn(window, 'navigator', 'get').mockReturnValue({} as Navigator)
    await render()
    await click('Activar cámara')
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('localhost o HTTPS')
    expect((await typePlate('abc123')).value).toBe('ABC123')
  })

  it.each(['desactivar', 'salir'])('CP-HU-29-X03 detiene la cámara concedida después de %s', async (action) => {
    const permission = deferred<MediaStream>()
    getUserMedia.mockReturnValueOnce(permission.promise)
    const { stream, track } = fakeStream()
    await render()
    await click('Activar cámara')
    expect(container.textContent).toContain('Esperando acceso a la cámara')
    if (action === 'salir') await leaveLane()
    else await click('Desactivar cámara')

    await act(async () => permission.resolve(stream))
    expect(track.stop).toHaveBeenCalledOnce()
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled()
  })

  it.each(['load', 'recognize'])('CP-HU-29-X03 libera pistas y descarta resultados durante %s', async (action) => {
    const read = deferred<{ text: string }>()
    replyToOcr.mockImplementation(async (packet) => packet.action === action ? read.promise : {})
    const { track, video } = await openCamera()
    await click('Capturar')
    expect(workers).toHaveLength(1)
    if (action === 'load') {
      await click('Desactivar cámara')
      expect(video.parentElement?.hidden).toBe(true)
    } else {
      await leaveLane()
    }
    expect(track.stop).toHaveBeenCalledOnce()
    expect(workers[0].terminate).toHaveBeenCalledOnce()
    expect(video.srcObject).toBeNull()
    await act(async () => read.resolve({ text: 'ABC123' }))
    expect(container.textContent).not.toContain('Placa candidata')
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })
})

it.each(['ABC12!', 'ABC1O3', 'AB012D', 'ABC1234', 'ABC.123'])(
  'rechaza %s sin corregir caracteres ambiguos ni aceptar fragmentos',
  (text) => expect(normalizePlateCandidate(text)).toBeNull(),
)

it('reconoce una placa completa junto al nombre de la ciudad', () => {
  expect(normalizePlateCandidate('OMG 650\nMEDELLIN')).toBe('OMG650')
  expect(normalizePlateCandidate('MEDELLIN\nABC 12D')).toBe('ABC12D')
  expect(normalizePlateCandidate('OMG650\nABC12D')).toBeNull()
})
