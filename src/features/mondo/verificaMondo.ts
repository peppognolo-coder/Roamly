import type { QueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/queryKeys'
import { caricaGeo } from './geo'
import { badgeSbloccati } from './badges'
import { calcolaStats } from './stats'
import { badgeDaRegistrare, messaggiSblocco, messaggioPassato, novitaVisite } from './novita'
import { getBadgeSbloccati, getVisite, registraBadge } from './mondoService'
import type { Visita } from './types'

/** Le visite prima di un salvataggio: dalla cache, altrimenti dal DB (poche righe). */
export async function visitePrima(qc: QueryClient, userId: string): Promise<Visita[] | null> {
  const cache = qc.getQueryData<Visita[]>(queryKeys.mondo.visite(userId))
  if (cache) return cache
  const { data, error } = await getVisite()
  return error ? null : data
}

/**
 * Dopo che una visita è stata creata o spostata: confronta prima/dopo, registra i badge nuovi (data della
 * PRIMA volta) e annuncia con poche parole cosa si è sbloccato. Non lancia mai: un errore qui non deve
 * toccare il salvataggio del ricordo.
 */
export async function verificaMondo(
  qc: QueryClient,
  userId: string,
  prima: Visita[] | null,
  notifica: (messaggio: string) => void,
  /** 'riepilogo' = inserimento in blocco ("già stato"): un solo avviso invece di uno per paese. */
  modo: 'singolo' | 'riepilogo' = 'singolo',
): Promise<void> {
  try {
    const [{ data: dopo, error }, geo, salvati] = await Promise.all([getVisite(), caricaGeo(), getBadgeSbloccati()])
    if (error) return
    const statsDopo = calcolaStats(dopo, geo, 'semplice') // badge e novità non dipendono dalla modalità
    const statsPrima = prima ? calcolaStats(prima, geo, 'semplice') : null
    const nuovi = badgeDaRegistrare(badgeSbloccati(statsDopo), salvati.map(b => b.badge_id))
    await registraBadge(userId, nuovi)
    const novita = novitaVisite(statsPrima, statsDopo)
    const msg = modo === 'riepilogo' ? messaggioPassato(novita, nuovi) : messaggiSblocco(novita, nuovi, statsDopo, geo.regioniPerPaese)
    msg.forEach(notifica)
  } catch (e) {
    console.error('[Mondo] verifica sblocchi non riuscita:', e)
  } finally {
    qc.invalidateQueries({ queryKey: queryKeys.mondo.visite(userId) })
    qc.invalidateQueries({ queryKey: queryKeys.mondo.badge(userId) })
  }
}
