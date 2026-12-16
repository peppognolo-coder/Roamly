import { X } from 'lucide-react'
import type { Modalita, MondoStats } from './types'
import { nomePaese } from './paesi-it'

interface Props {
  paese: string
  stats: MondoStats
  regioniTotali: number | undefined
  modalita: Modalita
  onChiudi: () => void
}

export function SchedaPaese({ paese, stats, regioniTotali, modalita, onChiudi }: Props) {
  const nome = nomePaese(paese)
  const regioni = stats.perPaese[paese]
  const visitato = !!regioni
  const perc = Math.round((stats.percentuale[paese] ?? 0) * 100)

  let corpo: React.ReactNode
  if (!visitato) {
    corpo = regioniTotali
      ? `Non ancora visitato. Ha ${regioniTotali} regioni da scoprire.`
      : 'Non ancora visitato. Una visita lo sblocca.'
  } else if (!regioniTotali) {
    corpo = 'Sbloccato. Per questo paese non abbiamo ancora i dati sulle regioni, quindi una visita vale il 100%.'
  } else if (modalita === 'semplice') {
    corpo = `Sbloccato con una visita. Regioni toccate: ${regioni.size} su ${regioniTotali}.`
  } else {
    corpo = (
      <>
        <span className="block h-2 rounded-full bg-white/15 overflow-hidden my-2" role="progressbar"
          aria-valuenow={perc} aria-valuemin={0} aria-valuemax={100} aria-label={`${nome} scoperto al ${perc}%`}>
          <span className="block h-full bg-[#2dd4bf]" style={{ width: `${perc}%` }} />
        </span>
        {regioni.size} regioni su {regioniTotali}: {[...regioni].filter(r => r !== '*').join(', ')}.
      </>
    )
  }

  return (
    <section aria-label={`Scheda di ${nome}`}
      className="relative rounded-2xl bg-[#0c1a23] text-white px-4 py-3.5 shadow-roamly">
      <button type="button" onClick={onChiudi} aria-label="Chiudi la scheda"
        className="absolute top-1 right-1 w-11 h-11 flex items-center justify-center rounded-full text-white/70
          focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2dd4bf]">
        <X size={18} />
      </button>
      <h3 className="font-lora text-lg pr-10">
        {visitato ? '🔓' : '🔒'} {nome}
        {visitato && regioniTotali && modalita === 'percentuale' ? ` · ${perc}%` : ''}
      </h3>
      <p className="font-dm-sans text-sm text-white/80 mt-1">{corpo}</p>
    </section>
  )
}
