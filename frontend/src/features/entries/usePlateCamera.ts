import { useCallback, useEffect, useRef, useState } from 'react'
import { capturePlateRegion, createPlateOcr, digitAlphabet, focusYellowPlate, hasAlignedGlyphs, normalizePlateCandidate } from './plateOcr'

type CameraSession = {
  video: HTMLVideoElement
  stream?: MediaStream
  ocr?: ReturnType<typeof createPlateOcr>
  events: AbortController
  reading: boolean
}

function stopTracks(stream?: MediaStream) {
  stream?.getTracks().forEach((track) => track.stop())
}

function hasFrame(video: HTMLVideoElement) {
  return video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
    && video.videoWidth > 0 && video.videoHeight > 0
}

function cameraError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
      return 'Permiso de cámara denegado. Puedes digitar la placa o habilitar el permiso y volver a intentar.'
    }
    if (error.name === 'NotFoundError') {
      return 'No se encontró una cámara disponible. Puedes digitar la placa.'
    }
  }
  return 'No se pudo abrir la cámara. Comprueba que esté disponible o digita la placa.'
}

export function usePlateCamera(onCandidate: (plate: string) => void) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const guideRef = useRef<HTMLDivElement>(null)
  const current = useRef<CameraSession | null>(null)
  const [phase, setPhase] = useState<'off' | 'opening' | 'preview' | 'reading'>('off')
  const [ready, setReady] = useState(false)
  const [candidate, setCandidate] = useState<string | null>(null)
  const [error, setError] = useState('')

  const release = useCallback(() => {
    const session = current.current
    if (!session) return
    current.current = null
    session.events.abort()
    stopTracks(session.stream)
    session.video.srcObject = null
    session.ocr?.dispose()
  }, [])

  useEffect(() => release, [release])

  function deactivate() {
    release()
    setPhase('off')
    setReady(false)
    setCandidate(null)
    setError('')
  }

  function previewFailed() {
    if (!current.current?.stream) return
    deactivate()
    setError('La cámara dejó de estar disponible. Puedes activarla de nuevo o digitar la placa.')
  }

  async function activate() {
    const video = videoRef.current
    if (!video || current.current) return
    setError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('El navegador no puede acceder a la cámara. Abre Parking Spot en localhost o HTTPS, o digita la placa.')
      return
    }
    const session: CameraSession = { video, reading: false, events: new AbortController() }
    current.current = session
    setPhase('opening')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      if (current.current !== session) {
        stopTracks(stream)
        return
      }
      session.stream = stream
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended', previewFailed, { signal: session.events.signal })
      }
      video.srcObject = stream
      setPhase('preview')
      await video.play()
      if (current.current === session) setReady(hasFrame(video))
    } catch (failure) {
      if (current.current === session) {
        deactivate()
        setError(cameraError(failure))
      }
    }
  }

  function updateReadiness() {
    const session = current.current
    setReady(Boolean(session?.stream && hasFrame(session.video)))
  }

  async function capture() {
    const session = current.current
    const guide = guideRef.current
    if (!session?.stream || !guide || session.reading || !hasFrame(session.video)) return

    session.reading = true
    setPhase('reading')
    setCandidate(null)
    setError('')
    try {
      const image = capturePlateRegion(session.video, guide)
      session.ocr ??= createPlateOcr()
      const focused = focusYellowPlate(image)
      let plate = normalizePlateCandidate(await session.ocr.recognize(focused, focused !== image))
      if (current.current !== session) return
      if (hasAlignedGlyphs(focused)) {
        const prefix = await session.ocr.recognize(focused, true, 'prefix')
        if (current.current !== session) return
        const suffix = await session.ocr.recognize(focused, true, 'suffix')
        if (current.current !== session) return
        let grouped = normalizePlateCandidate(prefix.trim() + suffix.trim())
        if (grouped) {
          for (let index = 3; index < grouped.length; index++) {
            if (!'68'.includes(grouped[index])) continue
            const alphabet = digitAlphabet(focused, index)
            if (alphabet.includes(grouped[index])) continue
            const repeated = await session.ocr.recognize(focused, true, 'suffix', alphabet + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
            if (current.current !== session) return
            const checked = normalizePlateCandidate(prefix.trim() + repeated.trim())
            if (!checked || !'68'.includes(checked[index]) ||
              [...grouped].some((char, at) => at !== index && char !== checked[at])) {
              setError('Un dígito no se distingue con claridad. Mantén el celular quieto y vuelve a capturar.')
              return
            }
            grouped = checked
          }
        }
        if (grouped && plate && grouped !== plate) {
          setError('Las lecturas difieren. Mantén el celular quieto y vuelve a capturar.')
          return
        }
        plate = grouped ?? plate
      }
      if (!plate && focused !== image) {
        plate = normalizePlateCandidate(await session.ocr.recognize(image))
      }
      if (current.current !== session) return
      if (plate) {
        setCandidate(plate)
        onCandidate(plate)
      } else {
        setError('No se reconoció una placa válida. Alinea la placa y vuelve a capturar.')
      }
    } catch {
      if (current.current === session) {
        session.ocr?.dispose()
        session.ocr = undefined
        setError('No se pudo procesar la captura. Vuelve a capturar o digita la placa.')
      }
    } finally {
      if (current.current === session) {
        session.reading = false
        setPhase('preview')
      }
    }
  }

  return { videoRef, guideRef, phase, ready, candidate, error, activate, deactivate, capture, updateReadiness, previewFailed }
}
