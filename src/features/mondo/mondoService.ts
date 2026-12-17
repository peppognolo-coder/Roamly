import { supabase } from '@/lib/supabase'
import { caricaGeo, localizza } from './geo'
import { modalitaSchema, nuovaVisitaSchema, ORIGINE_PRIMA, rigaVisitaSchema } from './schemas'
import { costruisciVisita, stessePosizioni, type ExtraPosizione, type RicordoPosizione } from './visita'
import type { Modalita, Visita } from './types'
import { z } from 'zod'

// ============================================================
// ROAMLY — mondoService
// Chiamate alle tabelle del Mondo (visite). Nessuna logica UI.
// Le statistiche NON si salvano mai: si ricalcolano dalle visite.
// ============================================================

const COLONNE = 'id, nome, lat, lng, visitata_il, ora, paese, regione, origine'
const COLONNE_SYNC = COLONNE

export async function getVisite(): Promise<{ data: Visita[]; error: string | null }> {
  const { data, error } = await supabase
    .from('visite')
    .select(COLONNE)
    .order('visitata_il', { ascending: true })
    .order('created_at', { ascending: true }) // a parità di data vale l'ordine di inserimento
  if (error) return { data: [], error: error.message }
  const parsed = z.array(rigaVisitaSchema).safeParse(data ?? [])
  if (!parsed.success) return { data: [], error: 'Dati delle visite non validi' }
  const data2: Visita[] = parsed.data.map(({ origine, ...v }) => (origine === ORIGINE_PRIMA ? { ...v, passata: true } : v))
  return { data: data2, error: null }
}

async function getVisitaDelRicordo(ricordoId: string) {
  const { data, error } = await supabase
    .from('visite')
    .select(COLONNE_SYNC)
    .eq('ricordo_id', ricordoId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return {
    ...rigaVisitaSchema.parse(data),
    origine: z.enum(['manuale', 'foto_gps', 'ricerca']).parse((data as { origine: string }).origine),
  }
}

export async function eliminaVisitaDelRicordo(ricordoId: string): Promise<void> {
  const { error } = await supabase.from('visite').delete().eq('ricordo_id', ricordoId)
  if (error) throw new Error(error.message)
}

/**
 * Allinea la visita di un ricordo alla sua posizione:
 *  - ricordo senza coordinate → la visita (se c'è) viene tolta
 *  - altrimenti si calcola paese/regione (in locale, nessun servizio esterno) e si crea o aggiorna la visita.
 * Una sola visita per ricordo (indice univoco nel DB).
 */
export async function sincronizzaVisita(
  userId: string,
  r: RicordoPosizione,
  extra?: ExtraPosizione,
): Promise<'creata' | 'aggiornata' | 'rimossa' | 'nessuna'> {
  const esistente = await getVisitaDelRicordo(r.id)

  const lat = r.lat == null ? NaN : Number(r.lat)
  const lng = r.lng == null ? NaN : Number(r.lng)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    if (esistente) { await eliminaVisitaDelRicordo(r.id); return 'rimossa' }
    return 'nessuna'
  }

  // Stessa posizione di prima → si riusano paese/regione già calcolati (niente download dei confini)
  const pos = esistente && stessePosizioni([esistente.lat, esistente.lng], [lat, lng])
    ? { paese: esistente.paese, regione: esistente.regione }
    : localizza(await caricaGeo(), lng, lat)

  const payload = nuovaVisitaSchema.parse(costruisciVisita(r, pos, extra, esistente))

  if (esistente) {
    const { error } = await supabase.from('visite').update(payload).eq('id', esistente.id)
    if (error) throw new Error(error.message)
    return 'aggiornata'
  }
  const { error } = await supabase.from('visite').insert({ ...payload, user_id: userId })
  if (error) throw new Error(error.message)
  return 'creata'
}

// ------------------------------------------------------------
// Preferenze del Mondo. La modalità è SOLO una preferenza di visualizzazione:
// cambiarla non tocca mai le visite né le statistiche salvate (non ce ne sono).
// ------------------------------------------------------------

export async function getModalita(): Promise<Modalita> {
  const { data, error } = await supabase.from('profilo_mondo').select('modalita').maybeSingle()
  if (error) throw new Error(error.message)
  const m = modalitaSchema.safeParse(data?.modalita)
  return m.success ? m.data : 'semplice'
}

export async function salvaModalita(userId: string, modalita: Modalita): Promise<void> {
  const { error } = await supabase
    .from('profilo_mondo')
    .upsert({ user_id: userId, modalita: modalitaSchema.parse(modalita), updated_at: new Date().toISOString() })
  if (error) throw new Error(error.message)
}

// ------------------------------------------------------------
// Badge del Mondo. La REGOLA di sblocco è nel codice (badges.ts): qui si salva solo
// QUANDO è scattato, la prima volta. Un badge, una volta sbloccato, non si toglie.
// ------------------------------------------------------------

export interface BadgeSalvato { badge_id: string; sbloccato_il: string }

export async function getBadgeSbloccati(): Promise<BadgeSalvato[]> {
  const { data, error } = await supabase.from('badge_sbloccati').select('badge_id, sbloccato_il')
  if (error) throw new Error(error.message)
  return z.array(z.object({ badge_id: z.string(), sbloccato_il: z.string() })).parse(data ?? [])
}

/** Registra i badge nuovi. Se due schede lo fanno insieme, il secondo tentativo viene ignorato (la data resta la prima). */
export async function registraBadge(userId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const { error } = await supabase
    .from('badge_sbloccati')
    .upsert(ids.map(badge_id => ({ user_id: userId, badge_id })), { onConflict: 'user_id,badge_id', ignoreDuplicates: true })
  if (error) throw new Error(error.message)
}

// ------------------------------------------------------------
// "Dove sei già stato": luoghi segnati a mano, senza ricordo né viaggio.
// Sono visite normali (origine 'prima'): paesi, regioni e badge si ricalcolano come sempre.
// ------------------------------------------------------------

export interface LuogoPassato { paese: string; regione: string | null; nome: string; lat: number; lng: number }

/** Allinea i luoghi "già stato" alla scelta dell'utente: aggiunge i nuovi, toglie quelli deselezionati. Mai toccate le visite vere. */
export async function salvaLuoghiPassati(userId: string, daAggiungere: LuogoPassato[], idDaTogliere: string[]): Promise<void> {
  if (idDaTogliere.length > 0) {
    const { error } = await supabase.from('visite').delete().in('id', idDaTogliere).eq('origine', ORIGINE_PRIMA)
    if (error) throw new Error(error.message)
  }
  if (daAggiungere.length === 0) return
  const oggi = new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD in ora locale
  const righe = daAggiungere.map(l => ({
    ...nuovaVisitaSchema.parse({
      nome: l.nome, lat: l.lat, lng: l.lng, visitata_il: oggi, ora: null,
      paese: l.paese, regione: l.regione, origine: ORIGINE_PRIMA, ricordo_id: null, viaggio_id: null,
    }),
    user_id: userId,
  }))
  const { error } = await supabase.from('visite').insert(righe)
  if (error) throw new Error(error.message)
}
