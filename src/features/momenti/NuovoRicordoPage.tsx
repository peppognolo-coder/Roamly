import { useRef, useState } from 'react'
import { pulisciRisposte } from '@/lib/risposte-ricordo'
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom'
import { ChevronDown, MapPin, Plus, X } from 'lucide-react'
import { ViaggioCoverIcon } from '@/components/ui/ViaggioCoverIcon'
import { PageLayout }              from '@/components/layout/PageLayout'
import { PageHeader }              from '@/components/layout/PageHeader'
import { AnimatedPage }            from '@/components/layout/AnimatedPage'
import { Button }                  from '@/components/ui/Button'
import { RicordoForm }             from './RicordoForm'
import { useViaggi }               from '@/hooks/useViaggi'
import { useCreateRicordo }        from '@/hooks/useCrudRicordo'
import { leggiPosizioneFoto, type PosizioneFoto } from '@/features/mondo/exif'
import { useUploadFotoMultiplo }   from '@/hooks/useFoto'
import { calcolaDurataViaggio }    from '@/lib/viaggi-utils'
import type { RicordoFormData }    from './RicordoForm'
import type { ViaggioConStato }    from '@/types'
import { useIndietro } from '@/hooks/useIndietro'

// ============================================================
// NuovoRicordoPage — /nuovo-ricordo
//
// Scenari:
//   A. ?viaggioId=:id → viaggio pre-selezionato (da ViaggioDetailPage)
//   B. Nessun query param → se c'è un solo viaggio, o un solo viaggio
//      in corso, viene pre-selezionato (si può cambiare toccando il nome);
//      altrimenti mostra ViaggioSelector
//   C. Zero viaggi → schermata "Crea prima un viaggio"
//
// Dopo il salvataggio si torna alla schermata di provenienza.
//
// REGOLA HOOK: tutti gli hook sono dichiarati in cima al componente,
// prima di qualsiasi return condizionale. Nessun hook dopo un if/return.
// ============================================================

