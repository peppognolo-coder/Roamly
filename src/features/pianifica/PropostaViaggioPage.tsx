import { useMemo, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Landmark, Trees, UtensilsCrossed, Ticket, Waves, Train, MapPin,
  Minus, Plus, TriangleAlert, Route, Sparkles,
} from 'lucide-react'
import { PageLayout }   from '@/components/layout/PageLayout'
import { PageHeader }   from '@/components/layout/PageHeader'
import { AnimatedPage } from '@/components/layout/AnimatedPage'
import { Button }       from '@/components/ui/Button'
import { useViaggio }   from '@/hooks/useViaggi'
import { useLuoghiSalvati } from '@/hooks/useLuoghiSalvati'
import { useTappe, useCreaProgramma } from '@/hooks/useTappe'
import { useToast }     from '@/hooks/useToast'
import { calcolaDurataViaggio } from '@/lib/viaggi-utils'
import { distanzaKm }   from '@/lib/luoghi-clustering'
import {
  creaProposta, pianificaGiorno, kmGiorno, formattaKm, spostaPosto, titoloGiorno,
  postoDaLuogo, aggiungiGiorni, POSTI_PER_GIORNO, LABEL_RITMO,
  type Ritmo, type PostoProposta,
} from '@/lib/proposta-viaggio'
import { LinkPrenotazione } from './LinkPrenotazione'
import type { CategoriaTappa, NuovaTappaViaggio } from '@/types'

// ============================================================
// PropostaViaggioPage — /viaggi/:id/proposta
// Dai posti di "Voglio andarci" assegnati al viaggio costruisce un
// programma giorno per giorno: posti vicini nello stesso giorno,
// percorso corto, pranzo e cena agli orari giusti. Tutto calcolato
// sul telefono, nessun costo. L'utente può spostare i posti da un
// giorno all'altro prima di confermare.
// ============================================================

const ICONA: Record<CategoriaTappa, typeof MapPin> = {
  cultura: Landmark, natura: Trees, food: UtensilsCrossed, svago: Ticket,
  relax: Waves, trasporto: Train, altro: MapPin,
}

const RITMI: Ritmo[] = ['rilassato', 'medio', 'intenso']
const MAX_GIORNI = 30

function etichettaData(iso: string): string {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '')
}

