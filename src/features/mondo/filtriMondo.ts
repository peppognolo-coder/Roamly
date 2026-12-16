import type { Modalita, MondoStats } from './types'
import type { GeoData } from './geo'

/** Cosa accendere sulla mappa. Dipende solo dalle visite e dalla modalità: niente è salvato. */
export interface FiltriMondo {
  /** Paesi pieni (luce piena) */
  accesi: string[]
  /** Paesi con regioni, in modalità percentuale: velo leggero, il resto lo fanno le regioni */
  velati: string[]
  /** Regioni visitate come "Paese|Regione" (solo modalità percentuale) */
  regioni: string[]
  /** Paesi di cui mostrare i confini delle regioni */
  paesiConRegioni: string[]
}

export function filtriMondo(s: MondoStats, g: GeoData, modalita: Modalita): FiltriMondo {
  const conRegioni = s.paesi.filter(c => g.regioniPerPaese[c])
  const senzaRegioni = s.paesi.filter(c => !g.regioniPerPaese[c])
  if (modalita === 'semplice') {
    return { accesi: s.paesi, velati: [], regioni: [], paesiConRegioni: [] }
  }
  const regioni: string[] = []
  for (const c of conRegioni) s.perPaese[c].forEach(r => regioni.push(`${c}|${r}`))
  // in percentuale un paese senza dati sulle regioni vale il 100% alla prima visita: resta acceso
  return { accesi: senzaRegioni, velati: conRegioni, regioni, paesiConRegioni: conRegioni }
}