export function NuovoRicordoPage() {
  // ── Tutti gli hook prima di qualsiasi return ───────────────
  const [searchParams]    = useSearchParams()
  const navigate          = useNavigate()
  const indietro = useIndietro()
  const location          = useLocation()
  const viaggioIdParam    = searchParams.get('viaggioId')
  const dataParam         = searchParams.get('data')
  const dataIniziale      = dataParam && /^\d{4}-\d{2}-\d{2}$/.test(dataParam) ? dataParam : undefined

  const { data: viaggi, isLoading: isLoadingViaggi } = useViaggi()

  // Stato foto pre-selezionate (disponibile sempre, indipendente dal branch)
  const [filesDaAllegare, setFilesDaAllegare] = useState<File[]>([])
  const [posizioneFoto, setPosizioneFoto] = useState<PosizioneFoto | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Scelta manuale del viaggio (selettore) e apertura del selettore
  const [viaggioScelto, setViaggioScelto] = useState<string | null>(null)
  const [sceltaAperta, setSceltaAperta]   = useState(false)

  // Pre-selezione automatica: un solo viaggio in assoluto, oppure un solo
  // viaggio in corso. Negli altri casi serve chiedere.
  const viaggioAuto: ViaggioConStato | null = (() => {
    if (!viaggi || viaggi.length === 0) return null
    if (viaggi.length === 1) return viaggi[0]
    const inCorso = viaggi.filter((v) => v.stato_effettivo === 'in_corso')
    return inCorso.length === 1 ? inCorso[0] : null
  })()

  const idRichiesto = viaggioScelto ?? viaggioIdParam
  const viaggioRichiesto: ViaggioConStato | null = idRichiesto && viaggi
    ? viaggi.find((v) => v.id === idRichiesto) ?? null
    : null
  const viaggioCorrente = viaggioRichiesto ?? viaggioAuto

  // Ricava il viaggio preselezionato (null finché viaggi non carica
  // o mentre il selettore è aperto)
  const viaggioPreselezionato = sceltaAperta ? null : viaggioCorrente

  const viaggioId = viaggioPreselezionato?.id ?? ''

  // Hook upload — viaggioId può essere '' prima della selezione,
  // ma uploadMultipliConId riceve il ricordoId al momento della chiamata
  const {
    uploadMultipliConId,
    isLoading: isUploading,
  } = useUploadFotoMultiplo('', 0, viaggioId)

  // Hook create — la navigazione finale è gestita qui (una sola volta):
  // si torna da dove si era arrivati; se la pagina è stata aperta
  // direttamente (nessuna cronologia) si va al viaggio.
  const { createRicordo: createRicordoMutation, isLoading, error } = useCreateRicordo({
    skipNavigate: true,
    onCreato: async (ricordoId, viaggioIdCreato) => {
      if (filesDaAllegare.length > 0) {
        await uploadMultipliConId(filesDaAllegare, ricordoId)
      }
      if (location.key !== 'default') navigate(-1)
      else navigate(`/viaggi/${viaggioIdCreato}`, { replace: true })
    },
  })

  // ── Return condizionali (solo dopo tutti gli hook) ─────────

  // Loading iniziale
  if (isLoadingViaggi) {
    return (
      <PageLayout withBottomNav={false}>
        <div className="flex items-center justify-center min-h-screen">
          <div className="w-6 h-6 rounded-full border-2 border-roamly-g3 border-t-transparent animate-spin" />
        </div>
      </PageLayout>
    )
  }

  // Nessun viaggio
  if (!viaggi || viaggi.length === 0) {
    return (
      <PageLayout withBottomNav={false}>
        <NessunViaggioState onCrea={() => navigate('/viaggi/nuovo')} />
      </PageLayout>
    )
  }

  // Nessun viaggio pre-selezionato → selector
  if (!viaggioPreselezionato) {
    return (
      <PageLayout withBottomNav={false}>
        <ViaggioSelectorPage
          viaggi={viaggi}
          onSeleziona={(id) => { setViaggioScelto(id); setSceltaAperta(false) }}
          onBack={() => (viaggioCorrente ? setSceltaAperta(false) : indietro())}
        />
      </PageLayout>
    )
  }

  // ── Render principale ──────────────────────────────────────

  function handleSubmit(data: RicordoFormData) {
    createRicordoMutation({
      viaggio_id: viaggioId,
      titolo:     data.titolo,
      testo:      data.testo     || null,
      luogo:      data.luogo     || null,
      lat:        data.lat,
      lng:        data.lng,
      mood:       data.mood,
      emozione_testo: data.emozioneTesto || null,
      data:       data.data,
      preferito:  data.preferito,
      spotify_track_id:           data.spotifyTrack?.id          ?? null,
      spotify_track_nome:         data.spotifyTrack?.nome         ?? null,
      spotify_track_artista:      data.spotifyTrack?.artista      ?? null,
      spotify_track_immagine_url: data.spotifyTrack?.immagineUrl  ?? null,
      meteo:       data.meteo ?? null,
      temperatura: data.temperatura ?? null,
      con_chi:     data.conChi,
      risposte:    pulisciRisposte(data.risposte),
    }, { origine: data.origineLuogo, ora: data.oraVisita })
  }

  const isSubmitting = isLoading || isUploading

  // "Si aggiunge al giorno N" — giorno del viaggio in cui cade oggi
  // (il form pre-compila la data a oggi; se l'utente la cambia a mano
  // il numero non si aggiorna, ma per il caso comune — nuovo ricordo
  // "adesso" — è corretto senza dover sollevare lo stato del form).
  const giornoOggi = (() => {
    if (!viaggioPreselezionato.data_inizio) return null
    const durata = calcolaDurataViaggio(viaggioPreselezionato.data_inizio, viaggioPreselezionato.data_fine)
    const [iy, im, id] = viaggioPreselezionato.data_inizio.split('-').map(Number)
    const inizio = new Date(iy, im - 1, id)
    const oggiDate = new Date()
    oggiDate.setHours(0, 0, 0, 0)
    const trascorsi = Math.floor((oggiDate.getTime() - inizio.getTime()) / (1000 * 60 * 60 * 24)) + 1
    if (trascorsi < 1) return null
    return durata ? Math.min(trascorsi, durata) : trascorsi
  })()

  // EXIF dal file ORIGINALE (la compressione al salvataggio lo toglie): si propone la posizione
  // della prima foto che ce l'ha, senza applicarla da sola.
  function cercaPosizione(lista: File[]) {
    void (async () => {
      for (const f of lista) {
        const p = await leggiPosizioneFoto(f)
        if (p) { setPosizioneFoto(p); return }
      }
      setPosizioneFoto(null)
    })()
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files
    if (files && files.length > 0) {
      const lista = Array.from(files)
      setFilesDaAllegare(lista)
      cercaPosizione(lista)
    }
    e.target.value = ''
  }

  const fotoGrid = (
    <div>
      <p className="font-dm-sans text-[12.5px] font-medium text-roamly-text/70 mb-2">
        Foto
      </p>
      <div className="grid grid-cols-3 gap-2.5">
        {filesDaAllegare.map((f, i) => (
          <div key={i} className="relative aspect-square rounded-[14px] overflow-hidden bg-roamly-g6 border border-roamly-g5">
            <img
              src={URL.createObjectURL(f)}
              alt=""
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => {
                const resto = filesDaAllegare.filter((_, j) => j !== i)
                setFilesDaAllegare(resto)
                cercaPosizione(resto)
              }}
              className="
                absolute top-1 right-1
                w-5 h-5 rounded-full bg-black/50
                flex items-center justify-center text-white
              "
              aria-label="Rimuovi foto"
            >
              <X size={10} />
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isSubmitting}
          className="
            aspect-square rounded-[14px]
            border border-dashed border-roamly-g5
            flex flex-col items-center justify-center gap-1.5
            text-roamly-g1
            hover:bg-roamly-g7 active:scale-[0.98]
            transition-all duration-150
            disabled:opacity-50
          "
        >
          <Plus size={18} />
          <span className="font-dm-sans text-[10px] font-medium">aggiungi</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={handleFileInputChange}
          className="hidden"
        />
      </div>

      {filesDaAllegare.length > 0 && (
        <p className="font-dm-sans text-[11px] text-roamly-text/40 mt-2">
          {filesDaAllegare.length === 1
            ? '1 foto selezionata — verrà caricata dopo il salvataggio'
            : `${filesDaAllegare.length} foto selezionate — verranno caricate dopo il salvataggio`
          }
        </p>
      )}
    </div>
  )

  return (
    <PageLayout withBottomNav={false}>
      <AnimatedPage className="flex flex-col h-screen overflow-hidden">

        {/* Header */}
        <div className="flex-none px-5 pt-14 pb-3 flex items-center gap-3">
          <button
            onClick={indietro}
            aria-label="Chiudi"
            className="
              shrink-0 w-[34px] h-[34px] rounded-full
              flex items-center justify-center
              bg-roamly-g7 text-roamly-g1
              hover:bg-roamly-g6 transition-colors duration-150
              focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3
            "
          >
            <X size={15} />
          </button>
          <div className="flex-1 min-w-0">
            {viaggi.length > 1 ? (
              <button
                type="button"
                onClick={() => setSceltaAperta(true)}
                aria-label="Cambia viaggio"
                className="
                  flex items-center gap-1 max-w-full
                  font-dm-mono text-[9px] font-medium uppercase tracking-[0.16em]
                  text-roamly-text/40 hover:text-roamly-text/60
                  transition-colors duration-150 text-left
                "
              >
                <span className="truncate">{viaggioPreselezionato.nome}</span>
                <ChevronDown size={11} className="shrink-0" />
              </button>
            ) : (
              <p className="font-dm-mono text-[9px] font-medium uppercase tracking-[0.16em] text-roamly-text/40 truncate">
                {viaggioPreselezionato.nome}
              </p>
            )}
            <h1 className="font-lora text-[20px] leading-tight font-semibold text-roamly-g0 mt-1">
              Com'è andata?
            </h1>
          </div>
        </div>

        {/* Form scrollabile */}
        <div className="flex-1 overflow-y-auto px-5 pb-6">
          <RicordoForm
            formId="ricordo-form"
            viaggioId={viaggioId}
            dataIniziale={dataIniziale}
            onSubmit={handleSubmit}
            isLoading={isSubmitting}
            error={error}
            beforeTitolo={fotoGrid}
            suggerimentoPosizione={posizioneFoto}
            hideSubmitButton
            bias={{
              lat: viaggioPreselezionato.destinazione_lat ?? undefined,
              lng: viaggioPreselezionato.destinazione_lng ?? undefined,
              codicePaese: viaggioPreselezionato.paese_codice ?? undefined,
            }}
          />
        </div>

        {/* Footer fisso — salva */}
        <div className="
          flex-none px-5 pt-3 pb-6
          border-t border-roamly-text/[0.06]
          bg-roamly-bg/95 backdrop-blur-sm
          flex items-center gap-3
        ">
          <p className="flex-1 font-dm-sans text-[11px] leading-snug text-roamly-text/40">
            {filesDaAllegare.length > 0 && (
              <>{filesDaAllegare.length} {filesDaAllegare.length === 1 ? 'foto' : 'foto'} · </>
            )}
            {giornoOggi
              ? `si aggiunge al giorno ${giornoOggi}`
              : `Il ricordo entra nel diario di ${viaggioPreselezionato.nome}.`
            }
          </p>
          <button
            type="submit"
            form="ricordo-form"
            disabled={isSubmitting}
            className="
              flex-none h-[50px] px-6
              flex items-center justify-center gap-2
              bg-roamly-coral rounded-full
              shadow-[0_8px_24px_-6px_rgba(229,86,58,0.5)]
              hover:bg-roamly-coral-dark active:scale-[0.98]
              transition-all duration-150
              disabled:opacity-60
              focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-coral-dark
            "
          >
            {isSubmitting && (
              <span className="w-4 h-4 rounded-full border-2 border-white/70 border-t-transparent animate-spin" />
            )}
            <span className="font-dm-sans text-[15px] font-semibold text-white">
              Salva ricordo
            </span>
          </button>
        </div>

      </AnimatedPage>
    </PageLayout>
  )
}

// ------------------------------------------------------------
// NessunViaggioState
// ------------------------------------------------------------

function NessunViaggioState({ onCrea }: { onCrea: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-6 px-8 text-center">
      <div className="w-20 h-20 rounded-3xl bg-roamly-g7 shadow-roamly flex items-center justify-center">
        <MapPin size={32} className="text-roamly-g3" />
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="font-lora text-xl font-semibold text-roamly-g0">
          Per salvare un ricordo
        </h2>
        <p className="font-lora text-xl font-semibold text-roamly-g0">
          serve prima un viaggio.
        </p>
        <p className="font-dm-sans text-sm text-roamly-text/50 mt-2 leading-relaxed">
          Crea il tuo primo viaggio e poi inizia
          <br />a raccogliere i tuoi momenti.
        </p>
      </div>
      <Button onClick={onCrea} size="lg">
        Crea il tuo primo viaggio
      </Button>
    </div>
  )
}

// ------------------------------------------------------------
// ViaggioSelectorPage
// ------------------------------------------------------------

const ORDINE_STATO: Record<ViaggioConStato['stato_effettivo'], number> = {
  in_corso: 0,
  pianificato: 1,
  concluso: 2,
}

function ViaggioSelectorPage({
  viaggi,
  onSeleziona,
  onBack,
}: {
  viaggi: ViaggioConStato[]
  onSeleziona: (id: string) => void
  onBack: () => void
}) {
  return (
    <div className="flex flex-col min-h-screen">
      <PageHeader
        title="Nuovo ricordo"
        subtitle="A quale viaggio appartiene?"
        variant="withBack"
        onBack={onBack}
      />

      <div className="flex-1 px-5 pb-8 flex flex-col gap-2">
        {[...viaggi]
          .sort((a, b) => ORDINE_STATO[a.stato_effettivo] - ORDINE_STATO[b.stato_effettivo])
          .map((v) => (
          <button
            key={v.id}
            onClick={() => onSeleziona(v.id)}
            className="
              flex items-center gap-4 p-4
              bg-white rounded-2xl shadow-roamly
              hover:shadow-roamly-lg
              active:scale-[0.98]
              transition-all duration-150
              text-left w-full
              focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3
            "
          >
            <div className="w-11 h-11 rounded-xl bg-roamly-g7
              flex items-center justify-center shrink-0 text-roamly-g2">
              <ViaggioCoverIcon value={v.cover_emoji} size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-dm-sans font-semibold text-sm text-roamly-text truncate">
                {v.nome}
                {v.stato_effettivo === 'in_corso' && (
                  <span className="ml-2 px-1.5 py-0.5 rounded-full bg-roamly-coral-light text-roamly-coral-dark font-dm-mono text-[9px] font-medium uppercase tracking-wide align-middle">
                    In corso
                  </span>
                )}
              </p>
              {v.destinazione && (
                <p className="font-dm-sans text-xs text-roamly-text/40 truncate mt-0.5">
                  {v.destinazione}
                </p>
              )}
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              className="text-roamly-text/20 shrink-0">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        ))}
      </div>
    </div>
  )
}
