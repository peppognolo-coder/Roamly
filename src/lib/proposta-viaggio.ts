import type { CategoriaTappa, LuogoSalvato } from '@/types'
import { distanzaKm } from '@/lib/luoghi-clustering'
import { isoDateLocale } from '@/lib/viaggi-utils'

// ============================================================
// ROAMLY — proposta-viaggio
// Logica pura (nessuna chiamata esterna, nessun costo): trasforma i
// posti di "Voglio andarci" in un programma giorno per giorno.
//
//   1. creaProposta   → distribuisce i posti nei giorni, per vicinanza
//   2. pianificaGiorno → ordina il giorno (percorso corto) e assegna
//                        gli orari (mattina / pranzo / pomeriggio / cena)
//   3. kmGiorno       → distanza indicativa del giorno
//
// Le distanze sono in linea d'aria, maggiorate per tener conto dei
// percorsi reali: sono stime, e la UI le presenta come "circa".
// ============================================================

export type Ritmo = 'rilassato' | 'medio' | 'intenso'

export const POSTI_PER_GIORNO: Record<Ritmo, number> = {
  rilassato: 3,
  medio: 4,
  intenso: 6,
}

export const LABEL_RITMO: Record<Ritmo, string> = {
  rilassato: 'Rilassato',
  medio: 'Medio',
  intenso: 'Intenso',
}

/** Coefficiente che porta la distanza in linea d'aria a una stima su strada/a piedi. */
const FATTORE_PERCORSO = 1.3

export interface PostoProposta {
  id: string
  nome: string
  lat: number
  lng: number
  categoria: CategoriaTappa
  /** Tipo leggibile salvato col luogo (es. "Museo"), se noto */
  tipo: string | null
  indirizzo: string | null
  /** Ristorante / pasto vero e proprio (pranzo o cena) */
  pasto: boolean
}

export interface PostoPianificato extends PostoProposta {
  /** 'HH:MM:SS' — pronto per la colonna `ora` delle tappe */
  ora: string
}

export interface Proposta {
  /** Un array di id per ogni giorno del viaggio (vuoto = giorno libero) */
  assegnazione: string[][]
  /** True se per i giorni disponibili i posti superano il ritmo scelto */
  sovraccarico: boolean
  /** Massimo di posti in un giorno, per il messaggio di avviso */
  maxPerGiorno: number
}

// ------------------------------------------------------------
// Dal luogo salvato al posto della proposta
// ------------------------------------------------------------

const CULTURA = new Set([
  'Museo', 'Galleria', 'Attrazione', 'Monumento', 'Castello', 'Rovine',
  'Sito archeologico', 'Luogo di culto', 'Cattedrale', 'Chiesa', 'Teatro',
  'Torre', 'Ponte', 'Fontana',
])
const NATURA = new Set(['Punto panoramico', 'Parco', 'Riserva naturale', 'Vetta', 'Vulcano', 'Isola'])
const RELAX = new Set(['Spiaggia'])
const SVAGO = new Set(['Zoo', 'Parco divertimenti', 'Stadio'])
const TRASPORTO = new Set(['Stazione', 'Aeroporto'])
const PASTI = new Set(['Ristorante', 'Fast food', 'Pub'])
const PAUSE = new Set(['Caffè', 'Bar'])

const NOME_RISTORANTE = /ristorant|trattoria|osteria|pizzeria|bistrot|taverna|enoteca|tavola calda/i

export function categoriaDaTipo(tipo: string | null | undefined, nome: string): CategoriaTappa {
  if (tipo) {
    if (PASTI.has(tipo) || PAUSE.has(tipo)) return 'food'
    if (CULTURA.has(tipo)) return 'cultura'
    if (NATURA.has(tipo)) return 'natura'
    if (RELAX.has(tipo)) return 'relax'
    if (SVAGO.has(tipo)) return 'svago'
    if (TRASPORTO.has(tipo)) return 'trasporto'
  }
  if (NOME_RISTORANTE.test(nome)) return 'food'
  return 'altro'
}

export function postoDaLuogo(l: LuogoSalvato): PostoProposta {
  const categoria = categoriaDaTipo(l.categoria, l.nome)
  const pasto = (l.categoria ? PASTI.has(l.categoria) : false) ||
    (categoria === 'food' && !(l.categoria && PAUSE.has(l.categoria)) && NOME_RISTORANTE.test(l.nome))
  return {
    id: l.id,
    nome: l.nome,
    lat: l.lat,
    lng: l.lng,
    categoria,
    tipo: l.categoria,
    indirizzo: l.indirizzo,
    pasto,
  }
}

