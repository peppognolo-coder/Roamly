import { describe, expect, it } from 'vitest'
import { normalizzaExif } from '../exif'
import { costruisciVisita, NOME_PUNTO_SENZA_NOME, stessePosizioni } from '../visita'
import { nuovaVisitaSchema } from '../schemas'

describe('normalizzaExif', () => {
  it('estrae posizione, data e ora locali', () => {
    const r = normalizzaExif({ latitude: 48.8584, longitude: 2.2945, DateTimeOriginal: new Date(2026, 2, 15, 7, 30) })
    expect(r).toEqual({ lat: 48.8584, lng: 2.2945, data: '2026-03-15', ora: 7.5 })
  })
  it('senza data di scatto: posizione sì, ora no (mai inventata)', () => {
    expect(normalizzaExif({ latitude: 35.69, longitude: 139.69 })).toEqual({ lat: 35.69, lng: 139.69, data: null, ora: null })
  })
  it.each([
    ['assente', undefined], ['vuoto', {}], ['solo lat', { latitude: 10 }],
    ['fuori range', { latitude: 95, longitude: 10 }], ['NaN', { latitude: NaN, longitude: 1 }],
    ['0,0 = GPS senza segnale', { latitude: 0, longitude: 0 }], ['stringhe', { latitude: '48', longitude: '2' }],
  ])('nessuna posizione se %s', (_n, raw) => {
    expect(normalizzaExif(raw as never)).toBeNull()
  })
})

describe('costruisciVisita', () => {
  const ricordo = { id: '11111111-1111-4111-8111-111111111111', viaggio_id: '22222222-2222-4222-8222-222222222222',
    luogo: 'Torre Eiffel, Parigi, Francia', lat: '48.8584', lng: 2.2945, data: '2026-03-15' }
  const pos = { paese: 'France', regione: 'Île-de-France' }

  it('payload valido per lo schema, con coordinate numeriche anche se arrivano come stringa', () => {
    const v = costruisciVisita(ricordo, pos, { origine: 'ricerca' })
    expect(nuovaVisitaSchema.safeParse(v).success).toBe(true)
    expect(v).toMatchObject({ nome: 'Torre Eiffel', lat: 48.8584, lng: 2.2945, origine: 'ricerca', ora: null, paese: 'France' })
  })
  it('foto con ora: la porta con sé', () => {
    expect(costruisciVisita(ricordo, pos, { origine: 'foto_gps', ora: 6.25 })).toMatchObject({ origine: 'foto_gps', ora: 6.25 })
  })
  it('in modifica senza nuove info mantiene origine e ora già salvate', () => {
    expect(costruisciVisita(ricordo, pos, undefined, { origine: 'foto_gps', ora: 22 })).toMatchObject({ origine: 'foto_gps', ora: 22 })
  })
  it('se la posizione cambia a mano, l\'ora della vecchia foto non resta', () => {
    expect(costruisciVisita(ricordo, pos, { origine: 'manuale', ora: null }, { origine: 'foto_gps', ora: 22 })).toMatchObject({ origine: 'manuale', ora: null })
  })
  it('senza luogo scritto usa un nome neutro', () => {
    expect(costruisciVisita({ ...ricordo, luogo: null }, pos).nome).toBe(NOME_PUNTO_SENZA_NOME)
    expect(costruisciVisita({ ...ricordo, luogo: '   ' }, pos).nome).toBe(NOME_PUNTO_SENZA_NOME)
  })
  it('lo schema rifiuta coordinate o ora fuori range', () => {
    const v = costruisciVisita(ricordo, pos)
    expect(nuovaVisitaSchema.safeParse({ ...v, lat: 91 }).success).toBe(false)
    expect(nuovaVisitaSchema.safeParse({ ...v, ora: 24 }).success).toBe(false)
    expect(nuovaVisitaSchema.safeParse({ ...v, visitata_il: '15/03/2026' }).success).toBe(false)
  })
})

describe('stessePosizioni', () => {
  it('riconosce lo stesso punto e uno spostato', () => {
    expect(stessePosizioni([2.3, 48.8], [2.3, 48.8])).toBe(true)
    expect(stessePosizioni([2.3, 48.8], [2.31, 48.8])).toBe(false)
  })
})
