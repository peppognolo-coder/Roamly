import type { Coord, Posizione } from './types'

/* Dati in /public/data (Natural Earth, pubblico dominio):
   - mondo.geojson   : 110m, paesi (n = nome, k = continente)
   - europa.geojson  : 50m, paesi europei per lo zoom (n = nome)
   - regioni.geojson : regioni/stati per 15 paesi (c = paese, r = regione)  */
export interface Feat { properties: Record<string, string>; geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] } }
export interface GeoData { mondo: Feat[]; europa: Feat[]; regioni: Feat[]; regioniPerPaese: Record<string, number> }

/** Costruisce i dati geografici dai tre GeoJSON (separato dal fetch: così è testabile senza rete). */
export function creaGeoData(
  mondo: { features: Feat[] }, europa: { features: Feat[] }, regioni: { features: Feat[] },
): GeoData {
  const regioniPerPaese: Record<string, number> = {}
  regioni.features.forEach(f => { regioniPerPaese[f.properties.c] = (regioniPerPaese[f.properties.c] ?? 0) + 1 })
  return { mondo: mondo.features, europa: europa.features, regioni: regioni.features, regioniPerPaese }
}

let cache: Promise<GeoData> | null = null
export function caricaGeo(): Promise<GeoData> {
  cache ??= Promise.all(['mondo', 'europa', 'regioni'].map(n =>
    fetch(`/data/${n}.geojson`).then(r => { if (!r.ok) throw new Error(`geojson ${n}: ${r.status}`); return r.json() }),
  ))
    .then(([m, e, r]) => creaGeoData(m, e, r))
    .catch(err => { cache = null; throw err }) // se fallisce si può riprovare
  return cache
}

const inRing = (p: Coord, r: number[][]) => {
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j]
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c
  }
  return c
}
const poligoni = (f: Feat): number[][][][] => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates as number[][][]] : (f.geometry.coordinates as number[][][][]))
const dentro = (p: Coord, f: Feat) =>
  poligoni(f).some(pl => inRing(p, pl[0]) && !pl.slice(1).some(h => inRing(p, h)))

// Il poligono più vicino (per punti in mare vicino alla costa: i confini sono semplificati)
function piuVicino(p: Coord, feats: Feat[]): Feat {
  const k = Math.cos((p[1] * Math.PI) / 180)
  let best = feats[0], bd = Infinity
  for (const f of feats) for (const pl of poligoni(f)) for (const c of pl[0]) {
    const d = ((c[0] - p[0]) * k) ** 2 + (c[1] - p[1]) ** 2
    if (d < bd) { bd = d; best = f }
  }
  return best
}

/** Da coordinate a { paese, regione }. regione è null se per il paese non abbiamo regioni. */
export function localizza(g: GeoData, lng: number, lat: number): Posizione {
  const p: Coord = [lng, lat]
  const r = g.regioni.find(f => dentro(p, f))
  if (r) return { paese: r.properties.c, regione: r.properties.r }
  const paese = (g.europa.find(f => dentro(p, f)) ?? g.mondo.find(f => dentro(p, f)) ?? piuVicino(p, g.mondo)).properties.n
  if (g.regioniPerPaese[paese]) {
    const rf = piuVicino(p, g.regioni.filter(f => f.properties.c === paese))
    return { paese, regione: rf.properties.r }
  }
  return { paese, regione: null }
}

/**
 * Un punto che cade DENTRO un paese o una regione (per salvare un "già stato" senza che l'utente tocchi la mappa).
 * Il centro del riquadro può cadere in mare o in un'altra regione (Italia, Cile, Hawaii…), quindi si prova una griglia
 * finché localizza() restituisce proprio quel luogo. Tutto in locale.
 */
export function puntoInterno(g: GeoData, paese: string, regione: string | null): Coord | null {
  const feat = regione
    ? g.regioni.find(f => f.properties.c === paese && f.properties.r === regione)
    : (g.europa.find(f => f.properties.n === paese) ?? g.mondo.find(f => f.properties.n === paese))
  if (!feat) return null
  const pts = poligoni(feat).flatMap(pl => pl[0])
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const ok = (p: Coord) => dentro(p, feat) && (() => { const l = localizza(g, p[0], p[1]); return l.paese === paese && (!regione || l.regione === regione) })()
  const centro: Coord = [(x0 + x1) / 2, (y0 + y1) / 2]
  if (ok(centro)) return centro
  // poligono più grande (le isole piccole non contano), poi griglia sul suo riquadro
  const grande = poligoni(feat).reduce((a, b) => (b[0].length > a[0].length ? b : a))[0]
  const gx = grande.map(p => p[0]), gy = grande.map(p => p[1])
  const [a0, a1, b0, b1] = [Math.min(...gx), Math.max(...gx), Math.min(...gy), Math.max(...gy)]
  for (const n of [5, 9, 17, 33]) for (let i = 1; i < n; i++) for (let j = 1; j < n; j++) {
    const p: Coord = [a0 + ((a1 - a0) * i) / n, b0 + ((b1 - b0) * j) / n]
    if (ok(p)) return p
  }
  return grande[0] ? [grande[0][0], grande[0][1]] : [x0, y0]
}

export const continenteDi = (g: GeoData, paese: string) => g.mondo.find(f => f.properties.n === paese)?.properties.k ?? null
