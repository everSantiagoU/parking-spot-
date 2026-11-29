import { usePlateCamera } from './usePlateCamera'

export function PlateCamera({ onCandidate }: { onCandidate: (plate: string) => void }) {
  const camera = usePlateCamera(onCandidate)
  const visible = camera.phase === 'preview' || camera.phase === 'reading'

  return (
    <section aria-labelledby="entry-camera-heading" className="mt-8 border-t border-slate-700 pt-5">
      <h2 id="entry-camera-heading" className="text-xl font-semibold">Lectura con cámara</h2>
      <p className="mt-2 text-slate-300">
        Muestra la placa en grande en el celular y coloca todos sus caracteres dentro del recuadro.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {camera.phase === 'off' ? (
          <button type="button" onClick={camera.activate}
            className="rounded-lg border border-teal-300 px-4 py-2 font-semibold text-teal-300">
            Activar cámara
          </button>
        ) : (
          <button type="button" onClick={camera.deactivate}
            className="rounded-lg border border-slate-600 px-4 py-2 font-semibold text-slate-200">
            Desactivar cámara
          </button>
        )}
        {visible && (
          <button type="button" onClick={camera.capture} disabled={!camera.ready || camera.phase === 'reading'}
            className="rounded-lg bg-teal-300 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50">
            Capturar
          </button>
        )}
      </div>

      <div hidden={!visible} className="relative mt-4 aspect-video overflow-hidden rounded-lg bg-slate-950">
        <video ref={camera.videoRef} muted playsInline aria-label="Vista previa de la cámara"
          className="absolute inset-0 h-full w-full object-cover object-center"
          onLoadedData={camera.updateReadiness} onCanPlay={camera.updateReadiness}
          onResize={camera.updateReadiness} onError={camera.previewFailed} />
        <div ref={camera.guideRef} aria-hidden="true"
          className="pointer-events-none absolute inset-x-[5%] inset-y-[18%] rounded-md ring-2 ring-teal-300" />
      </div>

      {camera.phase === 'opening' && <p role="status" className="mt-3">Esperando acceso a la cámara…</p>}
      {camera.phase === 'reading' && <p role="status" className="mt-3">Reconociendo la placa…</p>}
      {camera.candidate && (
        <p role="status" className="mt-3">
          Placa candidata <strong className="text-teal-300">{camera.candidate}</strong> · Revisa la lectura.
        </p>
      )}
      {camera.error && <p role="alert" className="mt-3 text-rose-300">{camera.error}</p>}
    </section>
  )
}
