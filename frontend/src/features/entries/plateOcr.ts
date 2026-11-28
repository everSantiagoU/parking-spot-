import languageUrl from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url'
import workerUrl from 'tesseract.js/dist/worker.min.js?url'
import coreUrl from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'

export function normalizePlateCandidate(text: string) {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/[\s-]+/g, ''))
  const plates = new Set(lines.filter((line) => /^[A-Za-z]{3}[0-9]{2}[0-9A-Za-z]$/.test(line))
    .map((line) => line.toUpperCase()))
  return plates.size === 1 ? [...plates][0] : null
}

export function capturePlateRegion(video: HTMLVideoElement, guide: HTMLElement) {
  // Match the centered object-cover preview, including the part clipped by its box.
  const preview = video.getBoundingClientRect()
  const region = guide.getBoundingClientRect()
  const scale = Math.max(preview.width / video.videoWidth, preview.height / video.videoHeight)
  const imageLeft = preview.left + (preview.width - video.videoWidth * scale) / 2
  const imageTop = preview.top + (preview.height - video.videoHeight * scale) / 2
  const x = (Math.max(region.left, preview.left) - imageLeft) / scale
  const y = (Math.max(region.top, preview.top) - imageTop) / scale
  const width = (Math.min(region.right, preview.right) - Math.max(region.left, preview.left)) / scale
  const height = (Math.min(region.bottom, preview.bottom) - Math.max(region.top, preview.top)) / scale
  if (!(width >= 1 && height >= 1 && Number.isFinite(scale) && scale > 0)) {
    throw new Error('El recuadro de captura no está disponible.')
  }

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No se pudo preparar la captura.')
  context.drawImage(video, x, y, width, height, 0, 0, canvas.width, canvas.height)
  return canvas
}

function lastAbove(counts: Uint32Array, threshold: number) {
  for (let index = counts.length - 1; index >= 0; index--) {
    if (counts[index] > threshold) return index
  }
  return -1
}

const alignedStrips = new WeakSet<HTMLCanvasElement>()

export function hasAlignedGlyphs(canvas: HTMLCanvasElement) {
  return alignedStrips.has(canvas)
}

export function focusYellowPlate(canvas: HTMLCanvasElement) {
  const { width, height } = canvas
  const context = canvas.getContext('2d')
  if (!context) return canvas

  const { data } = context.getImageData(0, 0, width, height)
  const rows = new Uint32Array(height)
  const columns = new Uint32Array(width)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = (y * width + x) * 4
      const [red, green, blue] = [data[pixel], data[pixel + 1], data[pixel + 2]]
      if (red > 100 && green > 80 && red - blue > 45 && green - blue > 20) {
        rows[y]++
        columns[x]++
      }
    }
  }

  const top = rows.findIndex((count) => count > width * 0.14)
  const bottom = lastAbove(rows, width * 0.14)
  const left = columns.findIndex((count) => count > height * 0.14)
  const right = lastAbove(columns, height * 0.14)
  if (top < 0 || left < 0 || bottom - top < height * 0.2 || right - left < width * 0.25) return canvas

  const crop = document.createElement('canvas')
  crop.width = right - left + 1
  crop.height = bottom - top + 1
  const cropContext = crop.getContext('2d')
  if (!cropContext) return canvas
  cropContext.drawImage(canvas, left, top, crop.width, crop.height, 0, 0, crop.width, crop.height)
  // Separate tall characters from the border, emblem and smaller city text.
  const pixels = cropContext.getImageData(0, 0, crop.width, crop.height)
  const mask = new Uint8Array(crop.width * crop.height)
  for (let index = 0; index < mask.length; index++) {
    const offset = index * 4
    const value = pixels.data[offset] * 0.299 + pixels.data[offset + 1] * 0.587 + pixels.data[offset + 2] * 0.114
    mask[index] = value < 88 ? 1 : 0
  }

  const queue = new Uint32Array(mask.length)
  const glyphs = []
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== 1) continue
    let count = 1
    queue[0] = start
    mask[start] = 0
    let minX = crop.width
    let maxX = 0
    let minY = crop.height
    let maxY = 0
    function enqueue(index: number) {
      if (mask[index] !== 1) return
      mask[index] = 0
      queue[count++] = index
    }
    for (let index = 0; index < count; index++) {
      const position = queue[index]
      const x = position % crop.width
      const y = Math.floor(position / crop.width)
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
      if (x > 0) enqueue(position - 1)
      if (x + 1 < crop.width) enqueue(position + 1)
      if (y > 0) enqueue(position - crop.width)
      if (y + 1 < crop.height) enqueue(position + crop.width)
    }
    const glyphHeight = maxY - minY + 1
    const glyphWidth = maxX - minX + 1
    if (glyphHeight < crop.height * 0.23 || glyphHeight > crop.height * 0.8
      || glyphWidth > crop.width * 0.24 || glyphWidth < 3) continue
    glyphs.push({ x: minX, y: minY, width: glyphWidth, height: glyphHeight })
    for (let index = 0; index < count; index++) mask[queue[index]] = 2
  }
  if (glyphs.length < 5) return canvas

  for (let index = 0; index < mask.length; index++) {
    const offset = index * 4
    const color = mask[index] === 2 ? 0 : 255
    pixels.data[offset] = color
    pixels.data[offset + 1] = color
    pixels.data[offset + 2] = color
  }
  cropContext.putImageData(pixels, 0, 0)
  const baselines = glyphs.map((glyph) => glyph.y + glyph.height).sort((a, b) => a - b)
  const baseline = baselines[Math.floor(baselines.length / 2)]
  const row = glyphs.filter((glyph) => glyph.y > 0
    && Math.abs(glyph.y + glyph.height - baseline) < glyph.height * 0.25)
  if (row.length !== 6) return crop
  // Align and space the six glyphs so the emblem and perspective do not alter segmentation.
  const strip = document.createElement('canvas')
  strip.width = 6 * 64
  strip.height = 84
  const line = strip.getContext('2d')!
  line.fillStyle = 'white'
  line.fillRect(0, 0, strip.width, strip.height)
  row.sort((a, b) => a.x - b.x).forEach((glyph, index) => {
    const scaledWidth = Math.min(56, 60 * glyph.width / glyph.height)
    line.drawImage(crop, glyph.x, glyph.y, glyph.width, glyph.height,
      index * 64 + (64 - scaledWidth) / 2, 10, scaledWidth, 64)
  })
  alignedStrips.add(strip)
  return strip
}

