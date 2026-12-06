import { useState } from 'react'
import { BedDouble, Plane, ExternalLink } from 'lucide-react'
import { aggiungiGiorni } from '@/lib/proposta-viaggio'

// ============================================================
// LinkPrenotazione — scorciatoie verso i siti di prenotazione
// Nessuna API e nessun prezzo salvato: apre il sito con la ricerca già
// compilata (destinazione e date), così il confronto dei prezzi resta
// sul sito di chi li vende.
//   · Hotel → Booking.com (ricerca per destinazione e date)
//   · Voli  → Skyscanner (il link vuole i codici aeroporto, es. MXP e FCO)
// ============================================================

const CHIAVE_ORIGINE = 'roamly-aeroporto-partenza'

function leggiOrigine(): string {
  try { return localStorage.getItem(CHIAVE_ORIGINE) ?? '' } catch { return '' }
}

function yymmdd(iso: string): string {
  return iso.slice(2).replace(/-/g, '')
}

const CODICE = /^[A-Za-z]{3}$/

interface Props {
  destinazione: string
  /** Data di partenza ISO, se nota */
  dataInizio: string | null
  giorni: number
}

export function LinkPrenotazione({ destinazione, dataInizio, giorni }: Props) {
  const [da, setDa] = useState(leggiOrigine)
  const [a, setA] = useState('')

  const ritorno = dataInizio ? aggiungiGiorni(dataInizio, Math.max(1, giorni) - 1) : null

  // Booking.com: ricerca per destinazione; le date solo se note e valide (almeno una notte)
  const parametri = new URLSearchParams({ ss: destinazione, group_adults: '2', no_rooms: '1', lang: 'it' })
  if (dataInizio) {
    parametri.set('checkin', dataInizio)
    parametri.set('checkout', ritorno && ritorno > dataInizio ? ritorno : aggiungiGiorni(dataInizio, 1))
  }
  const linkHotel = `https://www.booking.com/searchresults.html?${parametri.toString()}`

  const voliPronti = CODICE.test(da) && CODICE.test(a) && !!dataInizio && !!ritorno
  const linkVoli = voliPronti
    ? `https://www.skyscanner.it/transport/flights/${da.toLowerCase()}/${a.toLowerCase()}/${yymmdd(dataInizio as string)}/${yymmdd(ritorno as string)}/`
    : null

  function salvaOrigine(v: string) {
    const pulito = v.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()
    setDa(pulito)
    try { localStorage.setItem(CHIAVE_ORIGINE, pulito) } catch { /* noop */ }
  }

  const riga = 'flex items-center justify-between gap-3 h-12 px-4 rounded-2xl bg-roamly-g7 font-dm-sans text-sm font-semibold text-roamly-g0 active:scale-[0.98] transition-transform'

  return (
    <section className="bg-white rounded-2xl shadow-roamly p-4 flex flex-col gap-3">
      <div>
        <h2 className="font-dm-sans text-sm font-semibold text-roamly-g0">Prenota</h2>
        <p className="font-dm-sans text-xs text-roamly-text/45 mt-0.5">
          Apro il sito con la ricerca già pronta: i prezzi li confronti lì.
        </p>
      </div>

      <a href={linkHotel} target="_blank" rel="noopener noreferrer" className={riga}>
        <span className="inline-flex items-center gap-2"><BedDouble size={16} /> Cerca hotel su Booking.com</span>
        <ExternalLink size={14} className="text-roamly-text/40" />
      </a>

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <input
            value={da}
            onChange={(e) => salvaOrigine(e.target.value)}
            placeholder="Da (MXP)"
            aria-label="Aeroporto di partenza, tre lettere"
            maxLength={3}
            autoCapitalize="characters"
            className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-roamly-g7 border border-roamly-g5 outline-none font-dm-mono uppercase focus:border-roamly-g2"
            style={{ fontSize: 16 }}
          />
          <input
            value={a}
            onChange={(e) => setA(e.target.value.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase())}
            placeholder="A (FCO)"
            aria-label="Aeroporto di arrivo, tre lettere"
            maxLength={3}
            autoCapitalize="characters"
            className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-roamly-g7 border border-roamly-g5 outline-none font-dm-mono uppercase focus:border-roamly-g2"
            style={{ fontSize: 16 }}
          />
        </div>
        {linkVoli ? (
          <a href={linkVoli} target="_blank" rel="noopener noreferrer" className={riga}>
            <span className="inline-flex items-center gap-2"><Plane size={16} /> Cerca voli su Skyscanner</span>
            <ExternalLink size={14} className="text-roamly-text/40" />
          </a>
        ) : (
          <p className="font-dm-sans text-xs text-roamly-text/45">
            Per i voli scrivi i codici dei due aeroporti (es. MXP, FCO){!dataInizio ? ' e scegli la data di partenza' : ''}.
          </p>
        )}
      </div>
    </section>
  )
}
