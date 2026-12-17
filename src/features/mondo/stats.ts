import type { Modalita, MondoStats, Visita } from './types'
import { continenteDi, type GeoData } from './geo'

export const haversineKm = (a: [number, number], b: [number, number]) => {
  const R = 6371, r = Math.PI / 180
  const dl = (b[1] - a[1]) * r, dn = (b[0] - a[0]) * r
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dn / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(x))
}

export function calcolaStats(visite: Visita[], g: GeoData, modalita: Modalita): MondoStats {
  const perPaese: Record<string, Set<string>> = {}
  visite.forEach(v => { (perPaese[v.paese] ??= new Set()).add(v.regione ?? '*') })
  // km in linea d'aria tra le visite VERE in ordine di data (i luoghi "già stato" non hanno data né percorso) (sort stabile: a parità di data vale l'ordine di inserimento)
  const ord = visite.filter(v => !v.passata).sort((a, b) => a.visitata_il.localeCompare(b.visitata_il))
  let km = 0
  for (let i = 1; i < ord.length; i++) km += haversineKm([ord[i - 1].lng, ord[i - 1].lat], [ord[i].lng, ord[i].lat])
  const paesi = Object.keys(perPaese)
  const tot = g.regioniPerPaese
  const percentuale: Record<string, number> = {}
  paesi.forEach(c => { percentuale[c] = tot[c] ? perPaese[c].size / tot[c] : 1 })
  const conMeta = paesi.filter(c => tot[c])
  const totalePaesi = g.mondo.length
  return {
    km, paesi, perPaese, percentuale,
    regioni: paesi.reduce((a, c) => a + (tot[c] ? perPaese[c].size : 0), 0),
    continenti: new Set(paesi.map(c => continenteDi(g, c)).filter(Boolean)).size,
    maxPercentuale: Math.max(0, ...conMeta.map(c => percentuale[c])),
    paesiCompleti: paesi.filter(c => tot[c] >= 3 && percentuale[c] >= 1).length,
    alba: visite.some(v => v.ora != null && v.ora >= 5 && v.ora <= 7.6),
    notte: visite.some(v => v.ora != null && (v.ora >= 22 || v.ora < 4)),
    visite: visite.filter(v => !v.passata).length, passate: visite.filter(v => v.passata).length, totalePaesi,
    punteggioMondo: (modalita === 'semplice' ? paesi.length : paesi.reduce((a, c) => a + percentuale[c], 0)) / totalePaesi,
  }
}

export const LIVELLI: [string, number][] = [['Turista', 0], ['Viaggiatore', 300], ['Esploratore', 800], ['Globetrotter', 1600], ['Leggenda', 3000]]
export function livello(s: MondoStats, badgeSbloccati: number) {
  const punti = s.paesi.length * 50 + s.regioni * 10 + Math.floor(s.km / 50) + badgeSbloccati * 40
  let i = 0; LIVELLI.forEach((l, k) => { if (punti >= l[1]) i = k })
  const next = LIVELLI[i + 1]
  return { punti, indice: i, nome: LIVELLI[i][0], prossimo: next?.[1] ?? null, avanzamento: next ? (punti - LIVELLI[i][1]) / (next[1] - LIVELLI[i][1]) : 1 }
}