export function PropostaViaggioPage() {
  const { id: viaggioId } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showSuccess, showError } = useToast()

  const { data: viaggio } = useViaggio(viaggioId)
  const { luoghi, isLoading: caricaLuoghi } = useLuoghiSalvati()
  const { data: tappeEsistenti = [] } = useTappe(viaggioId)
  const crea = useCreaProgramma(viaggioId ?? '')

  const [ritmo, setRitmo] = useState<Ritmo>('medio')
  const [giorniScelti, setGiorniScelti] = useState<number | null>(null)
  const [dataPartenza, setDataPartenza] = useState('')
  const [override, setOverride] = useState<string[][] | null>(null)

  // Posti di questo viaggio
  const posti = useMemo<PostoProposta[]>(
    () => luoghi.filter((l) => l.viaggio_id === viaggioId).map(postoDaLuogo),
    [luoghi, viaggioId]
  )
  const perId = useMemo(() => new Map(posti.map((p) => [p.id, p])), [posti])

  // Giorni: dalle date del viaggio, altrimenti scelti a mano
  const durata = viaggio ? calcolaDurataViaggio(viaggio.data_inizio, viaggio.data_fine) : null
  const dateNote = durata !== null && !!viaggio?.data_inizio
  const giorni = dateNote
    ? (durata as number)
    : (giorniScelti ?? Math.max(1, Math.ceil(posti.length / POSTI_PER_GIORNO[ritmo])))
  const inizio = dateNote ? (viaggio?.data_inizio as string) : dataPartenza

  const base = viaggio?.destinazione_lat != null && viaggio?.destinazione_lng != null
    ? { lat: viaggio.destinazione_lat, lng: viaggio.destinazione_lng }
    : null

  const proposta = useMemo(
    () => creaProposta(posti, giorni, ritmo, base),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [posti, giorni, ritmo, base?.lat, base?.lng]
  )
  const assegnazione = override ?? proposta.assegnazione

  const giorniPianificati = useMemo(
    () => assegnazione.map((ids) =>
      pianificaGiorno(ids.map((id) => perId.get(id)).filter((p): p is PostoProposta => !!p))
    ),
    [assegnazione, perId]
  )

  function cambiaRitmo(r: Ritmo) { setRitmo(r); setOverride(null) }
  function cambiaGiorni(n: number) { setGiorniScelti(Math.min(MAX_GIORNI, Math.max(1, n))); setOverride(null) }
  function ricalcola() { setOverride(null) }

  // Posti già presenti come tappe: non si duplicano
  function giaPresente(p: PostoProposta): boolean {
    return tappeEsistenti.some((t) =>
      t.nome.trim().toLowerCase() === p.nome.trim().toLowerCase() &&
      t.lat != null && t.lng != null && distanzaKm({ lat: t.lat, lng: t.lng }, p) < 0.1
    )
  }

  const totale = giorniPianificati.reduce((a, g) => a + g.length, 0)
  const nuove = giorniPianificati.reduce((a, g) => a + g.filter((p) => !giaPresente(p)).length, 0)
  const saltate = totale - nuove
  const manca_data = !dateNote && !dataPartenza
  const giorniUsati = giorniPianificati.filter((g) => g.length > 0).length

  async function conferma() {
    if (!viaggioId || manca_data || nuove === 0) return

    const tappe: NuovaTappaViaggio[] = []
    giorniPianificati.forEach((giorno, i) => {
      const iso = aggiungiGiorni(inizio, i)
      // `ordine` continua dopo le tappe che il giorno ha già
      let ordine = tappeEsistenti.filter((t) => t.giorno === iso).length
      for (const p of giorno) {
        if (giaPresente(p)) continue
        tappe.push({
          viaggio_id: viaggioId,
          nome: p.nome,
          categoria: p.categoria,
          giorno: iso,
          giorno_fine: iso,
          ora: p.ora,
          lat: p.lat,
          lng: p.lng,
          indirizzo: p.indirizzo,
          ordine: ordine++,
        })
      }
    })

    try {
      await crea.mutateAsync({
        tappe,
        date: dateNote ? undefined : { data_inizio: inizio, data_fine: aggiungiGiorni(inizio, giorni - 1) },
      })
      showSuccess(`${tappe.length} ${tappe.length === 1 ? 'tappa aggiunta' : 'tappe aggiunte'} all'itinerario`)
      navigate(`/viaggi/${viaggioId}/itinerario`, { replace: true })
    } catch (e) {
      console.error('Errore creazione programma:', e)
      showError(`Non sono riuscito a creare il programma (${e instanceof Error ? e.message : 'errore sconosciuto'})`, 8000)
    }
  }

  const vuoto = !caricaLuoghi && posti.length === 0

  return (
    <PageLayout withBottomNav={false}>
      <AnimatedPage>
        <div className="flex flex-col min-h-screen">
          <PageHeader
            title="Proposta di viaggio"
            eyebrow={viaggio?.nome}
            subtitle={vuoto ? undefined : `${posti.length} ${posti.length === 1 ? 'posto' : 'posti'} dalla tua lista`}
            variant="withBack"
          />

          <div className="flex-1 px-5 pb-32 flex flex-col gap-5">

            {caricaLuoghi ? (
              <div className="flex flex-col gap-3">
                {[1, 2].map((i) => <div key={i} className="h-28 bg-white rounded-2xl shadow-roamly animate-pulse" />)}
              </div>
            ) : vuoto ? (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <div className="w-16 h-16 rounded-2xl bg-roamly-g7 shadow-roamly flex items-center justify-center">
                  <Sparkles size={28} className="text-roamly-g3" />
                </div>
                <p className="font-dm-sans text-sm text-roamly-text/55 max-w-[260px]">
                  Non ci sono ancora posti collegati a questo viaggio. Salvali in "Voglio andarci" e
                  organizza il viaggio da lì: il programma si costruisce da solo.
                </p>
                <Button variant="secondary" size="sm" onClick={() => navigate('/profilo/salvati')}>
                  Vai a "Voglio andarci"
                </Button>
              </div>
            ) : (
              <>
                {/* Impostazioni */}
                <section className="bg-white rounded-2xl shadow-roamly p-4 flex flex-col gap-4">
                  <div>
                    <p className="font-dm-sans text-xs font-semibold text-roamly-text/50 uppercase tracking-wide mb-2">
                      Ritmo
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {RITMI.map((r) => (
                        <button
                          key={r}
                          onClick={() => cambiaRitmo(r)}
                          className={`h-14 rounded-2xl border flex flex-col items-center justify-center gap-0.5 transition-colors
                            ${ritmo === r
                              ? 'bg-roamly-g0 border-roamly-g0 text-white'
                              : 'bg-roamly-g7 border-roamly-g6 text-roamly-text'}`}
                        >
                          <span className="font-dm-sans text-sm font-semibold">{LABEL_RITMO[r]}</span>
                          <span className={`font-dm-sans text-[11px] ${ritmo === r ? 'text-white/70' : 'text-roamly-text/45'}`}>
                            {POSTI_PER_GIORNO[r]} al giorno
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {dateNote ? (
                    <p className="font-dm-sans text-sm text-roamly-text/70">
                      Uso le date del viaggio: <span className="font-semibold">{giorni} {giorni === 1 ? 'giorno' : 'giorni'}</span>.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <span className="font-dm-sans text-sm text-roamly-text">Quanti giorni?</span>
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => cambiaGiorni(giorni - 1)}
                            aria-label="Un giorno in meno"
                            className="w-9 h-9 rounded-full bg-roamly-g7 flex items-center justify-center active:scale-95"
                          ><Minus size={16} /></button>
                          <span className="font-dm-sans text-base font-semibold w-6 text-center">{giorni}</span>
                          <button
                            onClick={() => cambiaGiorni(giorni + 1)}
                            aria-label="Un giorno in più"
                            className="w-9 h-9 rounded-full bg-roamly-g7 flex items-center justify-center active:scale-95"
                          ><Plus size={16} /></button>
                        </div>
                      </div>
                      <label className="flex items-center justify-between gap-3">
                        <span className="font-dm-sans text-sm text-roamly-text">Data di partenza</span>
                        <input
                          type="date"
                          value={dataPartenza}
                          onChange={(e) => setDataPartenza(e.target.value)}
                          className="h-10 px-3 rounded-xl bg-roamly-g7 border border-roamly-g5 font-dm-sans text-roamly-text outline-none focus:border-roamly-g2"
                          style={{ fontSize: 16 }}
                        />
                      </label>
                      <p className="font-dm-sans text-xs text-roamly-text/45">
                        Il viaggio non ha ancora le date: confermando le salvo nel viaggio.
                      </p>
                    </div>
                  )}
                </section>

                {proposta.sovraccarico && (
                  <div className="flex items-start gap-3 rounded-2xl bg-roamly-coral/10 border border-roamly-coral/25 p-3.5">
                    <TriangleAlert size={18} className="text-roamly-coral shrink-0 mt-0.5" />
                    <p className="font-dm-sans text-sm text-roamly-text/80 leading-snug">
                      Per {giorni} {giorni === 1 ? 'giorno' : 'giorni'} i posti sono tanti: in un giorno ce ne sono {proposta.maxPerGiorno}.
                      Puoi aggiungere giorni, scegliere un ritmo più intenso o spostare qualche posto.
                    </p>
                  </div>
                )}

                {/* Giorni */}
                <section className="flex flex-col gap-3">
                  {giorniPianificati.map((giorno, i) => (
                    <article key={i} className="bg-white rounded-2xl shadow-roamly p-4">
                      <header className="flex items-baseline justify-between gap-3">
                        <h2 className="font-dm-sans text-sm font-semibold text-roamly-g0">
                          Giorno {i + 1}
                          {inizio && <span className="font-normal text-roamly-text/45"> · {etichettaData(aggiungiGiorni(inizio, i))}</span>}
                        </h2>
                        {giorno.length > 1 && (
                          <span className="inline-flex items-center gap-1 font-dm-sans text-xs text-roamly-text/50 shrink-0">
                            <Route size={12} /> {formattaKm(kmGiorno(giorno))}
                          </span>
                        )}
                      </header>

                      {giorno.length === 0 ? (
                        <p className="font-dm-sans text-sm text-roamly-text/45 mt-2">
                          Giorno libero: riposo, o spostaci un posto da un altro giorno.
                        </p>
                      ) : (
                        <>
                          <p className="font-dm-sans text-xs text-roamly-text/50 mt-0.5 truncate">{titoloGiorno(giorno)}</p>
                          <ul className="mt-3 flex flex-col gap-2.5">
                            {giorno.map((p) => {
                              const Icona = ICONA[p.categoria]
                              const gia = giaPresente(p)
                              return (
                                <li key={p.id} className={`flex items-center gap-3 ${gia ? 'opacity-50' : ''}`}>
                                  <span className="font-dm-mono text-xs text-roamly-text/45 w-10 shrink-0">{p.ora.slice(0, 5)}</span>
                                  <span className="w-8 h-8 rounded-xl bg-roamly-g7 text-roamly-g1 flex items-center justify-center shrink-0">
                                    <Icona size={15} />
                                  </span>
                                  <div className="flex-1 min-w-0">
                                    <p className="font-dm-sans text-sm text-roamly-text truncate">{p.nome}</p>
                                    <p className="font-dm-sans text-[11px] text-roamly-text/40 truncate">
                                      {gia ? 'Già nell\'itinerario' : (p.tipo ?? 'Posto salvato')}
                                    </p>
                                  </div>
                                  <select
                                    aria-label={`Sposta ${p.nome} in un altro giorno`}
                                    value=""
                                    onChange={(e) => {
                                      if (e.target.value !== '') setOverride(spostaPosto(assegnazione, p.id, Number(e.target.value)))
                                    }}
                                    className="h-8 w-[74px] rounded-lg bg-roamly-g7 border border-roamly-g6 font-dm-sans text-xs text-roamly-text/60 px-1.5"
                                  >
                                    <option value="">Sposta</option>
                                    {assegnazione.map((_, gi) => gi !== i && (
                                      <option key={gi} value={gi}>Giorno {gi + 1}</option>
                                    ))}
                                  </select>
                                </li>
                              )
                            })}
                          </ul>
                        </>
                      )}
                    </article>
                  ))}

                  {override && (
                    <button onClick={ricalcola} className="self-center font-dm-sans text-xs font-semibold text-roamly-g1 hover:underline">
                      Ripristina la proposta automatica
                    </button>
                  )}
                </section>

                {/* Voli, hotel */}
                {viaggio && (
                  <LinkPrenotazione
                    destinazione={viaggio.destinazione ?? viaggio.nome}
                    dataInizio={inizio || null}
                    giorni={giorni}
                  />
                )}
              </>
            )}
          </div>

          {/* Conferma */}
          {!vuoto && !caricaLuoghi && (
            <div
              className="fixed bottom-0 inset-x-0 z-40 flex justify-center bg-gradient-to-t from-roamly-bg via-roamly-bg to-transparent pt-6 px-5"
              style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))' }}
            >
              <div className="w-full max-w-md flex flex-col gap-1.5">
                {saltate > 0 && (
                  <p className="font-dm-sans text-xs text-center text-roamly-text/50">
                    {saltate} {saltate === 1 ? 'posto è già' : 'posti sono già'} nell'itinerario: non li duplico.
                  </p>
                )}
                <Button
                  fullWidth
                  size="lg"
                  isLoading={crea.isPending}
                  disabled={manca_data || nuove === 0}
                  onClick={() => void conferma()}
                >
                  {manca_data
                    ? 'Scegli la data di partenza'
                    : nuove === 0
                      ? 'Nessuna tappa da aggiungere'
                      : `Crea il programma · ${nuove} ${nuove === 1 ? 'tappa' : 'tappe'} in ${giorniUsati} ${giorniUsati === 1 ? 'giorno' : 'giorni'}`}
                </Button>
              </div>
            </div>
          )}
        </div>
      </AnimatedPage>
    </PageLayout>
  )
}