// ------------------------------------------------------------
// Utilità geometriche
// ------------------------------------------------------------

type Punto = { lat: number; lng: number }

function centro(punti: Punto[]): Punto {
  const n = punti.length || 1
  return {
    lat: punti.reduce((a, p) => a + p.lat, 0) / n,
    lng: punti.reduce((a, p) => a + p.lng, 0) / n,
  }
}

/** Percorso "vicino più prossimo" a partire dall'indice dato. */
function percorsoVicinoPiuProssimo<T extends Punto>(punti: T[], partenza: number): T[] {
  if (punti.length <= 2) return [...punti]
  const rimasti = punti.map((_, i) => i)
  const out: T[] = []
  let corrente = partenza
  rimasti.splice(rimasti.indexOf(corrente), 1)
  out.push(punti[corrente])
  while (rimasti.length > 0) {
    let migliore = 0
    let dMin = Infinity
    for (let i = 0; i < rimasti.length; i++) {
      const d = distanzaKm(punti[corrente], punti[rimasti[i]])
      if (d < dMin) { dMin = d; migliore = i }
    }
    corrente = rimasti[migliore]
    rimasti.splice(migliore, 1)
    out.push(punti[corrente])
  }
  return out
}

/** Indice del punto più lontano dal centro: un estremo da cui far partire il percorso. */
function indiceEstremo(punti: Punto[]): number {
  const c = centro(punti)
  let idx = 0
  let dMax = -1
  punti.forEach((p, i) => {
    const d = distanzaKm(c, p)
    if (d > dMax) { dMax = d; idx = i }
  })
  return idx
}

// ------------------------------------------------------------
// 1. Distribuzione dei posti nei giorni
// ------------------------------------------------------------

/**
 * Raggruppa i posti in `k` gruppi geografici di dimensione bilanciata
 * (k-means con capienza massima, partenza "farthest-first": deterministico,
 * stesso input → stessa proposta).
 */
function raggruppaBilanciato(posti: PostoProposta[], k: number): PostoProposta[][] {
  if (k <= 1 || posti.length <= 1) return [posti]
  const capienza = Math.ceil(posti.length / k)

  // Centri iniziali: il più lontano dal centro, poi sempre il più lontano dai già scelti
  const centri: Punto[] = [posti[indiceEstremo(posti)]]
  while (centri.length < k) {
    let scelto = posti[0]
    let dMax = -1
    for (const p of posti) {
      const d = Math.min(...centri.map((c) => distanzaKm(c, p)))
      if (d > dMax) { dMax = d; scelto = p }
    }
    centri.push(scelto)
  }

  let gruppi: PostoProposta[][] = []
  let precedente = ''

  for (let giro = 0; giro < 15; giro++) {
    const coppie: { p: number; c: number; d: number }[] = []
    posti.forEach((p, pi) => centri.forEach((c, ci) => coppie.push({ p: pi, c: ci, d: distanzaKm(p, c) })))
    coppie.sort((a, b) => a.d - b.d)

    gruppi = Array.from({ length: k }, () => [])
    const assegnato = new Set<number>()
    for (const { p, c } of coppie) {
      if (assegnato.has(p) || gruppi[c].length >= capienza) continue
      gruppi[c].push(posti[p])
      assegnato.add(p)
    }

    const firma = gruppi.map((g) => g.map((p) => p.id).sort().join(',')).join('|')
    if (firma === precedente) break
    precedente = firma

    gruppi.forEach((g, i) => { if (g.length > 0) centri[i] = centro(g) })
  }

  return gruppi.filter((g) => g.length > 0)
}

/** Ordina i gruppi in modo che giorni consecutivi siano vicini tra loro. */
function ordinaGruppi(gruppi: PostoProposta[][], base?: Punto | null): PostoProposta[][] {
  if (gruppi.length <= 2) return gruppi
  const centri = gruppi.map((g) => centro(g))
  let partenza: number
  if (base) {
    partenza = centri.reduce((best, c, i) => (distanzaKm(base, c) < distanzaKm(base, centri[best]) ? i : best), 0)
  } else {
    partenza = indiceEstremo(centri)
  }
  const ordine = percorsoVicinoPiuProssimo(
    centri.map((c, i) => ({ ...c, i })),
    partenza
  )
  return ordine.map((o) => gruppi[o.i])
}

/** Soglia oltre la quale due posti sono considerati di zone diverse (es. due città). */
const SOGLIA_ZONA_KM = 12