// Count enclosed white regions in an aligned digit. Ignore tiny gaps from reflections.
export function digitAlphabet(canvas: HTMLCanvasElement, position: number) {
  const width = canvas.width / 6
  const height = canvas.height
  const { data } = canvas.getContext('2d')!.getImageData(position * width, 0, width, height)
  const white = new Uint8Array(width * height)
  for (let i = 0; i < white.length; i++) white[i] = Number(data[i * 4] > 160)
  let holes = 0
  for (let start = 0; start < white.length; start++) {
    if (!white[start]) continue
    const queue = [start]
    white[start] = 0
    let touchesEdge = false
    for (let i = 0; i < queue.length; i++) {
      const pixel = queue[i]
      const x = pixel % width
      if (x === 0 || x === width - 1 || pixel < width || pixel >= white.length - width) touchesEdge = true
      for (const next of [x > 0 ? pixel - 1 : -1, x < width - 1 ? pixel + 1 : -1, pixel - width, pixel + width]) {
        if (white[next]) {
          white[next] = 0
          queue.push(next)
        }
      }
    }
    if (!touchesEdge && queue.length >= 15) holes++
  }
  if (holes === 1) return '012345679'
  if (holes === 2) return '012345789'
  return '0123456789'
}

type OcrAction = 'load' | 'loadLanguage' | 'initialize' | 'setParameters' | 'recognize'

export function createPlateOcr() {
  // Own the native Tesseract.js 7 worker so it can be terminated even during initialization.
  const worker = new Worker(workerUrl)
  const lifetime = new AbortController()
  let nextJob = 0
  let initialized = false
  let workerFailure: Error | undefined
  let pending: { id: string; finish: (data: unknown, error?: Error) => void } | undefined

  worker.onmessage = ({ data }) => {
    if (!pending || data.jobId !== pending.id) return
    if (data.status === 'resolve') pending.finish(data.data)
    if (data.status === 'reject') pending.finish(undefined, new Error(String(data.data)))
  }
  function failWorker(error: Error) {
    workerFailure = error
    pending?.finish(undefined, error)
  }
  worker.onerror = (event) => failWorker(new Error(event.message))
  worker.onmessageerror = () => failWorker(new Error('Respuesta OCR ilegible.'))

  function request(action: OcrAction, payload: object, transfer: Transferable[] = []) {
    lifetime.signal.throwIfAborted()
    if (workerFailure) throw workerFailure
    return new Promise<unknown>((resolve, reject) => {
      const id = String(++nextJob)
      const timeout = setTimeout(() => finish(undefined, new Error('El OCR no respondió a tiempo.')), 60_000)
      function finish(data: unknown, error?: Error) {
        clearTimeout(timeout)
        pending = undefined
        if (error) reject(error)
        else resolve(data)
      }
      pending = { id, finish }
      try {
        worker.postMessage({ workerId: 'plate-ocr', jobId: id, action, payload }, transfer)
      } catch (error) {
        finish(undefined, error instanceof Error ? error : new Error(String(error)))
      }
    })
  }

  return {
    async recognize(canvas: HTMLCanvasElement, singleLine = false, group?: 'prefix' | 'suffix', alphabet?: string) {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((image) => image ? resolve(image) : reject(new Error('Captura vacía.')), 'image/png')
      })
      if (!initialized) {
        const [, response] = await Promise.all([
          request('load', {
            options: { lstmOnly: true, corePath: new URL(coreUrl, document.baseURI).href },
          }),
          fetch(languageUrl, { signal: lifetime.signal }),
        ])
        if (!response.ok) throw new Error('No se pudo cargar el idioma del OCR.')
        const model = await response.arrayBuffer()
        await request('loadLanguage', {
          langs: [{ code: 'eng', data: new Uint8Array(model) }],
          options: { cacheMethod: 'none', lstmOnly: true },
        }, [model])
        await request('initialize', { langs: 'eng', oem: 1 })
        await request('setParameters', {
          params: { tessedit_pageseg_mode: '11', tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' },
        })
        initialized = true
      }
      const image = await blob.arrayBuffer()
      const result = await request('recognize', {
        image: new Uint8Array(image), options: group ? {
          tessedit_pageseg_mode: '7',
          tessedit_char_whitelist: alphabet ?? (group === 'prefix' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'),
          rectangle: { left: group === 'prefix' ? 0 : canvas.width / 2, top: 0, width: canvas.width / 2, height: canvas.height },
        } : singleLine ? { tessedit_pageseg_mode: '7' } : {}, output: { text: true },
      }, [image]) as { text: string }
      return result.text
    },
    dispose() {
      lifetime.abort()
      worker.terminate()
      pending?.finish(undefined, lifetime.signal.reason)
    },
  }
}
