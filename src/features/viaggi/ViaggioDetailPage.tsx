import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useState, useEffect, useMemo } from 'react'
import { Globe, Check, NotebookPen, Heart, Star, UserPlus, Users, Sparkles, ChevronRight, Move, X, MapPin } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { motion } from 'framer-motion'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { AvatarStack } from '@/components/ui/AvatarStack'
import { PageLayout }       from '@/components/layout/PageLayout'
import { AnimatedPage }       from '@/components/layout/AnimatedPage'
import { Button }           from '@/components/ui/Button'
import { StatoBadge }       from './StatoBadge'
import { ViaggioForm }      from './ViaggioForm'
import { formatDataViaggio, calcolaPercentualeTrascorsa, calcolaDurataViaggio } from '@/lib/viaggi-utils'
import { useViaggio, useStatisticheViaggio } from '@/hooks/useViaggi'
import { useUpdateViaggio, useDeleteViaggio } from '@/hooks/useCrudViaggio'
import { useMioRuolo, useMembriViaggio } from '@/hooks/useMembri'
import { useInvitoLink }    from '@/hooks/useInviti'
import { useRealtimeSync }  from '@/hooks/useRealtimeSync'
import { useAuth }          from '@/hooks/useAuth'
import { useBudgetVoci, useBudgetPagamenti } from '@/hooks/useBudget'
import { calcolaSaldi, calcolaGiroConti } from '@/lib/budget-utils'
import { queryKeys }        from '@/lib/queryKeys'
import { coloreIniziale }   from '@/lib/avatar-utils'
import { RicordoCard }           from '@/features/momenti/RicordoCard'
import { PianificaHub }          from '@/features/pianifica/PianificaHub'
import { ShareCardViaggio }      from './ShareCardViaggio'
import { LinkPubblicoSheet }    from './LinkPubblicoSheet'
import { useRicordi }       from '@/hooks/useRicordi'
import { useLuoghiSalvati } from '@/hooks/useLuoghiSalvati'
import { useReorderRicordi } from '@/hooks/useCrudRicordo'
import type { Ricordo } from '@/types'
import { useCoversByViaggio, useCoverViaggio, useFotoCountByViaggio } from '@/hooks/useFoto'
import type { ViaggioFormData } from './ViaggioForm'
import { useIndietro } from '@/hooks/useIndietro'

// ============================================================
// ViaggioDetailPage — /viaggi/:id
// Hero scuro (foto copertina o gradiente) con statistiche inline
// (% giorni trascorsi, spesi, ricordi) · 3 tab: Pianifica / Ricordi /
// Persone (il Racconto immersivo non è più un tab — si raggiunge
// dalla card di recap a fine viaggio, vedi RecapViaggioPage →
// RaccontoPage). Modifica inline · Eliminazione con conferma.
// ============================================================

const formatEuro = (n: number) =>
  n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })

function iniziali(nome: string | null): string {
  if (!nome) return '?'
  return nome.trim().split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2)
}

// ------------------------------------------------------------
// RicordoCardSortable — wrapper esterno a RicordoCard con la
// maniglia di drag. Drag-and-drop: solo la maniglia (icona Move)
// attiva il listener di dnd-kit — il resto della card resta un
// tap normale che naviga al dettaglio, senza rischio di attivare
// un drag per sbaglio (stesso pattern di ChecklistItemRow/FotoTile).
// ------------------------------------------------------------

interface RicordoCardSortableProps {
  ricordo: Ricordo
  coverUrl: string | undefined
  riordinabile: boolean
}

function RicordoCardSortable({ ricordo, coverUrl, riordinabile }: RicordoCardSortableProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: ricordo.id,
    disabled: !riordinabile,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div ref={setNodeRef} style={style} className="relative">
      <RicordoCard ricordo={ricordo} coverUrl={coverUrl} />
      {riordinabile && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          className="
            absolute right-2 bottom-2 z-10
            w-7 h-7 flex items-center justify-center
            bg-black/50 backdrop-blur-sm rounded-full
            text-white touch-none cursor-grab active:cursor-grabbing
          "
          aria-label="Trascina per riordinare"
        >
          <Move size={13} />
        </button>
      )}
    </div>
  )
}

