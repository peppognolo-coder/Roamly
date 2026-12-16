import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { creaGeoData, localizza } from '../geo'
import { calcolaStats } from '../stats'
import { filtriMondo } from '../filtriMondo'
import type { Visita } from '../types'

const leggi = (n: string) => JSON.parse(readFileSync(join(process.cwd(), 'public/data', `${n}.geojson`), 'utf8'))
const geo = creaGeoData(leggi('mondo'), leggi('europa'), leggi('regioni'))
const v = (id: string, lng: number, lat: number, d = '2026-01-01'): Visita =>
  ({ id, nome: id, lng, lat, visitata_il: d, ora: null, ...localizza(geo, lng, lat) })

// Roma + Firenze (2 regioni d'Italia), Tokyo (paese senza dati sulle regioni)
const visite = [v('roma', 12.5, 41.9), v('firenze', 11.25, 43.77), v('tokyo', 139.69, 35.69)]

describe('filtriMondo', () => {
  it('semplice: ogni paese toccato è acceso intero, nessuna regione', () => {
    const f = filtriMondo(calcolaStats(visite, geo, 'semplice'), geo, 'semplice')
    expect(f.accesi.sort()).toEqual(['Italy', 'Japan'])
    expect(f.velati).toEqual([])
    expect(f.regioni).toEqual([])
  })
  it('percentuale: paesi con regioni velati + regioni accese; senza regioni restano accesi (100%)', () => {
    const f = filtriMondo(calcolaStats(visite, geo, 'percentuale'), geo, 'percentuale')
    expect(f.accesi).toEqual(['Japan'])
    expect(f.velati).toEqual(['Italy'])
    expect(f.regioni.sort()).toEqual(['Italy|Lazio', 'Italy|Toscana'])
    expect(f.paesiConRegioni).toEqual(['Italy'])
  })
  it('i dati salvati non cambiano con la modalità: stesse visite → stessi paesi e km', () => {
    const a = calcolaStats(visite, geo, 'semplice'), b = calcolaStats(visite, geo, 'percentuale')
    expect(b.paesi.sort()).toEqual(a.paesi.sort())
    expect(b.km).toBe(a.km)
    expect(b.regioni).toBe(a.regioni)
  })
  it('percentuale di un paese dalle regioni toccate sul totale', () => {
    const s = calcolaStats(visite, geo, 'percentuale')
    expect(s.percentuale.Italy).toBeCloseTo(2 / 20)
    expect(s.percentuale.Japan).toBe(1)
  })
  it('zero visite: nessun filtro, nessun errore', () => {
    for (const m of ['semplice', 'percentuale'] as const) {
      expect(filtriMondo(calcolaStats([], geo, m), geo, m)).toEqual({ accesi: [], velati: [], regioni: [], paesiConRegioni: [] })
    }
  })
})
