import { motion, useReducedMotion } from 'framer-motion'
import { BADGES, badgeSbloccati } from './badges'
import { livello } from './stats'
import type { MondoStats } from './types'
import type { BadgeSalvato } from './mondoService'

const nf = new Intl.NumberFormat('it-IT')

function Dato({ valore, etichetta }: { valore: string; etichetta: string }) {
  return (
    <div className="rounded-2xl bg-white border border-roamly-g5 px-3 py-3 text-center">
      <p className="font-lora text-xl text-roamly-g0 leading-none">{valore}</p>
      <p className="font-dm-sans text-[11px] text-roamly-muted mt-1.5">{etichetta}</p>
    </div>
  )
}

const DUE_MINUTI = 2 * 60 * 1000

export function ProfiloMondo({ stats, salvati }: { stats: MondoStats; salvati: BadgeSalvato[] }) {
  const riduci = useReducedMotion()
  const meritati = new Set(badgeSbloccati(stats))
  const data = new Map(salvati.map(b => [b.badge_id, b.sbloccato_il]))
  const lv = livello(stats, meritati.size)
  const pochi = stats.visite < 2

  return (
    <section aria-label="Profilo del viaggiatore" className="flex flex-col gap-4">
      <h2 className="font-dm-sans font-semibold text-sm text-roamly-ink-soft uppercase tracking-wider">
        Il tuo profilo di viaggiatore
      </h2>

      {/* Livello */}
      <div className="rounded-2xl bg-roamly-g0 text-white px-4 py-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-lora text-xl">{lv.nome}</p>
          <p className="font-dm-sans text-xs text-white/70">{nf.format(lv.punti)} punti</p>
        </div>
        <div className="h-2 rounded-full bg-white/20 overflow-hidden mt-3" role="progressbar" aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={Math.round(lv.avanzamento * 100)} aria-label={`Avanzamento verso il livello successivo`}>
          <div className="h-full bg-[#2dd4bf]" style={{ width: `${Math.round(lv.avanzamento * 100)}%` }} />
        </div>
        <p className="font-dm-sans text-xs text-white/70 mt-2">
          {lv.prossimo != null ? `Ti mancano ${nf.format(Math.max(0, lv.prossimo - lv.punti))} punti al prossimo livello.` : 'Hai raggiunto il livello più alto.'}
        </p>
      </div>

      {/* Numeri */}
      <div className="grid grid-cols-2 gap-2">
        <Dato valore={pochi ? '—' : `${nf.format(Math.round(stats.km))} km`} etichetta={pochi ? 'In linea d\'aria (servono 2 luoghi)' : 'In linea d\'aria tra i tuoi luoghi'} />
        <Dato valore={nf.format(stats.paesi.length)} etichetta={stats.paesi.length === 1 ? 'Paese' : 'Paesi'} />
        <Dato valore={nf.format(stats.regioni)} etichetta={stats.regioni === 1 ? 'Regione' : 'Regioni'} />
        <Dato valore={nf.format(stats.continenti)} etichetta={stats.continenti === 1 ? 'Continente' : 'Continenti'} />
      </div>

      {/* Badge */}
      <div>
        <p className="font-dm-sans text-sm text-roamly-ink-soft mb-2" id="titolo-badge-mondo">
          Badge: {meritati.size} su {BADGES.length}
        </p>
        <ul aria-labelledby="titolo-badge-mondo" className="grid grid-cols-3 gap-2">
          {BADGES.map(b => {
            const ok = meritati.has(b.id)
            const [v, g] = b.progresso(stats)
            const quando = data.get(b.id)
            const nuovo = ok && !!quando && Date.now() - new Date(quando).getTime() < DUE_MINUTI
            return (
              <motion.li key={b.id}
                initial={nuovo && !riduci ? { scale: 0.85, opacity: 0.4 } : false}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 16 }}
                className={`rounded-2xl border px-2 py-3 text-center ${ok ? 'bg-white border-[#2dd4bf]' : 'bg-roamly-g6 border-roamly-g5'}`}>
                <p className={`text-2xl leading-none ${ok ? '' : 'grayscale opacity-40'}`} aria-hidden="true">{b.icona}</p>
                <p className="font-dm-sans text-xs font-semibold text-roamly-g0 mt-1.5 leading-tight">{b.titolo}</p>
                <p className="font-dm-sans text-[10px] text-roamly-muted mt-0.5 leading-tight">
                  {ok
                    ? (quando ? `Sbloccato il ${new Date(quando).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Sbloccato')
                    : b.descrizione}
                </p>
                {!ok && (
                  <div className="h-1 rounded-full bg-roamly-g5 overflow-hidden mt-1.5">
                    <div className="h-full bg-roamly-g3" style={{ width: `${Math.min(100, Math.round((v / g) * 100))}%` }} />
                  </div>
                )}
                <span className="sr-only">{ok ? 'Sbloccato' : `Non ancora sbloccato: ${Math.min(100, Math.round((v / g) * 100))}%`}</span>
              </motion.li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
