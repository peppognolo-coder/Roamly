import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Globe2, History } from 'lucide-react'
import { PageLayout } from '@/components/layout/PageLayout'
import { PageHeader } from '@/components/layout/PageHeader'
import { AnimatedPage } from '@/components/layout/AnimatedPage'
import { useMondoStats } from '@/hooks/useMondoStats'
import { useBadgeMondo, useRegistraBadgeMancanti } from '@/hooks/useBadgeMondo'
import { ProfiloMondo } from './ProfiloMondo'
import { MappaBoundary } from './MappaBoundary'
import { filtriMondo } from './filtriMondo'
import { SchedaPaese } from './SchedaPaese'
import { VisitePassate } from './VisitePassate'
import { nomePaese } from './paesi-it'
import type { Modalita } from './types'

// MapLibre pesa: il globo si scarica solo quando si apre questa pagina.
const MondoMappa = lazy(() => import('./MondoMappa'))

const MODALITA: { id: Modalita; titolo: string; nota: string }[] = [
  { id: 'semplice', titolo: 'Semplice', nota: 'Una visita sblocca tutto il paese' },
  { id: 'percentuale', titolo: 'Percentuale', nota: 'Il paese si sblocca regione per regione' },
]

export function MondoPage() {
  const { stats, geo, visite, modalita, setModalita, erroreModalita, isLoading, isError, riprova } = useMondoStats()
  const [selezionato, setSelezionato] = useState<string | null>(null)
  const [passatoAperto, setPassatoAperto] = useState(false)
  const { data: badgeSalvati = [] } = useBadgeMondo()
  useRegistraBadgeMancanti(stats, geo?.regioniPerPaese)

  const filtri = useMemo(() => (stats && geo ? filtriMondo(stats, geo, modalita) : null), [stats, geo, modalita])
  const paesiOrdinati = useMemo(
    () => (stats ? [...stats.paesi].sort((a, b) => nomePaese(a).localeCompare(nomePaese(b), 'it')) : []),
    [stats],
  )

  const pronto = !!(stats && geo && filtri)
  const percMondo = stats ? Math.round(stats.punteggioMondo * 1000) / 10 : 0

  return (
    <PageLayout>
      <AnimatedPage>
        <div className="flex flex-col min-h-screen">
          <PageHeader
            title="Il tuo mondo"
            variant="withBack"
            subtitle={pronto ? `${stats.paesi.length} ${stats.paesi.length === 1 ? 'paese' : 'paesi'} su ${stats.totalePaesi}` : undefined}
          />

          <div className="px-5 pb-8 flex flex-col gap-4">
            {/* Modalità: solo una preferenza di visualizzazione, i dati non cambiano */}
            <div role="radiogroup" aria-label="Come si sblocca un paese" className="grid grid-cols-2 gap-1 p-1 rounded-full bg-roamly-g6">
              {MODALITA.map(m => (
                <button key={m.id} type="button" role="radio" aria-checked={modalita === m.id}
                  onClick={() => setModalita(m.id)}
                  className={`h-11 rounded-full font-dm-sans text-sm font-semibold transition-colors
                    focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3
                    ${modalita === m.id ? 'bg-roamly-g0 text-white' : 'text-roamly-g0'}`}>
                  {m.titolo}
                </button>
              ))}
            </div>
            <p className="font-dm-sans text-xs text-roamly-muted -mt-2">
              {MODALITA.find(m => m.id === modalita)?.nota}.
              {pronto && stats.paesi.length > 0 && ` Mondo scoperto: ${percMondo.toLocaleString('it-IT')}%.`}
            </p>
            {erroreModalita && (
              <p role="alert" className="font-dm-sans text-xs text-red-600">Non sono riuscito a salvare la scelta. Riprova.</p>
            )}

            {isLoading && <div className="h-[55dvh] rounded-2xl bg-roamly-g6 animate-pulse" role="status" aria-label="Caricamento del mondo" />}

            {isError && (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <p className="font-dm-sans text-sm text-red-600">Impossibile caricare il tuo mondo. Controlla la connessione.</p>
                <button type="button" onClick={riprova}
                  className="h-11 px-5 rounded-full bg-roamly-g0 text-white font-dm-sans text-sm font-semibold">
                  Riprova
                </button>
              </div>
            )}

            {pronto && (
              <>
                <div className="relative h-[55dvh] min-h-[320px] rounded-2xl overflow-hidden bg-[#04101a] shadow-roamly">
                  <MappaBoundary>
                    <Suspense fallback={<div className="w-full h-full animate-pulse" role="status" aria-label="Caricamento del globo" />}>
                      <MondoMappa geo={geo} filtri={filtri} visite={visite} onPaese={setSelezionato} />
                    </Suspense>
                  </MappaBoundary>
                  {stats.paesi.length === 0 && (
                    <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-[#0c1a23]/90 text-white px-4 py-3">
                      <p className="font-lora text-base">Il tuo mondo è ancora buio</p>
                      <p className="font-dm-sans text-xs text-white/75 mt-0.5">
                        Aggiungi un luogo a un ricordo, o segna i posti dove sei già stato.
                      </p>
                    </div>
                  )}
                </div>

                {/* Regione "viva": chi usa lo screen reader sente la scheda quando si apre */}
                <div aria-live="polite">
                  {selezionato && (
                    <SchedaPaese paese={selezionato} stats={stats} regioniTotali={geo.regioniPerPaese[selezionato]}
                      modalita={modalita} onChiudi={() => setSelezionato(null)} />
                  )}
                </div>

                {/* Stesse informazioni del globo, in forma accessibile */}
                {paesiOrdinati.length > 0 ? (
                  <section aria-label="Paesi sbloccati">
                    <h2 className="font-dm-sans font-semibold text-sm text-roamly-ink-soft uppercase tracking-wider mb-2">
                      Paesi sbloccati
                    </h2>
                    <ul className="flex flex-wrap gap-2">
                      {paesiOrdinati.map(p => (
                        <li key={p}>
                          <button type="button" onClick={() => setSelezionato(p)} aria-pressed={selezionato === p}
                            className={`min-h-11 px-3.5 rounded-full border font-dm-sans text-xs font-medium
                              focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3
                              ${selezionato === p ? 'bg-roamly-g0 border-roamly-g0 text-white' : 'bg-white border-roamly-g5 text-roamly-g0'}`}>
                            {nomePaese(p)}
                            {modalita === 'percentuale' && geo.regioniPerPaese[p] ? ` ${Math.round(stats.percentuale[p] * 100)}%` : ''}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : (
                  <p className="font-dm-sans text-sm text-roamly-muted text-center">
                    <Globe2 size={16} className="inline -mt-0.5 mr-1" aria-hidden="true" />
                    <Link to="/diario" className="underline">Scrivi un ricordo</Link> con un luogo e il tuo primo paese si sblocca.
                  </p>
                )}

                <button type="button" onClick={() => setPassatoAperto(true)}
                  className="min-h-12 px-4 rounded-2xl border border-roamly-g5 bg-white flex items-center gap-3 text-left font-dm-sans text-sm text-roamly-g0
                    focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3">
                  <History size={18} aria-hidden="true" />
                  <span className="flex-1">
                    <span className="block font-semibold">Dove sei già stato</span>
                    <span className="block text-xs text-roamly-muted">
                      {stats.passate > 0 ? `${stats.passate} ${stats.passate === 1 ? 'luogo segnato' : 'luoghi segnati'} a mano` : 'Segna i viaggi fatti prima di Roamly'}
                    </span>
                  </span>
                </button>

                <ProfiloMondo stats={stats} salvati={badgeSalvati} />
              </>
            )}
          </div>
        </div>
        {passatoAperto && geo && <VisitePassate geo={geo} visite={visite} onChiudi={() => setPassatoAperto(false)} />}
      </AnimatedPage>
    </PageLayout>
  )
}
