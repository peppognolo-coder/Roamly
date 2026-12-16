import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { creaGeoData, localizza, type GeoData } from '../geo'
import { calcolaStats, livello } from '../stats'
import { BADGES, badgeSbloccati, nuoviBadge } from '../badges'
import { nomePaese } from '../paesi-it'
import type { Visita } from '../types'

const leggi = (n: string) => JSON.parse(readFileSync(join(process.cwd(), 'public/data', `${n}.geojson`), 'utf8'))
const geo: GeoData = creaGeoData(leggi('mondo'), leggi('europa'), leggi('regioni'))

describe('localizza', () => {
  const casi: [string, number, number, string, string | null][] = [
    ['Parigi', 2.35, 48.86, 'France', 'Île-de-France'],
    ['New York', -74.0, 40.71, 'United States of America', 'New York'],
    ['Los Angeles', -118.24, 34.05, 'United States of America', 'California'],
    ['Venezia', 12.33, 45.44, 'Italy', 'Veneto'],
    ['Tokyo', 139.69, 35.69, 'Japan', null],
  ]
  it.each(casi)('%s', (_n, lng, lat, paese, regione) => {
    expect(localizza(geo, lng, lat)).toEqual({ paese, regione })
  })

  it('punto in mare vicino alla costa → regione più vicina del paese giusto', () => {
    // Golfo di Napoli, in acqua
    const r = localizza(geo, 14.2, 40.7)
    expect(r.paese).toBe('Italy')
    expect(r.regione).not.toBeNull()
  })
})

// Le 10 visite di esempio del prototipo (BASE) + le 16 DEMO: con le sole BASE il prototipo sblocca b1,b2,b4,b7,b12,b13 …
const base: [string, number, number, string, number][] = [
  ['Berlino', 13.4, 52.52, '2024-05-02', 16], ['Londra', -0.13, 51.51, '2024-11-20', 14],
  ['Barcellona', 2.17, 41.39, '2025-07-10', 18], ['Roma', 12.5, 41.9, '2025-09-05', 10],
  ['Firenze', 11.25, 43.77, '2025-09-06', 9], ['Milano', 9.19, 45.46, '2026-03-14', 7.5],
  ['Torino', 7.69, 45.07, '2026-03-14', 12], ['Lione', 4.83, 45.76, '2026-03-14', 15.5],
  ['Parigi', 2.35, 48.86, '2026-03-15', 19.3], ['Disneyland Paris', 2.78, 48.87, '2026-03-17', 22],
]
const daBase = (): Visita[] =>
  base.map(([nome, lng, lat, d, h], i) => ({ id: String(i), nome, lat, lng, visitata_il: d, ora: h, ...localizza(geo, lng, lat) }))

describe('statistiche e badge (10 visite di esempio del prototipo)', () => {
  const visite = daBase()
  const s = calcolaStats(visite, geo, 'semplice')

  it('paesi, regioni, continenti', () => {
    expect(s.paesi.sort()).toEqual(['France', 'Germany', 'Italy', 'Spain', 'United Kingdom'])
    expect(s.continenti).toBe(1)
    expect(s.visite).toBe(10)
  })
  it('km in linea d\'aria plausibili (≈ 3.700 km tra le visite in ordine di data)', () => {
    expect(s.km).toBeGreaterThan(3000)
    expect(s.km).toBeLessThan(5000)
  })
  it('badge sbloccati come nel prototipo', () => {
    // 5 paesi (b1,b2), >1000 km (b4), alba 7.5 (b12), 22.0 notte (b13). Non: b3 (10 paesi), b5 (5000 km), b7 (1 continente)
    const ids = badgeSbloccati(s)
    expect(ids).toEqual(expect.arrayContaining(['b1', 'b2', 'b4', 'b12', 'b13']))
    expect(ids).not.toEqual(expect.arrayContaining(['b3']))
    expect(ids).not.toContain('b7')
    expect(ids).not.toContain('b6')
  })
  it('cambiare modalità non cambia i dati, solo il punteggio', () => {
    const p = calcolaStats(visite, geo, 'percentuale')
    expect(p.paesi.sort()).toEqual(s.paesi.sort())
    expect(p.km).toBe(s.km)
    expect(p.punteggioMondo).toBeLessThan(s.punteggioMondo)
  })
  it('nuoviBadge segnala solo i nuovi', () => {
    const prima = calcolaStats(visite.slice(0, 1), geo, 'semplice')
    expect(nuoviBadge(prima, s)).toContain('b2')
    expect(nuoviBadge(s, s)).toEqual([])
  })
})

describe('zero visite', () => {
  const s = calcolaStats([], geo, 'percentuale')
  it('niente NaN né divisioni per zero', () => {
    for (const v of [s.km, s.regioni, s.continenti, s.maxPercentuale, s.paesiCompleti, s.punteggioMondo]) {
      expect(Number.isFinite(v)).toBe(true)
      expect(v).toBe(0)
    }
    expect(badgeSbloccati(s)).toEqual([])
    const l = livello(s, 0)
    expect(l.nome).toBe('Turista')
    expect(Number.isFinite(l.avanzamento)).toBe(true)
  })
  it('catalogo badge: id unici e stabili', () => {
    expect(new Set(BADGES.map(b => b.id)).size).toBe(BADGES.length)
  })
})

describe('paesi in italiano', () => {
  it('traduce e ripiega sul nome inglese', () => {
    expect(nomePaese('Italy')).toBe('Italia')
    expect(nomePaese('United States of America')).toBe('Stati Uniti')
    expect(nomePaese('Dem. Rep. Congo')).toBe('Repubblica Democratica del Congo')
    expect(nomePaese('Atlantide')).toBe('Atlantide')
  })
  it('ogni paese dei dati ha un nome non vuoto', () => {
    for (const f of geo.mondo) expect(nomePaese(f.properties.n).length).toBeGreaterThan(0)
  })
})
