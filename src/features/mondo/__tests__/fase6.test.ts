import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { creaGeoData, localizza, puntoInterno } from '../geo'
import { calcolaStats } from '../stats'
import { badgeSbloccati } from '../badges'
import { messaggioPassato, novitaVisite } from '../novita'
import { nuovaVisitaSchema } from '../schemas'
import type { Visita } from '../types'

const leggi = (n: string) => JSON.parse(readFileSync(join(process.cwd(), 'public/data', `${n}.geojson`), 'utf8'))
const geo = creaGeoData(leggi('mondo'), leggi('europa'), leggi('regioni'))
const st = (vs: Visita[]) => calcolaStats(vs, geo, 'semplice')

const passato = (paese: string, regione: string | null): Visita => {
  const p = puntoInterno(geo, paese, regione)!
  return { id: `p-${paese}-${regione}`, nome: regione ?? paese, lng: p[0], lat: p[1], visitata_il: '2026-12-17', ora: null, paese, regione, passata: true }
}
const vera = (id: string, lng: number, lat: number, d: string): Visita => ({ id, nome: id, lng, lat, visitata_il: d, ora: null, ...localizza(geo, lng, lat) })

describe('puntoInterno', () => {
  it('ogni paese cade nel proprio paese', () => {
    const nomi = [...new Set(geo.mondo.map(f => f.properties.n))]
    const sbagliati = nomi.filter(n => { const p = puntoInterno(geo, n, null); return !p || localizza(geo, p[0], p[1]).paese !== n })
    expect(sbagliati).toEqual([])
  })
  it('ogni regione cade nella propria regione', () => {
    const sbagliate = geo.regioni.map(f => f.properties).filter(({ c, r }) => {
      const p = puntoInterno(geo, c, r); if (!p) return true
      const l = localizza(geo, p[0], p[1]); return l.paese !== c || l.regione !== r
    })
    expect(sbagliate).toEqual([])
  })
  it('luogo inesistente → null', () => expect(puntoInterno(geo, 'Atlantide', null)).toBeNull())
})

describe('visite passate nelle statistiche', () => {
  it('sbloccano paesi e regioni ma non km, alba/notte né numero di ricordi', () => {
    const s = st([passato('Japan', null), passato('Brazil', null), passato('Egypt', null)])
    expect(s.paesi.length).toBe(3); expect(s.km).toBe(0); expect(s.visite).toBe(0); expect(s.passate).toBe(3)
    expect(s.continenti).toBeGreaterThanOrEqual(3)
    const b = badgeSbloccati(s)
    expect(b).toEqual(expect.arrayContaining(['b1', 'b7', 'b8']))
    expect(b).not.toEqual(expect.arrayContaining(['b4', 'b12', 'b13']))
  })
  it('i km tra visite vere non cambiano se si aggiungono luoghi passati', () => {
    const vere = [vera('roma', 12.5, 41.9, '2026-01-01'), vera('parigi', 2.35, 48.86, '2026-01-03')]
    expect(st([...vere, passato('Japan', null)]).km).toBeCloseTo(st(vere).km, 6)
  })
  it('percentuale: regioni segnate a mano contano', () => {
    const vs = ['California', 'Texas', 'Nevada'].map(r => passato('United States of America', r))
    const s = calcolaStats(vs, geo, 'percentuale')
    expect(s.regioni).toBe(3)
    expect(s.percentuale['United States of America']).toBeCloseTo(3 / geo.regioniPerPaese['United States of America'], 6)
  })
  it('zero luoghi: nessun NaN', () => {
    const s = st([]); expect(s.passate).toBe(0); expect(Number.isNaN(s.punteggioMondo)).toBe(false)
  })
})

describe('avviso unico', () => {
  it('30 paesi in un colpo → un solo messaggio', () => {
    const nomi = [...new Set(geo.mondo.map(f => f.properties.n))].slice(0, 30)
    const dopo = st(nomi.map(n => passato(n, geo.regioniPerPaese[n] ? geo.regioni.find(f => f.properties.c === n)!.properties.r : null)))
    const m = messaggioPassato(novitaVisite(st([]), dopo), ['b1', 'b2', 'b3'])
    expect(m).toHaveLength(1); expect(m[0]).toMatch(/paesi aggiunti/); expect(m[0]).toMatch(/3 badge sbloccati/)
  })
  it('niente di nuovo → nessun messaggio', () => expect(messaggioPassato({ paesi: [], regioni: [] }, [])).toEqual([]))
})

describe('payload', () => {
  it("accetta origine 'prima' senza ricordo né viaggio", () => {
    expect(nuovaVisitaSchema.safeParse({ nome: 'Japan', lat: 36, lng: 138, visitata_il: '2026-12-17', ora: null, paese: 'Japan', regione: null, origine: 'prima', ricordo_id: null, viaggio_id: null }).success).toBe(true)
  })
})
