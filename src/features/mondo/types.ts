export type Modalita = 'semplice' | 'percentuale'
export type Coord = [number, number] // [lng, lat]

export interface Visita {
  id: string
  nome: string
  lat: number
  lng: number
  visitata_il: string // YYYY-MM-DD
  ora: number | null  // 0-23.99
  paese: string       // nome Natural Earth (inglese)
  regione: string | null
  /** true = segnata a mano come già visitata prima di Roamly: conta per paesi/regioni/badge, NON per km e ricordi */
  passata?: boolean
}

export interface Posizione { paese: string; regione: string | null }

export interface MondoStats {
  km: number
  paesi: string[]
  perPaese: Record<string, Set<string>>      // paese -> regioni visitate ('*' se il paese non ha regioni)
  percentuale: Record<string, number>        // 0..1
  regioni: number
  continenti: number
  maxPercentuale: number                     // % più alta tra i paesi con regioni
  paesiCompleti: number                      // paesi con >= 3 regioni al 100%
  alba: boolean
  notte: boolean
  visite: number                             // visite vere (con un ricordo)
  passate: number                            // luoghi segnati come "già stato"
  totalePaesi: number
  punteggioMondo: number                     // 0..1 secondo la modalità
}
