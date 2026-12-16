import { Component } from 'react'
import type { ReactNode } from 'react'

/** Se il globo non si carica (rete assente al primo accesso, errore nel codice), la pagina resta usabile:
 *  l'elenco dei paesi e il profilo continuano a funzionare, solo la mappa è sostituita da un messaggio. */
export function MappaNonDisponibile({ onRiprova }: { onRiprova?: () => void }) {
  return (
    <div role="alert" className="w-full h-full flex flex-col items-center justify-center gap-3 px-6 text-center bg-[#0c1a23] text-white">
      <p className="font-lora text-lg">Il globo non si apre</p>
      <p className="font-dm-sans text-sm text-white/75 max-w-[280px]">
        Succede se il dispositivo non supporta la grafica 3D o se la connessione manca. L'elenco dei paesi qui sotto è comunque completo.
      </p>
      {onRiprova && (
        <button type="button" onClick={onRiprova}
          className="h-11 px-5 rounded-full bg-white text-[#0c1a23] font-dm-sans text-sm font-semibold
            focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2dd4bf]">
          Riprova
        </button>
      )}
    </div>
  )
}

export class MappaBoundary extends Component<{ children: ReactNode }, { errore: boolean }> {
  state = { errore: false }
  static getDerivedStateFromError() { return { errore: true } }
  componentDidCatch(e: unknown) { console.error('[Mondo] globo non caricato:', e) }
  render() {
    return this.state.errore
      ? <MappaNonDisponibile onRiprova={() => this.setState({ errore: false })} />
      : this.props.children
  }
}
