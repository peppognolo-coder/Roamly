import type { NuovaVisita, OrigineVisita } from './schemas'
import type { Posizione } from './types'

export interface RicordoPosizione {
  id: string
  viaggio_id: string
  luogo: string | null
  lat: number | string | null
  lng: number | string | null
  data: string
}

/** Informazioni sulla posizione che il form raccoglie ma che non fanno parte del ricordo. */
export interface ExtraPosizione {
  origine?: OrigineVisita
  ora?: number | null
}

export interface VisitaEsistente {
  origine: OrigineVisita
  ora: number | null
}

export const NOME_PUNTO_SENZA_NOME = 'Punto sulla mappa'

/** Dalla posizione di un ricordo al payload di una visita. Pura, quindi testabile. */
export function costruisciVisita(
  r: RicordoPosizione,
  pos: Posizione,
  extra?: ExtraPosizione,
  esistente?: VisitaEsistente | null,
): NuovaVisita {
  const nome = (r.luogo?.split(',')[0] ?? '').trim() || NOME_PUNTO_SENZA_NOME
  return {
    nome: nome.slice(0, 200),
    lat: Number(r.lat),
    lng: Number(r.lng),
    visitata_il: r.data,
    // l'ora di scatto c'è solo se l'abbiamo letta da una foto: mai inventata
    ora: extra?.ora !== undefined ? extra.ora : (esistente?.ora ?? null),
    paese: pos.paese,
    regione: pos.regione,
    origine: extra?.origine ?? esistente?.origine ?? 'manuale',
    ricordo_id: r.id,
    viaggio_id: r.viaggio_id,
  }
}

/** Stesse coordinate (entro ~10 cm): evita di ricaricare i confini quando non serve. */
export const stessePosizioni = (a: [number, number], b: [number, number]) =>
  Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6