export function ViaggioDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const indietro = useIndietro()
  const [searchParams, setSearchParams] = useSearchParams()

  const { data: viaggio, isLoading } = useViaggio(id)
  const { data: stats } = useStatisticheViaggio(id)
  // Posti di "Voglio andarci" collegati al viaggio: abilitano la proposta di programma
  const { luoghi: luoghiSalvati } = useLuoghiSalvati()
  const haPostiSalvati = luoghiSalvati.some((l) => l.viaggio_id === id)
  const { data: ricordi = [], isLoading: isLoadingRicordi } = useRicordi(id)
  const { reorder: reorderRicordi } = useReorderRicordi(id ?? '')
  // Ordine manuale (drag & drop) solo per questa pagina — Diario/Home/
  // Racconto continuano a leggere la stessa cache nell'ordine per data.
  const ricordiOrdinati = useMemo(
    () => [...ricordi].sort((a, b) => a.ordine - b.ordine),
    [ricordi]
  )
  const sensorsRicordi = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } })
  )
  function handleDragEndRicordi(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = ricordiOrdinati.findIndex((r) => r.id === active.id)
    const newIndex = ricordiOrdinati.findIndex((r) => r.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return
    const riordinati = arrayMove(ricordiOrdinati, oldIndex, newIndex)
    const ordiniOriginali = ricordiOrdinati.map((r) => r.ordine).sort((a, b) => a - b)
    reorderRicordi(riordinati.map((r, i) => ({ id: r.id, ordine: ordiniOriginali[i] })))
  }
  // Covers caricate in parallelo con i ricordi — anti N+1 su RicordoCard
  const { data: coversMap }    = useCoversByViaggio(id)
  // Cover visuale del viaggio — foto più recente is_cover=true tra i ricordi
  const { data: coverViaggio }  = useCoverViaggio(id)
  // Conteggio foto per ricordo — per statistiche giorno nel Diario
  const { data: fotoCount }     = useFotoCountByViaggio(id)
  // Spesi totale — per lo stat inline nell'hero
  const { data: voci = [] }     = useBudgetVoci(id)

  const { updateViaggio, isLoading: isUpdating, isSuccess: updateSuccess, error: updateError } =
    useUpdateViaggio(id ?? '')
  const { deleteViaggio, isLoading: isDeleting, error: deleteError } = useDeleteViaggio()
  const { data: mioRuolo } = useMioRuolo(id)
  const { data: membri = [] } = useMembriViaggio(id)
  const { data: pagamenti = [] } = useBudgetPagamenti(id)
  const { user } = useAuth()
  const { condividi: condividiInvito, isLoading: isInvitando } = useInvitoLink(id ?? '', viaggio?.nome ?? '')

  useRealtimeSync('viaggi', 'id', id, [queryKeys.viaggi.detail(id ?? '')])
  useRealtimeSync('ricordi', 'viaggio_id', id, [queryKeys.ricordi.byViaggio(id ?? '')])

  const [isEditing, setIsEditing]     = useState(false)
  const [showLinkPubblico, setShowLinkPubblico] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  // La tab attiva vive nell'URL (?tab=): così, entrando in una sezione di
  // Pianifica e tornando indietro, si riapre la stessa tab e non Ricordi.
  // replace: cambiare tab non riempie la cronologia di passi inutili.
  const tabParam = searchParams.get('tab')
  const tab: 'ricordi' | 'pianifica' | 'persone' =
    tabParam === 'pianifica' || tabParam === 'persone' ? tabParam : 'ricordi'
  const setTab = (t: 'ricordi' | 'pianifica' | 'persone') =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('tab', t)
      return next
    }, { replace: true })
  const [showShare, setShowShare]     = useState(false)

  // Guida dopo la creazione (?nuovo=1): tre primi passi, chiudibile
  const mostraBenvenuto = searchParams.get('nuovo') === '1'
  const chiudiBenvenuto = () =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('nuovo')
      return next
    }, { replace: true })

  // Chiude il form solo dopo che la mutation è completata con successo.
  // useEffect reagisce al cambio di updateSuccess senza timer o setState
  // dentro callback asincroni — nessun aggiornamento su componente smontato.
  useEffect(() => {
    if (updateSuccess) {
      setIsEditing(false)
    }
  }, [updateSuccess])

  // ---- Loading ----
  if (isLoading) {
    return (
      <PageLayout>
        <SkeletonDetail />
      </PageLayout>
    )
  }

  // ---- Not found ----
  if (!viaggio) {
    return (
      <PageLayout>

        <div className="flex flex-col items-center justify-center gap-4 py-20 px-5 text-center">
          <p className="font-lora text-xl text-roamly-g0">Viaggio non trovato</p>
          <Button variant="secondary" onClick={() => navigate('/viaggi')}>
            Torna ai viaggi
          </Button>
        </div>
      </PageLayout>
    )
  }

  // ---- Handlers ----
  function handleUpdate(data: ViaggioFormData) {
    // setIsEditing(false) NON va qui — il form si chiude solo dopo
    // che la mutation ha avuto successo (gestito dall'useEffect sopra).
    updateViaggio({
      nome:         data.nome,
      destinazione: data.destinazione || null,
      paese:        data.paese        || null,
      paese_codice: data.paese_codice || null,
      destinazione_lat: data.destinazione_lat ?? null,
      destinazione_lng: data.destinazione_lng ?? null,
      data_inizio:  data.data_inizio  || null,
      data_fine:    data.data_fine    || null,
      cover_emoji:  data.cover_emoji  ?? viaggio!.cover_emoji,
    })
  }

  function handleDelete() {
    if (id) deleteViaggio(id)
  }

  const dataFormattata = formatDataViaggio(viaggio.data_inizio, viaggio.data_fine)
  const durataGiorni   = calcolaDurataViaggio(viaggio.data_inizio, viaggio.data_fine)
  const totFoto        = fotoCount ? Array.from(fotoCount.values()).reduce((a, b) => a + b, 0) : 0
  const totaleSpese    = voci.reduce((sum, v) => sum + v.importo, 0)
  const percentualeTrascorsa = calcolaPercentualeTrascorsa(viaggio.data_inizio, viaggio.data_fine)
  const condiviso       = membri.length > 1

  // Stat inline nell'hero — % giorni trascorsi (solo se il viaggio ha
  // entrambe le date), spesi totale, numero ricordi.
  const heroStats: { valore: string; etichetta: string }[] = [
    ...(percentualeTrascorsa !== null
      ? [{ valore: `${percentualeTrascorsa}%`, etichetta: 'del viaggio' }]
      : []),
    { valore: formatEuro(totaleSpese), etichetta: condiviso ? `spesi in ${membri.length}` : 'spesi' },
    { valore: String(stats?.ricordi ?? 0), etichetta: (stats?.ricordi ?? 0) === 1 ? 'ricordo' : 'ricordi' },
  ]

  // Riepilogo debiti per il tab Persone — un'unica riga come nel
  // mockup ("Ilaria è in debito di € 186 · Due giri e siete pari"),
  // non l'intera card Bilanci (quella resta nel Budget).
  const saldiPersone = condiviso
    ? calcolaSaldi(voci, pagamenti, membri.map((m) => ({ userId: m.user_id, nome: m.display_name ?? 'Utente' })))
    : []
  const giroContiPersone = condiviso ? calcolaGiroConti(saldiPersone) : []
  const maggiorDebitore = saldiPersone
    .filter((s) => s.saldo < -0.01)
    .sort((a, b) => a.saldo - b.saldo)[0]

  return (
    <PageLayout>
      <AnimatedPage>
      <div className="flex flex-col">

        {/* Header */}
        <header className="px-5 pt-14 pb-2">
          <div className="flex items-center gap-3 mb-4">
            <button
              onClick={indietro}
              className="
                w-9 h-9 rounded-xl
                flex items-center justify-center
                bg-roamly-g7 shadow-roamly
                hover:bg-roamly-g6 active:scale-[0.98]
                transition-all duration-150
                focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3
              "
              aria-label="Torna ai viaggi"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <div className="flex-1" />
            {/* Azioni */}
            {mioRuolo === 'proprietario' && (
              <button
                onClick={condividiInvito}
                disabled={isInvitando}
                className="
                  w-9 h-9 rounded-xl flex items-center justify-center
                  bg-roamly-g6
                  hover:bg-roamly-g5 active:scale-[0.98]
                  transition-all duration-150
                  disabled:opacity-50
                "
                aria-label="Invita al viaggio"
                title="Invita"
              >
                {isInvitando ? (
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-roamly-g1 border-t-transparent animate-spin" />
                ) : (
                  <UserPlus size={16} className="text-roamly-g1" />
                )}
              </button>
            )}
            {mioRuolo && (
              (membri?.length ?? 0) > 1 ? (
                <button
                  onClick={() => setTab('persone')}
                  className="
                    rounded-xl p-0.5
                    hover:bg-roamly-g6 active:scale-[0.98]
                    transition-all duration-150
                  "
                  aria-label="Persone del viaggio"
                  title="Persone"
                >
                  <AvatarStack viaggioId={id ?? ''} size="md" maxVisible={3} />
                </button>
              ) : (
                <button
                  onClick={() => setTab('persone')}
                  className="
                    w-9 h-9 rounded-xl flex items-center justify-center
                    bg-roamly-g6
                    hover:bg-roamly-g5 active:scale-[0.98]
                    transition-all duration-150
                  "
                  aria-label="Persone del viaggio"
                  title="Persone"
                >
                  <Users size={16} className="text-roamly-g1" />
                </button>
              )
            )}
            {mioRuolo === 'proprietario' && (
              <button
                onClick={() => setShowLinkPubblico(true)}
                className="
                  w-9 h-9 rounded-xl flex items-center justify-center
                  bg-roamly-g6
                  hover:bg-roamly-g5 active:scale-[0.98]
                  transition-all duration-150
                "
                aria-label="Pagina pubblica del viaggio"
                title="Pagina pubblica"
              >
                <Globe size={16} className="text-roamly-g1" />
              </button>
            )}
            <button
              onClick={() => setShowShare(true)}
              className="
                w-9 h-9 rounded-xl flex items-center justify-center
                bg-roamly-g6
                hover:bg-roamly-g5 active:scale-[0.98]
                transition-all duration-150
              "
              aria-label="Condividi viaggio"
              title="Condividi"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                className="text-roamly-g1">
                <circle cx="18" cy="5" r="3"/>
                <circle cx="6" cy="12" r="3"/>
                <circle cx="18" cy="19" r="3"/>
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/>
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
              </svg>
            </button>
            <button
              onClick={() => setIsEditing(!isEditing)}
              className="
                px-3 py-1.5 rounded-xl
                font-dm-sans text-sm font-medium
                text-roamly-g1 bg-roamly-g6
                hover:bg-roamly-g5 active:scale-[0.98]
                transition-all duration-150
              "
            >
              {isEditing ? 'Annulla' : 'Modifica'}
            </button>
          </div>

          {/* Destinazione + stato — sopra l'hero, non dentro (testo bianco
              su sfondo scuro sarebbe illeggibile per lo StatoBadge chiaro) */}
          {(viaggio.destinazione || viaggio.paese) && (
            <div className="flex items-center gap-2 mb-2">
              <p className="font-dm-sans text-sm text-roamly-g2">
                {[viaggio.destinazione, viaggio.paese].filter(Boolean).join(', ')}
              </p>
              <StatoBadge stato={viaggio.stato_effettivo} size="sm" />
            </div>
          )}

          {/* Hero viaggio — card scura (foto copertina se disponibile,
              altrimenti gradiente) con nome, date e statistiche inline,
              come nel mockup. */}
          <div className="rounded-[20px] overflow-hidden bg-roamly-g0">
            <div
              className="relative h-[118px]"
              style={{
                // Nome condiviso con la fascia di ViaggioCard (transizione lista → viaggio)
                viewTransitionName: id ? `cover-${id}` : undefined,
                ...(!coverViaggio ? { background: 'linear-gradient(150deg, #123F58, #0B6F99 60%, #5FB8D9)' } : {}),
              }}
            >
              {coverViaggio && (
                <img src={coverViaggio} alt="" className="absolute inset-0 w-full h-full object-cover" />
              )}
              <div
                className={`absolute inset-0 ${coverViaggio ? 'bg-gradient-to-t from-roamly-g0 via-roamly-g0/30 to-transparent' : ''}`}
                style={!coverViaggio ? { backgroundImage: 'repeating-linear-gradient(115deg, rgba(255,255,255,.07) 0 2px, transparent 2px 11px)' } : undefined}
              />
              <div className="absolute left-4 bottom-3 right-4">
                <p className="font-lora text-xl font-semibold text-white leading-tight truncate">
                  {viaggio.nome}
                </p>
                <p className="font-dm-mono text-[10.5px] text-white/55 mt-1">
                  {[
                    dataFormattata,
                    durataGiorni ? `${durataGiorni} ${durataGiorni === 1 ? 'giorno' : 'giorni'}` : null,
                    membri.length > 0 ? `${membri.length} ${membri.length === 1 ? 'persona' : 'persone'}` : null,
                  ].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 px-4 py-3.5">
              {heroStats.map((s, i) => (
                <div key={i}>
                  <p className="font-dm-mono text-base font-medium text-white">
                    {s.valore}
                  </p>
                  <p className="font-dm-sans text-[10px] text-white/50 mt-1 truncate">
                    {s.etichetta}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </header>

        <div className="px-5 pt-5 pb-6 flex flex-col gap-5">

          {/* Primi passi — compare una volta, subito dopo la creazione */}
          {mostraBenvenuto && !isEditing && (
            <div className="bg-white rounded-2xl shadow-roamly p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-lora text-base font-semibold text-roamly-g0">Viaggio creato</p>
                  <p className="font-dm-sans text-xs text-roamly-text/50 mt-0.5">Da dove vuoi partire?</p>
                </div>
                <button
                  type="button"
                  onClick={chiudiBenvenuto}
                  aria-label="Chiudi"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-roamly-text/40 hover:bg-roamly-g7"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {[
                  viaggio.stato_effettivo === 'pianificato'
                    ? (haPostiSalvati
                        ? { tag: 'PRO', label: 'Crea il programma dai tuoi posti', path: `/viaggi/${id}/proposta` }
                        : { tag: 'ITI', label: 'Costruisci l\'itinerario', path: `/viaggi/${id}/itinerario` })
                    : { tag: 'RIC', label: 'Scrivi il primo ricordo', path: `/nuovo-ricordo?viaggioId=${id}` },
                  { tag: 'PRE', label: 'Aggiungi le prenotazioni', path: `/viaggi/${id}/prenotazioni` },
                  { tag: 'VAL', label: 'Prepara la valigia', path: `/viaggi/${id}/valigia` },
                ].map((p) => (
                  <button
                    key={p.tag}
                    type="button"
                    onClick={() => navigate(p.path)}
                    className="flex items-center gap-3 p-3 rounded-xl bg-roamly-g7 text-left active:scale-[0.98] transition-transform"
                  >
                    <span className="w-9 h-9 rounded-lg bg-white flex items-center justify-center font-dm-mono text-[10px] font-medium text-roamly-g1 shrink-0">
                      {p.tag}
                    </span>
                    <span className="flex-1 font-dm-sans text-sm font-medium text-roamly-g0">{p.label}</span>
                    <ChevronRight size={16} className="text-roamly-text/25" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Recap di fine viaggio — solo per viaggi conclusi. Unico
              punto d'accesso al Racconto immersivo (RaccontoPage), che
              non è più un tab qui sotto. */}
          {viaggio.stato_effettivo === 'concluso' && (
            <button
              onClick={() => navigate(`/viaggi/${id}/wrapped`)}
              className="
                flex items-center gap-3 p-4
                bg-gradient-to-r from-roamly-g0 to-roamly-g1
                rounded-2xl text-left
                active:scale-[0.98] transition-all duration-150
              "
            >
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Sparkles size={18} className="text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-dm-sans text-sm font-semibold text-white">
                  Il tuo viaggio, raccontato
                </p>
                <p className="font-dm-sans text-xs text-white/60">
                  Guarda il riepilogo animato, poi rileggi il racconto
                </p>
              </div>
              <ChevronRight size={18} className="text-white/60 shrink-0" />
            </button>
          )}

          {/* Form modifica */}
          {isEditing && (
            <div className="bg-white rounded-2xl shadow-roamly p-5">
              <h2 className="font-dm-sans font-semibold text-sm text-roamly-g2
                uppercase tracking-wider mb-4">
                Modifica viaggio
              </h2>
              {updateError && (
                <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-xl">
                  <p className="font-dm-sans text-sm text-red-600">{updateError}</p>
                </div>
              )}
              {updateSuccess && (
                <div className="mb-4 px-4 py-3 bg-roamly-g6 border border-roamly-g5 rounded-xl flex items-center gap-2">
                  <Check size={15} className="text-roamly-g1 shrink-0" />
                  <p className="font-dm-sans text-sm text-roamly-g1">Modifiche salvate</p>
                </div>
              )}
              <ViaggioForm
                viaggio={viaggio}
                onSubmit={handleUpdate}
                isLoading={isUpdating}
                submitLabel="Salva modifiche"
              />
            </div>
          )}

          {/* Tab Pianifica / Ricordi / Persone */}
          <div className="flex flex-col gap-4">

            {/* Tab bar — segmenti equi con bordo, come nel mockup.
                Sticky: resta visibile scorrendo la lista, così si cambia
                sezione senza tornare in cima. Limitata a questo blocco:
                sparisce con la fine del contenuto, sopra la BottomNav (z-40). */}
            <div
              role="tablist"
              aria-label="Sezioni del viaggio"
              className="sticky z-20 -mx-5 px-5 py-2 flex gap-1.5 bg-roamly-bg/95 backdrop-blur-sm"
              style={{ top: 'env(safe-area-inset-top, 0px)' }}
            >
              {(['pianifica', 'ricordi', 'persone'] as const).map((t) => (
                <button
                  key={t}
                  id={`tab-viaggio-${t}`}
                  role="tab"
                  type="button"
                  aria-selected={tab === t}
                  aria-controls="pannello-viaggio"
                  tabIndex={tab === t ? 0 : -1}
                  onClick={() => setTab(t)}
                  onKeyDown={(e) => {
                    // Frecce sinistra/destra spostano la selezione (pattern WAI-ARIA tabs)
                    const ordine = ['pianifica', 'ricordi', 'persone'] as const
                    const i = ordine.indexOf(t)
                    const prossimo =
                      e.key === 'ArrowRight' ? ordine[(i + 1) % ordine.length]
                      : e.key === 'ArrowLeft' ? ordine[(i + ordine.length - 1) % ordine.length]
                      : null
                    if (!prossimo) return
                    e.preventDefault()
                    setTab(prossimo)
                    document.getElementById(`tab-viaggio-${prossimo}`)?.focus()
                  }}
                  className={`
                    relative flex-1 h-[38px] rounded-xl border
                    font-dm-sans text-[12.5px] font-medium
                    transition-colors duration-150
                    ${tab === t
                      ? 'border-roamly-g0 text-white'
                      : 'bg-white border-roamly-g5 text-roamly-g1 hover:border-roamly-g4'
                    }
                  `}
                >
                  {/* Pillola che scorre da una tab all'altra (layoutId) */}
                  {tab === t && (
                    <motion.span
                      layoutId="viaggio-tab-pill"
                      className="absolute -inset-px rounded-xl bg-roamly-g0"
                      transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                    />
                  )}
                  <span className="relative">
                    {t === 'pianifica'
                      ? (viaggio.stato_effettivo === 'concluso' ? 'Pianificato' : 'Pianifica')
                      : t === 'ricordi' ? 'Ricordi' : 'Persone'}
                  </span>
                </button>
              ))}
            </div>

            <motion.div
              key={tab}
              id="pannello-viaggio"
              role="tabpanel"
              aria-labelledby={`tab-viaggio-${tab}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col gap-4"
            >
            {tab === 'ricordi' && (
              <button
                onClick={() => navigate(`/nuovo-ricordo?viaggioId=${id}`)}
                className="
                  flex items-center justify-center gap-1.5 h-[38px]
                  border border-dashed border-roamly-g5 rounded-xl
                  font-dm-sans text-xs font-medium text-roamly-g1
                  hover:bg-roamly-g7 active:scale-[0.98]
                  transition-all duration-150
                "
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                Scrivi un ricordo
              </button>
            )}

            {tab === 'ricordi' && (
              <button
                onClick={() => navigate(`/mappa?viaggio=${id}`)}
                className="
                  flex items-center justify-center gap-1.5 h-[38px]
                  border border-roamly-g5 rounded-xl
                  font-dm-sans text-xs font-medium text-roamly-g1
                  hover:bg-roamly-g7 active:scale-[0.98]
                  transition-all duration-150
                "
              >
                <MapPin size={13} />
                Vedi i ricordi sulla mappa
              </button>
            )}

            {/* Statistiche dei ricordi — riguardano solo questo tab (prima
                stavano sopra le tab e spingevano in basso tutto il resto) */}
            {tab === 'ricordi' && (
              <div className="bg-white rounded-2xl shadow-roamly p-5">
                <h2 className="font-dm-sans font-semibold text-sm text-roamly-g2
                  uppercase tracking-wider mb-4">
                  Statistiche
                </h2>
                <div className="grid grid-cols-3 gap-3">
                  <StatCard
                    label="Ricordi"
                    value={stats?.ricordi ?? 0}
                    icon={NotebookPen}
                  />
                  <StatCard
                    label="Preferiti"
                    value={stats?.preferiti ?? 0}
                    icon={Heart}
                  />
                  <StatCard
                    label="Highlight"
                    value={stats?.highlight ?? 0}
                    icon={Star}
                  />
                </div>
              </div>
            )}

            {/* Tab Pianifica */}
            {tab === 'pianifica' && (
              <PianificaHub viaggioId={id ?? ''} />
            )}

            {/* Tab Ricordi */}
            {tab === 'ricordi' && (
              isLoadingRicordi ? (
                <div className="flex flex-col gap-2">
                  {[1, 2].map((i) => (
                    <div key={i} className="flex gap-0 h-24 bg-white rounded-2xl shadow-roamly overflow-hidden">
                      <div className="w-20 bg-roamly-g6 animate-pulse shrink-0" />
                      <div className="flex-1 p-3.5 flex flex-col gap-2">
                        <div className="h-4 bg-roamly-g6 rounded animate-pulse w-3/4" />
                        <div className="h-3 bg-roamly-g6 rounded animate-pulse w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : ricordi.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-8 text-center
                  bg-white rounded-2xl shadow-roamly">
                  <span className="text-3xl">📖</span>
                  <div className="flex flex-col gap-1">
                    <p className="font-lora text-base font-semibold text-roamly-g0">
                      Questo viaggio aspetta ancora la sua storia.
                    </p>
                  </div>
                  <button
                    onClick={() => navigate(`/nuovo-ricordo?viaggioId=${id}`)}
                    className="
                      px-4 py-2 bg-roamly-g0 rounded-xl
                      font-dm-sans text-sm font-medium text-white
                      hover:bg-roamly-g1 active:scale-[0.98]
                      transition-all duration-150
                    "
                  >
                    Aggiungi il primo ricordo
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  <DndContext
                    sensors={sensorsRicordi}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEndRicordi}
                  >
                    <SortableContext
                      items={ricordiOrdinati.map((r) => r.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      <div className="flex flex-col gap-2">
                        {ricordiOrdinati.map((r) => (
                          <RicordoCardSortable
                            key={r.id}
                            ricordo={r}
                            coverUrl={coversMap?.get(r.id)}
                            riordinabile={ricordiOrdinati.length > 1}
                          />
                        ))}
                      </div>
                    </SortableContext>
                  </DndContext>
                  {ricordiOrdinati.length > 1 && (
                    <p className="font-dm-sans text-[11px] text-roamly-text/35 text-center">
                      Tieni premuto sull'icona <Move size={10} className="inline -mt-0.5" /> per riordinare.
                    </p>
                  )}
                </div>
              )
            )}

            {/* Tab Persone — riepilogo, come nel mockup: chi c'è (→ Membri)
                e un'unica riga sul debito residuo (→ Budget), non l'intera
                card Bilanci (quella resta nel dettaglio Budget). */}
            {tab === 'persone' && (
              <div className="flex flex-col gap-2.5">
                <button
                  onClick={() => navigate(`/viaggi/${id}/membri`)}
                  className="
                    flex items-center gap-3.5 p-4
                    bg-white rounded-2xl shadow-roamly
                    text-left w-full
                    active:scale-[0.98] hover:shadow-roamly-lg
                    transition-all duration-150
                    focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3
                  "
                >
                  <div className="flex -space-x-2.5 shrink-0">
                    {membri.slice(0, 3).map((m) => {
                      const nome = m.display_name ?? 'Utente'
                      return m.avatar_url ? (
                        <img
                          key={m.user_id}
                          src={m.avatar_url}
                          alt=""
                          className="w-9 h-9 rounded-full object-cover ring-2 ring-white"
                        />
                      ) : (
                        <span
                          key={m.user_id}
                          className="w-9 h-9 rounded-full ring-2 ring-white flex items-center justify-center font-lora text-xs font-semibold text-white"
                          style={{ background: coloreIniziale(nome) }}
                        >
                          {iniziali(m.display_name)}
                        </span>
                      )
                    })}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-dm-sans text-sm font-semibold text-roamly-g0">
                      {membri.length === 1 ? 'Solo tu nel viaggio' : `${membri.length} persone nel viaggio`}
                    </p>
                    <p className="font-dm-sans text-xs text-roamly-g2 truncate mt-0.5">
                      {membri.map((m) => (m.user_id === user?.id ? 'Tu' : (m.display_name ?? 'Utente'))).join(', ')}
                    </p>
                  </div>
                  <ChevronRight size={18} className="text-roamly-text/25 shrink-0" />
                </button>

                {mioRuolo === 'proprietario' && (
                  <button
                    onClick={condividiInvito}
                    disabled={isInvitando}
                    className="
                      flex items-center justify-center gap-1.5 py-3
                      border border-dashed border-roamly-g5 rounded-2xl
                      font-dm-sans text-sm font-medium text-roamly-g2
                      hover:bg-roamly-g7 active:scale-[0.98]
                      transition-all duration-150
                      disabled:opacity-50
                    "
                  >
                    <UserPlus size={15} />
                    Invita chi manca
                  </button>
                )}

                {/* Riepilogo debito — solo se il viaggio è condiviso */}
                {condiviso && totaleSpese > 0 && (
                  <button
                    onClick={() => navigate(`/viaggi/${id}/budget`)}
                    className="
                      flex items-center gap-3.5 p-4
                      bg-roamly-g0 rounded-2xl
                      text-left w-full
                      active:scale-[0.98] transition-all duration-150
                    "
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-dm-sans text-sm font-semibold text-white">
                        {maggiorDebitore
                          ? `${maggiorDebitore.userId === user?.id ? 'Sei' : `${maggiorDebitore.nome} è`} in debito di ${formatEuro(Math.abs(maggiorDebitore.saldo))}`
                          : 'Siete in pari'}
                      </p>
                      <p className="font-dm-sans text-xs text-white/55 mt-0.5">
                        {giroContiPersone.length > 0
                          ? `${giroContiPersone.length} ${giroContiPersone.length === 1 ? 'trasferimento' : 'trasferimenti'} e siete pari`
                          : 'Nessun trasferimento da fare'}
                      </p>
                    </div>
                    {giroContiPersone.length > 0 && (
                      <span className="font-dm-sans text-xs font-medium text-roamly-g5 shrink-0">
                        Salda
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}
            </motion.div>
          </div>

          {/* Zona pericolosa — Elimina */}
          {!isEditing && (
            <div className="border border-red-100 rounded-2xl p-5">
              <h2 className="font-dm-sans font-semibold text-sm text-red-400
                uppercase tracking-wider mb-2">
                Zona pericolosa
              </h2>
              <p className="font-dm-sans text-sm text-roamly-text/50 mb-4">
                Elimina il viaggio e tutti i ricordi associati.
                Questa azione è irreversibile.
              </p>
              {deleteError && (
                <p className="font-dm-sans text-sm text-red-500 mb-3">{deleteError}</p>
              )}
              {!showConfirm ? (
                <Button
                  variant="ghost"
                  onClick={() => setShowConfirm(true)}
                  className="text-red-500 hover:bg-red-50"
                >
                  Elimina viaggio
                </Button>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="font-dm-sans text-sm font-medium text-red-600">
                    Sei sicuro? Questa azione non può essere annullata.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      onClick={() => setShowConfirm(false)}
                      className="flex-1"
                    >
                      Annulla
                    </Button>
                    <Button
                      onClick={handleDelete}
                      isLoading={isDeleting}
                      className="flex-1 bg-red-500 hover:bg-red-600 text-white"
                    >
                      Elimina
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>
      </div>
      </AnimatedPage>
      {showLinkPubblico && id && (
        <LinkPubblicoSheet
          viaggioId={id}
          nomeViaggio={viaggio.nome}
          onClose={() => setShowLinkPubblico(false)}
        />
      )}
      {/* Share Card modal */}
      {showShare && (
        <ShareCardViaggio
          viaggio={viaggio}
          coverUrl={coverViaggio}
          numRicordi={stats?.ricordi ?? 0}
          numFoto={totFoto}
          onClose={() => setShowShare(false)}
        />
      )}
    </PageLayout>
  )
}

// ------------------------------------------------------------
// StatCard — singola statistica
// ------------------------------------------------------------

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value: number
  icon: LucideIcon
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 py-3 px-2
      bg-roamly-g7 rounded-xl">
      <Icon size={18} className="text-roamly-g3" />
      <span className="font-dm-mono text-xl font-medium text-roamly-g0">
        {value}
      </span>
      <span className="font-dm-sans text-xs text-roamly-text/50">
        {label}
      </span>
    </div>
  )
}

// ------------------------------------------------------------
// SkeletonDetail — loading state
// ------------------------------------------------------------

function SkeletonDetail() {
  return (
    <div className="px-5 pt-14 pb-6 flex flex-col gap-5">
      <div className="flex items-start gap-4">
        <div className="w-16 h-16 rounded-2xl bg-roamly-g6 animate-pulse shrink-0" />
        <div className="flex-1 flex flex-col gap-2 pt-1">
          <div className="h-6 bg-roamly-g6 rounded animate-pulse w-3/4" />
          <div className="h-4 bg-roamly-g6 rounded animate-pulse w-1/2" />
        </div>
      </div>
      <div className="h-32 bg-roamly-g6 rounded-2xl animate-pulse" />
    </div>
  )
}
