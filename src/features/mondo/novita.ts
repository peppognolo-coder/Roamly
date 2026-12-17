import { BADGES } from './badges'
import { nomePaese } from './paesi-it'
import type { MondoStats } from './types'

export interface Novita {
  paesi: string[]
  regioni: { paese: string; regione: string }[]
}

/** Cosa è nuovo tra due fotografie delle visite. `prima` null = non lo sappiamo: nessuna novità da annunciare. */
export function novitaVisite(prima: MondoStats | null, dopo: MondoStats): Novita {
  if (!prima) return { paesi: [], regioni: [] }
  const paesi = dopo.paesi.filter(p => !prima.perPaese[p])
  const regioni: Novita['regioni'] = []
  for (const p of dopo.paesi) {
    for (const r of dopo.perPaese[p]) {
      if (r !== '*' && !prima.perPaese[p]?.has(r)) regioni.push({ paese: p, regione: r })
    }
  }
  return { paesi, regioni }
}

/** Badge sbloccati ora ma non ancora registrati. */
export const badgeDaRegistrare = (sbloccatiOra: string[], salvati: string[]) => {
  const gia = new Set(salvati)
  return sbloccatiOra.filter(id => !gia.has(id))
}

/** Avvisi brevi, in italiano. Pochi e chiari: mai più di 4 messaggi per salvataggio. */
export function messaggiSblocco(n: Novita, nuoviBadge: string[], stats: MondoStats, regioniTotali: Record<string, number>): string[] {
  const out: string[] = []
  for (const p of n.paesi) out.push(`Nuovo paese sbloccato: ${nomePaese(p)}`)
  // una regione nuova in un paese appena sbloccato è già detta dal messaggio del paese
  for (const { paese, regione } of n.regioni.filter(r => !n.paesi.includes(r.paese)).slice(0, 2)) {
    const tot = regioniTotali[paese]
    const perc = tot ? ` · ${nomePaese(paese)} ${Math.round(stats.percentuale[paese] * 100)}%` : ''
    out.push(`Nuova regione: ${regione}${perc}`)
  }
  const nomi = nuoviBadge.map(id => BADGES.find(b => b.id === id)).filter((b): b is NonNullable<typeof b> => !!b)
  if (nomi.length === 1) out.push(`Badge sbloccato: ${nomi[0].icona} ${nomi[0].titolo}`)
  else if (nomi.length > 1) out.push(`${nomi.length} badge sbloccati: ${nomi.slice(0, 2).map(b => b.titolo).join(', ')}${nomi.length > 2 ? '…' : ''}`)
  return out.slice(0, 4)
}

/** Un solo avviso per chi segna in blocco i luoghi "già stato" (mai una raffica di notifiche). */
export function messaggioPassato(n: Novita, nuoviBadge: string[]): string[] {
  const parti: string[] = []
  if (n.paesi.length > 0) parti.push(`${n.paesi.length} ${n.paesi.length === 1 ? 'paese aggiunto' : 'paesi aggiunti'}`)
  if (n.regioni.length > 0) parti.push(`${n.regioni.length} ${n.regioni.length === 1 ? 'regione' : 'regioni'}`)
  if (nuoviBadge.length > 0) parti.push(`${nuoviBadge.length} ${nuoviBadge.length === 1 ? 'badge sbloccato' : 'badge sbloccati'}`)
  return parti.length > 0 ? [`Il tuo mondo è cresciuto: ${parti.join(' · ')}`] : []
}