/** Zone geografiche: posti collegati da salti di al più SOGLIA_ZONA_KM (area metropolitana = una zona). */
function zoneGeografiche(posti: PostoProposta[]): PostoProposta[][] {
  const visitato = new Set<number>()
  const zone: PostoProposta[][] = []
  posti.forEach((_, start) => {
    if (visitato.has(start)) return
    const coda = [start]
    visitato.add(start)
    const zona: PostoProposta[] = []
    while (coda.length > 0) {
      const i = coda.pop() as number
      zona.push(posti[i])
      posti.forEach((q, j) => {
        if (!visitato.has(j) && distanzaKm(posti[i], q) <= SOGLIA_ZONA_KM) {
          visitato.add(j)
          coda.push(j)
        }
      })
    }
    zone.push(zona)
  })
  return zone
}

/** Unisce le due zone più vicine finché non ce ne sono più di `max`. */
function unisciZoneVicine(zone: PostoProposta[][], max: number): PostoProposta[][] {
  const out = zone.map((z) => [...z])
  while (out.length > max && out.length > 1) {
    let a = 0
    let b = 1
    let dMin = Infinity
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const d = distanzaKm(centro(out[i]), centro(out[j]))
        if (d < dMin) { dMin = d; a = i; b = j }
      }
    }
    out[a] = [...out[a], ...out[b]]
    out.splice(b, 1)
  }
  return out
}

/** Quanti giorni dedicare a ogni zona: quelli che servono per il ritmo, ridotti se i giorni scarseggiano. */
function allocaGiorni(zone: PostoProposta[][], giorni: number, cap: number): number[] {
  const richiesti = zone.map((z) => Math.ceil(z.length / cap))
  if (richiesti.reduce((a, b) => a + b, 0) <= giorni) return richiesti

  const alloc = zone.map(() => 1)
  let rimanenti = giorni - zone.length
  while (rimanenti > 0) {
    let migliore = -1
    let carico = -1
    zone.forEach((z, i) => {
      if (alloc[i] < richiesti[i] && z.length / alloc[i] > carico) {
        carico = z.length / alloc[i]
        migliore = i
      }
    })
    if (migliore < 0) break
    alloc[migliore]++
    rimanenti--
  }
  return alloc
}

/**
 * Crea la proposta. Passi:
 *  - i posti lontani tra loro (altra città) formano zone distinte, ognuna con i suoi giorni;
 *  - dentro ogni zona i posti vengono divisi per vicinanza, in gruppi bilanciati;
 *  - i giorni usati sono distribuiti lungo il viaggio lasciando respiro in mezzo.
 * Quanti posti per giorno dipende dal ritmo.
 */
export function creaProposta(
  posti: PostoProposta[],
  giorni: number,
  ritmo: Ritmo,
  base?: Punto | null
): Proposta {
  const nGiorni = Math.max(1, Math.floor(giorni))
  const cap = POSTI_PER_GIORNO[ritmo]
  const vuota: string[][] = Array.from({ length: nGiorni }, () => [])

  if (posti.length === 0) return { assegnazione: vuota, sovraccarico: false, maxPerGiorno: 0 }

  const zone = ordinaGruppi(unisciZoneVicine(zoneGeografiche(posti), nGiorni), base)
  const alloc = allocaGiorni(zone, nGiorni, cap)
  const gruppi = zone.flatMap((z, i) =>
    ordinaGruppi(raggruppaBilanciato(z, alloc[i]), i === 0 ? base : null)
  )

  // Posizioni dei giorni usati, distribuite lungo il viaggio
  const usati = gruppi.length
  const indici = usati === 1
    ? [0]
    : gruppi.map((_, i) => Math.round((i * (nGiorni - 1)) / (usati - 1)))

  const assegnazione = vuota.map((g) => [...g])
  gruppi.forEach((g, i) => { assegnazione[indici[i]] = g.map((p) => p.id) })

  const maxPerGiorno = Math.max(...assegnazione.map((g) => g.length))
  return { assegnazione, sovraccarico: maxPerGiorno > cap, maxPerGiorno }
}

// ------------------------------------------------------------
// 2. Ordine e orari di un giorno
// ------------------------------------------------------------

function aOra(minuti: number): string {
  const m = Math.round(minuti / 15) * 15
  const h = Math.floor(m / 60)
  const r = m % 60
  return `${String(h).padStart(2, '0')}:${String(r).padStart(2, '0')}:00`
}

