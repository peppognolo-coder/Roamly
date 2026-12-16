import { useEffect, useRef, useState } from 'react'
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { X } from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import '@/styles/leaflet-overrides.css'

// ============================================================
// ROAMLY — ScegliPuntoMappa
// Foglio a tutto schermo per indicare a mano dove eri toccando la mappa.
// Nessuna chiamata a servizi esterni oltre alle tile di OpenStreetMap
// (già usate in tutta l'app): le coordinate scelte restano sul dispositivo
// finché non salvi il ricordo. Caricato in modo lazy: Leaflet pesa.
// ============================================================

interface Props {
  /** Punto già scelto (modifica), se presente */
  iniziale: { lat: number; lng: number } | null
  /** Dove centrare la mappa se non c'è un punto: es. la destinazione del viaggio */
  centro?: { lat: number; lng: number } | null
  onConferma: (lat: number, lng: number) => void
  onChiudi: () => void
}

const iconaPunto = L.divIcon({
  className: 'roamly-marker',
  html: `<div style="width:28px;height:28px;border-radius:50%;background:#FF6B4A;border:3px solid #fff;
    box-shadow:0 2px 8px rgba(12,42,61,.4)"></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
})

function Tocca({ onPunto }: { onPunto: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPunto(e.latlng.lat, e.latlng.lng) })
  return null
}

export default function ScegliPuntoMappa({ iniziale, centro, onConferma, onChiudi }: Props) {
  const [punto, setPunto] = useState<{ lat: number; lng: number } | null>(iniziale)
  const chiudiRef = useRef<HTMLButtonElement>(null)

  // Mondo intero se non sappiamo dove guardare: Europa come punto di partenza ragionevole per l'app
  const c = iniziale ?? centro ?? { lat: 45, lng: 10 }
  const zoom = iniziale ? 13 : centro ? 11 : 4

  useEffect(() => {
    chiudiRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onChiudi() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onChiudi])

  return (
    <div role="dialog" aria-modal="true" aria-label="Scegli il punto sulla mappa"
      className="fixed inset-0 z-[1200] bg-roamly-bg flex flex-col"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="flex items-center justify-between px-4 h-14 shrink-0">
        <h2 className="font-dm-sans font-semibold text-roamly-ink">Dove eri?</h2>
        <button ref={chiudiRef} type="button" onClick={onChiudi} aria-label="Chiudi la mappa"
          className="w-11 h-11 -mr-2 flex items-center justify-center rounded-full text-roamly-ink
            focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3">
          <X size={22} />
        </button>
      </div>

      <div className="flex-1 relative">
        <MapContainer center={[c.lat, c.lng]} zoom={zoom} className="absolute inset-0" scrollWheelZoom>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <Tocca onPunto={(lat, lng) => setPunto({ lat, lng })} />
          {punto && <Marker position={[punto.lat, punto.lng]} icon={iconaPunto} />}
        </MapContainer>
      </div>

      <div className="shrink-0 px-4 pt-3 bg-roamly-bg border-t border-roamly-g5"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
        <p className="font-dm-sans text-xs text-roamly-ink-soft mb-2" aria-live="polite">
          {punto ? 'Punto scelto. Toccane un altro per spostarlo.' : 'Tocca la mappa nel punto in cui eri.'}
        </p>
        <button type="button" disabled={!punto} onClick={() => punto && onConferma(punto.lat, punto.lng)}
          className="w-full h-12 rounded-full bg-roamly-ink text-white font-dm-sans font-semibold
            disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3">
          Usa questo punto
        </button>
      </div>
    </div>
  )
}
