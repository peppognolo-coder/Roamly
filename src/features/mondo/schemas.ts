import { z } from 'zod'

export const ORIGINI = ['manuale', 'foto_gps', 'ricerca'] as const
export type OrigineVisita = (typeof ORIGINI)[number]
/** 'prima' = luogo segnato a mano come già visitato prima di Roamly (nessun ricordo, nessun viaggio). */
export const ORIGINE_PRIMA = 'prima' as const

/** Input per creare una visita (validato ai bordi del service, prima di toccare Supabase). */
export const nuovaVisitaSchema = z.object({
  nome: z.string().trim().min(1).max(200),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  visitata_il: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ora: z.number().finite().min(0).lt(24).nullable(),
  paese: z.string().min(1),
  regione: z.string().min(1).nullable(),
  origine: z.enum([...ORIGINI, ORIGINE_PRIMA]),
  ricordo_id: z.string().uuid().nullable(),
  viaggio_id: z.string().uuid().nullable(),
})
export type NuovaVisita = z.infer<typeof nuovaVisitaSchema>

export const modalitaSchema = z.enum(['semplice', 'percentuale'])

/** Riga di `visite` come torna dal DB (ora è numeric: Supabase può restituirla come stringa). */
export const rigaVisitaSchema = z.object({
  id: z.string(),
  nome: z.string(),
  lat: z.number(),
  lng: z.number(),
  visitata_il: z.string(),
  ora: z.union([z.number(), z.string()]).nullable().transform(v => (v === null ? null : Number(v))),
  paese: z.string(),
  regione: z.string().nullable(),
  origine: z.string().optional(),
})
