import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { creaGeoData, localizza } from '../geo'
import { calcolaStats, livello } from '../stats'
import { badgeSbloccati } from '../badges'
import { badgeDaRegistrare, messaggiSblocco, novitaVisite } from '../novita'
import type { Visita } from '../types'

const leggi = (n: string) => JSON.parse(readFileSync(join(process.cwd(), 'public/data', `${n}.geojson`), 'utf8'))
const geo = creaGeoData(leggi('mondo'), leggi('europa'), leggi('regioni'))
const v = (id: string, lng: number, lat: number, d: string, ora: number | null = null): Visita =>
  ({ id, nome: id, lng, lat, visitata_il: d, ora, ...localizza(geo, lng, lat) })
const st = (vs: Visita[]) => calcolaStats(vs, geo, 'semplice')

const roma = v('roma', 12.5, 41.9, '2026-01-01')
const firenze = v('firenze', 11.25, 43.77, '2026-01-02')
const parigi = v('parigi', 2.35, 48.86, '2026-01-03')

describe('novità tra prima e dopo', () => {
  it('paese nuovo', () => {
    const n = novitaVisite(st([roma]), st([roma, parigi]))
    expect(n.paesi).toEqual(['France'])
    const m = messaggiSblocco(n, [], st([roma, parigi]), geo.regioniPerPaese)
    expect(m).toEqual(['Nuovo paese sbloccato: Francia'])
  })
  it('regione nuova in un paese già visitato → avviso con la percentuale', () => {
    const dopo = st([roma, firenze])
    const m = messaggiSblocco(novitaVisite(st([roma]), dopo), [], dopo, geo.regioniPerPaese)
    expect(m).toEqual(['Nuova regione: Toscana · Italia 10%'])
  })
  it('stessa regione già visitata: nessun avviso', () => {
    const roma2 = v('roma2', 12.49, 41.89, '2026-02-01')
    const dopo = st([roma, roma2])
    expect(messaggiSblocco(novitaVisite(st([roma]), dopo), [], dopo, geo.regioniPerPaese)).toEqual([])
  })
  it('prima sconosciuta: non si annuncia nulla di inventato', () => {
    expect(novitaVisite(null, st([roma]))).toEqual({ paesi: [], regioni: [] })
  })
  it('paese nuovo + regione nuova dello stesso paese: un solo messaggio per il paese', () => {
    const dopo = st([roma, parigi])
    expect(messaggiSblocco(novitaVisite(st([roma]), dopo), [], dopo, geo.regioniPerPaese)).toHaveLength(1)
  })
})

describe('badge nuovi', () => {
  it('registra solo quelli non ancora salvati (la data resta la prima)', () => {
    expect(badgeDaRegistrare(['b1', 'b2', 'b4'], ['b1'])).toEqual(['b2', 'b4'])
    expect(badgeDaRegistrare(['b1'], ['b1', 'b2'])).toEqual([])
  })
  it('avviso del badge: uno solo per nome, più badge riassunti', () => {
    const s = st([roma])
    expect(messaggiSblocco({ paesi: [], regioni: [] }, ['b1'], s, geo.regioniPerPaese)).toEqual(['Badge sbloccato: 🛂 Primo timbro'])
    expect(messaggiSblocco({ paesi: [], regioni: [] }, ['b1', 'b2', 'b12'], s, geo.regioniPerPaese)[0]).toMatch(/^3 badge sbloccati: /)
  })
  it('mai più di 4 messaggi', () => {
    const tanti = { paesi: ['France', 'Spain', 'Germany'], regioni: [] }
    expect(messaggiSblocco(tanti, ['b1', 'b2'], st([roma]), geo.regioniPerPaese).length).toBeLessThanOrEqual(4)
  })
  it('alba e notte vengono dall\'ora di scatto, non inventata', () => {
    expect(badgeSbloccati(st([v('a', 12.5, 41.9, '2026-01-01', 6.5)]))).toContain('b12')
    expect(badgeSbloccati(st([v('n', 12.5, 41.9, '2026-01-01', 23)]))).toContain('b13')
    expect(badgeSbloccati(st([roma]))).not.toContain('b12')
  })
})

describe('livello', () => {
  it('con 0 visite: Turista, avanzamento 0, nessun NaN', () => {
    const l = livello(st([]), 0)
    expect(l).toMatchObject({ nome: 'Turista', punti: 0, avanzamento: 0 })
  })
  it('sale con paesi, regioni, km e badge', () => {
    const l = livello(st([roma, firenze, parigi]), badgeSbloccati(st([roma, firenze, parigi])).length)
    expect(l.punti).toBeGreaterThan(100)
    expect(l.avanzamento).toBeGreaterThanOrEqual(0)
    expect(l.avanzamento).toBeLessThanOrEqual(1)
  })
})
