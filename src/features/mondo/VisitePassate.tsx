import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, X } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { queryKeys } from '@/lib/queryKeys'
import { puntoInterno, type GeoData } from './geo'
import { nomePaese } from './paesi-it'
import { salvaLuoghiPassati, type LuogoPassato } from './mondoService'
import { verificaMondo, visitePrima } from './verificaMondo'
import type { Visita } from './types'

// "Dove sei già stato": chi ha viaggiato prima di Roamly segna qui paesi e regioni.
// Sono visite vere (origine 'prima'): le statistiche si ricalcolano come sempre.
// Le visite nate dai ricordi si vedono spuntate e bloccate: qui non si toccano.

const chiave = (paese: string, regione: string | null) => (regione ? `${paese}|${regione}` : paese)

interface Props { geo: GeoData; visite: Visita[]; onChiudi: () => void }

export function VisitePassate({ geo, visite, onChiudi }: Props) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const { showSuccess, showInfo, showError } = useToast()
  const chiudiRef = useRef<HTMLButtonElement>(null)

  // Stato iniziale: cosa è già segnato a mano (con l'id da togliere) e cosa viene dai ricordi
  const { iniziali, reali } = useMemo(() => {
    const iniziali = new Map<string, string>()
    const reali = new Set<string>()
    for (const v of visite) {
      const k = chiave(v.paese, geo.regioniPerPaese[v.paese] ? v.regione : null)
      if (v.passata) iniziali.set(k, v.id)
      else reali.add(k)
    }
    return { iniziali, reali }
  }, [visite, geo])

  const [scelte, setScelte] = useState<Set<string>>(() => new Set(iniziali.keys()))
  const [aperto, setAperto] = useState<string | null>(null)
  const [cerca, setCerca] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [errore, setErrore] = useState(false)

  useEffect(() => {
    chiudiRef.current?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onChiudi() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onChiudi])

  const paesi = useMemo(() => {
    const q = cerca.trim().toLowerCase()
    return geo.mondo.map(f => f.properties.n)
      .filter((n, i, a) => a.indexOf(n) === i)
      .map(n => ({ n, it: nomePaese(n) }))
      .filter(p => !q || p.it.toLowerCase().includes(q) || p.n.toLowerCase().includes(q))
      .sort((a, b) => a.it.localeCompare(b.it, 'it'))
  }, [geo, cerca])

  const regioniDi = (paese: string) =>
    geo.regioni.filter(f => f.properties.c === paese).map(f => f.properties.r).sort((a, b) => a.localeCompare(b, 'it'))

  const attiva = (k: string) => scelte.has(k) || reali.has(k)
  const cambia = (k: string) => {
    if (reali.has(k)) return
    setScelte(s => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n })
  }
  const tutteLe = (paese: string, si: boolean) => setScelte(s => {
    const n = new Set(s)
    for (const r of regioniDi(paese)) { const k = chiave(paese, r); if (reali.has(k)) continue; si ? n.add(k) : n.delete(k) }
    return n
  })

  const daAggiungere = [...scelte].filter(k => !iniziali.has(k) && !reali.has(k))
  const daTogliere = [...iniziali].filter(([k]) => !scelte.has(k)).map(([, id]) => id)
  const modifiche = daAggiungere.length + daTogliere.length

  async function salva() {
    if (!user || salvando || modifiche === 0) return
    setSalvando(true); setErrore(false)
    try {
      const luoghi: LuogoPassato[] = []
      for (const k of daAggiungere) {
        const [paese, regione = null] = k.split('|')
        const p = puntoInterno(geo, paese, regione)
        if (!p) continue
        luoghi.push({ paese, regione, nome: regione ?? nomePaese(paese), lng: p[0], lat: p[1] })
      }
      const prima = await visitePrima(qc, user.id)
      await salvaLuoghiPassati(user.id, luoghi, daTogliere)
      if (luoghi.length > 0) await verificaMondo(qc, user.id, prima, showInfo, 'riepilogo')
      else await qc.invalidateQueries({ queryKey: queryKeys.mondo.visite(user.id) })
      showSuccess('Il tuo mondo è aggiornato')
      onChiudi()
    } catch (e) {
      console.error('[Mondo] luoghi già visitati non salvati:', e)
      setErrore(true)
      showError('Non sono riuscito a salvare. Riprova.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="titolo-passato"
      className="fixed inset-0 z-50 bg-roamly-bg flex flex-col">
      <header className="flex items-center gap-2 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-3 border-b border-roamly-g5">
        <div className="flex-1 min-w-0">
          <h2 id="titolo-passato" className="font-lora text-xl text-roamly-g0">Dove sei già stato</h2>
          <p className="font-dm-sans text-xs text-roamly-muted">Segna i posti visitati prima di Roamly.</p>
        </div>
        <button ref={chiudiRef} type="button" onClick={onChiudi} aria-label="Chiudi senza salvare"
          className="w-11 h-11 flex items-center justify-center rounded-full text-roamly-g0 focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3">
          <X size={20} />
        </button>
      </header>

      <div className="px-5 py-3">
        <label className="sr-only" htmlFor="cerca-paese">Cerca un paese</label>
        <input id="cerca-paese" type="search" value={cerca} onChange={e => setCerca(e.target.value)} placeholder="Cerca un paese"
          className="w-full h-11 px-4 rounded-full border border-roamly-g5 bg-white font-dm-sans text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3" />
      </div>

      <ul className="flex-1 overflow-y-auto px-5 pb-4 flex flex-col gap-1.5">
        {paesi.map(({ n, it }) => {
          const regioni = regioniDi(n)
          if (regioni.length === 0) {
            const k = chiave(n, null)
            return <li key={n}><Riga etichetta={it} attiva={attiva(k)} bloccata={reali.has(k)} onClick={() => cambia(k)} /></li>
          }
          const conta = regioni.filter(r => attiva(chiave(n, r))).length
          const espanso = aperto === n || (!!cerca.trim() && paesi.length === 1)
          return (
            <li key={n} className="rounded-2xl bg-white border border-roamly-g5">
              <button type="button" aria-expanded={espanso} onClick={() => setAperto(espanso ? null : n)}
                className="w-full min-h-11 px-4 flex items-center justify-between gap-2 font-dm-sans text-sm text-roamly-g0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3 rounded-2xl">
                <span>{it} <span className="text-roamly-muted text-xs">· {conta} su {regioni.length} regioni</span></span>
                <ChevronDown size={16} className={`transition-transform ${espanso ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              {espanso && (
                <div className="px-3 pb-3 flex flex-col gap-1.5">
                  <div className="flex gap-2 pb-1">
                    <button type="button" onClick={() => tutteLe(n, true)} className="min-h-11 px-4 rounded-full border border-roamly-g5 font-dm-sans text-xs font-medium text-roamly-g0">Tutte</button>
                    <button type="button" onClick={() => tutteLe(n, false)} className="min-h-11 px-4 rounded-full border border-roamly-g5 font-dm-sans text-xs font-medium text-roamly-g0">Nessuna</button>
                  </div>
                  {regioni.map(r => {
                    const k = chiave(n, r)
                    return <Riga key={r} etichetta={r} attiva={attiva(k)} bloccata={reali.has(k)} onClick={() => cambia(k)} />
                  })}
                </div>
              )}
            </li>
          )
        })}
        {paesi.length === 0 && <li className="font-dm-sans text-sm text-roamly-muted text-center py-6">Nessun paese trovato.</li>}
      </ul>

      <footer className="px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-roamly-g5 bg-roamly-bg">
        {errore && <p role="alert" className="font-dm-sans text-xs text-red-600 mb-2">Salvataggio non riuscito. Controlla la connessione e riprova.</p>}
        <button type="button" onClick={salva} disabled={modifiche === 0 || salvando}
          className="w-full h-12 rounded-full bg-roamly-g0 text-white font-dm-sans text-sm font-semibold disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3">
          {salvando ? 'Salvo…' : modifiche === 0 ? 'Nessuna modifica' : `Salva (${modifiche} ${modifiche === 1 ? 'modifica' : 'modifiche'})`}
        </button>
      </footer>
    </div>
  )
}

function Riga({ etichetta, attiva, bloccata, onClick }: { etichetta: string; attiva: boolean; bloccata: boolean; onClick: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={attiva} aria-disabled={bloccata} onClick={onClick}
      className={`w-full min-h-11 px-4 rounded-2xl border flex items-center gap-3 text-left font-dm-sans text-sm
        focus:outline-none focus-visible:ring-2 focus-visible:ring-roamly-g3
        ${attiva ? 'bg-roamly-g6 border-roamly-g3 text-roamly-g0' : 'bg-white border-roamly-g5 text-roamly-g0'}`}>
      <span className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${attiva ? 'bg-roamly-g0 border-roamly-g0 text-white' : 'border-roamly-g4'}`} aria-hidden="true">
        {attiva && <Check size={14} />}
      </span>
      <span className="flex-1">{etichetta}</span>
      {bloccata && <span className="text-xs text-roamly-muted">Con Roamly</span>}
    </button>
  )
}
