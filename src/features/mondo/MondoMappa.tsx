import { useEffect, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import type { FilterSpecification, GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { GeoData } from './geo'
import type { FiltriMondo } from './filtriMondo'
import type { Visita } from './types'
import { MappaNonDisponibile } from './MappaBoundary'

// ============================================================
// ROAMLY — MondoMappa
// Globo MapLibre: paesi bloccati scuri, visitati accesi. Imperativo di proposito
// (layer e filtri, come nel prototipo). Sfondo scuro SOLO qui dentro.
// Dati: Natural Earth (pubblico dominio) da /data, scaricati dalla rete.
// ============================================================

const BLOCCATO = '#0c1a23'
const BORDO = '#18323d'
const LUCE = '#2dd4bf'
const NESSUNO: FilterSpecification = ['in', ['get', 'n'], ['literal', []]]

const fN = (l: string[]): FilterSpecification => ['in', ['get', 'n'], ['literal', l]]
const fC = (l: string[]): FilterSpecification => ['in', ['get', 'c'], ['literal', l]]
const fR = (l: string[]): FilterSpecification => ['in', ['concat', ['get', 'c'], '|', ['get', 'r']], ['literal', l]]

interface Props {
  geo: GeoData
  filtri: FiltriMondo
  visite: Visita[]
  onPaese: (nome: string) => void
}

const riduciMovimento = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function MondoMappa({ geo, filtri, visite, onPaese }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const mappa = useRef<maplibregl.Map | null>(null)
  const [pronta, setPronta] = useState(false)
  const [nonDisponibile, setNonDisponibile] = useState(false)
  const onPaeseRef = useRef(onPaese)
  onPaeseRef.current = onPaese
  const ultimo = visite[visite.length - 1]

  // Creazione della mappa (una volta sola)
  useEffect(() => {
    if (!box.current || nonDisponibile) return
    const centro: [number, number] = ultimo ? [ultimo.lng, ultimo.lat] : [10, 40]
    let map: maplibregl.Map
    try {
    map = new maplibregl.Map({
      container: box.current,
      center: centro,
      zoom: ultimo ? 3 : 2.3,
      attributionControl: false,
      style: {
        version: 8,
        projection: { type: 'globe' },
        sources: {},
        layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#04101a' } }],
        sky: {
          'sky-color': '#0b3b46', 'horizon-color': LUCE, 'fog-color': '#050d14',
          'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5, 'fog-ground-blend': 0.2,
          'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 4, 1, 7, 0],
        },
      },
    })
    } catch (e) {
      // WebGL non disponibile (telefono molto vecchio, risparmio energetico, browser in modalità limitata)
      console.error('[Mondo] mappa non creata:', e)
      setNonDisponibile(true)
      return
    }
    map.on('webglcontextlost', () => setNonDisponibile(true))
    map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Natural Earth · MapLibre' }))
    if (riduciMovimento()) map.dragRotate.disable()

    map.on('load', () => {
      const fc = (features: unknown[]) => ({ type: 'FeatureCollection', features }) as GeoJSON.FeatureCollection
      map.addSource('mondo', { type: 'geojson', data: fc(geo.mondo) })
      map.addSource('europa', { type: 'geojson', data: fc(geo.europa) })
      map.addSource('reg', { type: 'geojson', data: fc(geo.regioni) })
      map.addSource('vis', { type: 'geojson', data: fc([]) })
      const W = { source: 'mondo', maxzoom: 3.5 }
      const E = { source: 'europa', minzoom: 3.5 }
      map.addLayer({ id: 'terra-w', type: 'fill', ...W, paint: { 'fill-color': BLOCCATO } })
      map.addLayer({ id: 'terra-e', type: 'fill', ...E, paint: { 'fill-color': BLOCCATO } })
      for (const [k, S] of [['w', W], ['e', E]] as const) {
        map.addLayer({ id: `tint-${k}`, type: 'fill', ...S, filter: NESSUNO, paint: { 'fill-color': LUCE, 'fill-opacity': 0.13 } })
        map.addLayer({ id: `lit-${k}`, type: 'fill', ...S, filter: NESSUNO, paint: { 'fill-color': LUCE, 'fill-opacity': 0.5 } })
      }
      map.addLayer({ id: 'reg-fill', type: 'fill', source: 'reg', filter: NESSUNO, paint: { 'fill-color': LUCE, 'fill-opacity': 0.62 } })
      map.addLayer({ id: 'reg-line', type: 'line', source: 'reg', filter: NESSUNO, paint: { 'line-color': '#5eead4', 'line-opacity': 0.45, 'line-width': 0.7 } })
      map.addLayer({ id: 'bordi-w', type: 'line', source: 'mondo', maxzoom: 3.5, paint: { 'line-color': BORDO, 'line-width': 0.7 } })
      map.addLayer({ id: 'bordi-e', type: 'line', source: 'europa', minzoom: 3.5, paint: { 'line-color': BORDO, 'line-width': 0.9 } })
      map.addLayer({ id: 'vis-g', type: 'circle', source: 'vis', paint: { 'circle-radius': 11, 'circle-color': LUCE, 'circle-opacity': 0.3, 'circle-blur': 0.8 } })
      map.addLayer({ id: 'vis', type: 'circle', source: 'vis', paint: { 'circle-radius': 3.6, 'circle-color': '#fff', 'circle-stroke-color': LUCE, 'circle-stroke-width': 2 } })
      map.on('click', (e) => {
        const f = map.queryRenderedFeatures(e.point, { layers: ['terra-w', 'terra-e'] })[0]
        const n = f?.properties?.n
        if (typeof n === 'string') onPaeseRef.current(n)
      })
      map.on('mouseenter', 'terra-w', () => { map.getCanvas().style.cursor = 'pointer' })
      map.on('mouseleave', 'terra-w', () => { map.getCanvas().style.cursor = '' })
      setPronta(true)
    })

    mappa.current = map
    return () => { map.remove(); mappa.current = null; setPronta(false) }
    // La mappa si crea una volta: filtri e visite si aggiornano nell'effetto sotto.
  }, [geo, nonDisponibile])

  // Aggiornamento di filtri e punti: nessun ricaricamento della mappa
  useEffect(() => {
    const map = mappa.current
    if (!map || !pronta) return
    for (const k of ['w', 'e']) {
      map.setFilter(`lit-${k}`, fN(filtri.accesi))
      map.setFilter(`tint-${k}`, fN(filtri.velati))
    }
    map.setFilter('reg-fill', fR(filtri.regioni))
    map.setFilter('reg-line', fC(filtri.paesiConRegioni))
    ;(map.getSource('vis') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: visite.map(v => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [v.lng, v.lat] } })),
    })
  }, [filtri, visite, pronta])

  if (nonDisponibile) return <MappaNonDisponibile onRiprova={() => setNonDisponibile(false)} />

  return (
    <div
      ref={box}
      className="w-full h-full"
      role="img"
      aria-label="Globo con i paesi visitati. L'elenco dei paesi qui sotto riporta le stesse informazioni."
    />
  )
}