/** `n` orari equidistanti tra `da` e `a` (minuti dalla mezzanotte). */
function distribuisciOrari(n: number, da: number, a: number): number[] {
  if (n <= 0) return []
  if (n === 1) return [da]
  return Array.from({ length: n }, (_, i) => da + (i * (a - da)) / (n - 1))
}

const MATTINA: [number, number] = [9 * 60 + 30, 12 * 60]
const POMERIGGIO: [number, number] = [15 * 60, 18 * 60]
const PRANZO = 13 * 60
const CENA = 20 * 60

/**
 * Ordina i posti di un giorno e assegna gli orari:
 * attività al mattino, pranzo verso l'una, attività al pomeriggio, cena la sera.
 * Il percorso tra le attività è il più corto possibile.
 */
export function pianificaGiorno(posti: PostoProposta[]): PostoPianificato[] {
  if (posti.length === 0) return []

  const pasti = posti.filter((p) => p.pasto)
  const nonPasti = posti.filter((p) => !p.pasto || pasti.indexOf(p) >= 2)

  // Percorso delle attività, poi pranzo e cena scelti tra i ristoranti più comodi
  const percorso = nonPasti.length > 0
    ? percorsoVicinoPiuProssimo(nonPasti, indiceEstremo(nonPasti))
    : []
  const nMattina = Math.ceil(percorso.length / 2)
  const mattina = percorso.slice(0, nMattina)
  const pomeriggio = percorso.slice(nMattina)

  const piuVicino = (candidati: PostoProposta[], a: Punto | undefined): PostoProposta | null => {
    if (candidati.length === 0) return null
    if (!a) return candidati[0]
    return candidati.reduce((m, c) => (distanzaKm(a, c) < distanzaKm(a, m) ? c : m), candidati[0])
  }
  const lunch = piuVicino(pasti.slice(0, 2), mattina[mattina.length - 1] ?? percorso[0])
  const resto = pasti.slice(0, 2).filter((p) => p !== lunch)
  const dinner = piuVicino(resto, pomeriggio[pomeriggio.length - 1] ?? mattina[mattina.length - 1])

  const out: PostoPianificato[] = []
  distribuisciOrari(mattina.length, MATTINA[0], MATTINA[1]).forEach((m, i) =>
    out.push({ ...mattina[i], ora: aOra(m) })
  )
  if (lunch) out.push({ ...lunch, ora: aOra(PRANZO) })
  distribuisciOrari(pomeriggio.length, POMERIGGIO[0], POMERIGGIO[1]).forEach((m, i) =>
    out.push({ ...pomeriggio[i], ora: aOra(m) })
  )
  if (dinner) out.push({ ...dinner, ora: aOra(CENA) })

  return out
}

// ------------------------------------------------------------
// 3. Distanza del giorno
// ------------------------------------------------------------

/** Distanza indicativa (km) percorrendo i posti nell'ordine dato. */
export function kmGiorno(posti: Punto[]): number {
  let tot = 0
  for (let i = 1; i < posti.length; i++) tot += distanzaKm(posti[i - 1], posti[i])
  return tot * FATTORE_PERCORSO
}

export function formattaKm(km: number): string {
  if (km < 0.3) return 'tutto vicino'
  const v = km < 10 ? Math.round(km * 10) / 10 : Math.round(km)
  return `circa ${String(v).replace('.', ',')} km`
}

// ------------------------------------------------------------
// Modifiche manuali
// ------------------------------------------------------------

/** Sposta un posto in un altro giorno (l'ordine e gli orari si ricalcolano da soli). */
export function spostaPosto(assegnazione: string[][], postoId: string, giornoDest: number): string[][] {
  return assegnazione.map((g, i) => {
    const senza = g.filter((id) => id !== postoId)
    return i === giornoDest ? [...senza, postoId] : senza
  })
}

/** "Colosseo → Trastevere" oppure il nome del posto se è uno solo. */
export function titoloGiorno(posti: PostoPianificato[]): string {
  if (posti.length === 0) return 'Giorno libero'
  if (posti.length === 1) return posti[0].nome
  return `${posti[0].nome} → ${posti[posti.length - 1].nome}`
}

/** Aggiunge `n` giorni a una data ISO 'YYYY-MM-DD' (calcolo in ora locale, senza sfasamenti UTC). */
export function aggiungiGiorni(isoInizio: string, n: number): string {
  const [y, m, d] = isoInizio.split('-').map(Number)
  return isoDateLocale(new Date(y, m - 1, d + n))
}
