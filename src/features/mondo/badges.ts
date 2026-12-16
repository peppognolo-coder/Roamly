import type { MondoStats } from './types'

export interface BadgeDef { id: string; icona: string; titolo: string; descrizione: string; progresso: (s: MondoStats) => [number, number] }

// Il catalogo è codice: per aggiungere un badge basta una riga. Gli id sono stabili (finiscono in badge_sbloccati).
export const BADGES: BadgeDef[] = [
  { id: 'b1',  icona: '🛂', titolo: 'Primo timbro',            descrizione: 'Visita il tuo primo paese',        progresso: s => [s.paesi.length, 1] },
  { id: 'b2',  icona: '🧳', titolo: 'Giramondo',               descrizione: 'Tocca 5 paesi',                    progresso: s => [s.paesi.length, 5] },
  { id: 'b3',  icona: '🗺️', titolo: 'Collezionista di timbri', descrizione: 'Tocca 10 paesi',                   progresso: s => [s.paesi.length, 10] },
  { id: 'b4',  icona: '🚆', titolo: 'Prime mille',             descrizione: 'Percorri 1.000 km',                progresso: s => [s.km, 1000] },
  { id: 'b5',  icona: '✈️', titolo: 'Lunga tratta',            descrizione: 'Percorri 5.000 km',                progresso: s => [s.km, 5000] },
  { id: 'b6',  icona: '🌐', titolo: 'Giro del mondo',          descrizione: "40.075 km, quanto l'equatore",     progresso: s => [s.km, 40075] },
  { id: 'b7',  icona: '🧭', titolo: 'Due continenti',          descrizione: 'Visita 2 continenti',              progresso: s => [s.continenti, 2] },
  { id: 'b8',  icona: '🏝️', titolo: 'Tre continenti',          descrizione: 'Visita 3 continenti',              progresso: s => [s.continenti, 3] },
  { id: 'b9',  icona: '🔦', titolo: 'Esploratore',             descrizione: 'Scopri il 50% di un paese',        progresso: s => [s.maxPercentuale * 100, 50] },
  { id: 'b10', icona: '🏆', titolo: 'Conoscitore',             descrizione: 'Scopri il 100% di un paese',       progresso: s => [s.paesiCompleti, 1] },
  { id: 'b11', icona: '📍', titolo: 'Cacciatore di regioni',   descrizione: 'Visita 25 regioni',                progresso: s => [s.regioni, 25] },
  { id: 'b12', icona: '🌅', titolo: "Cercatore d'alba",        descrizione: "Un ricordo all'alba",              progresso: s => [s.alba ? 1 : 0, 1] },
  { id: 'b13', icona: '🌙', titolo: 'Nottambulo',              descrizione: 'Un ricordo a notte fonda',         progresso: s => [s.notte ? 1 : 0, 1] },
]

export const badgeSbloccati = (s: MondoStats) => BADGES.filter(b => { const [v, g] = b.progresso(s); return v >= g }).map(b => b.id)
export const nuoviBadge = (prima: MondoStats, dopo: MondoStats) => { const p = new Set(badgeSbloccati(prima)); return badgeSbloccati(dopo).filter(id => !p.has(id)) }
