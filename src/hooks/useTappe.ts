import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/queryKeys'
import { useToast } from '@/hooks/useToast'
import {
  getTappe,
  createTappeBatch,
  createTappa,
  updateTappa,
  deleteTappa,
} from '@/services/tappeService'
import { useAuth } from '@/hooks/useAuth'
import { updateViaggio } from '@/services/viaggiService'
import type { NuovaTappaViaggio, ModificaTappaViaggio } from '@/types'

// ============================================================
// ROAMLY — useTappe
// Query + mutations per tappe_viaggio. Alimenta sia Itinerario
// (vista per giorno) sia Attività (vista mappa) — stesso dato.
// ============================================================

export function useTappe(viaggioId: string | undefined, enabled: boolean = true) {
  return useQuery({
    queryKey: queryKeys.tappe.byViaggio(viaggioId ?? ''),
    queryFn: () => getTappe(viaggioId as string),
    select: (result) => result.data,
    enabled: !!viaggioId && enabled,
  })
}

export function useCreateTappa(viaggioId: string, redirectTo: string) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { showSuccess } = useToast()
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (payload: NuovaTappaViaggio) => {
      if (!user) throw new Error('Utente non autenticato')
      return createTappa(user.id, payload)
    },
    onSuccess: (result) => {
      if (result.error) {
        // Log dell'errore reale di Supabase in console — il messaggio a
        // schermo resta generico per l'utente, ma qui in dev/debug si
        // vede subito la causa esatta (RLS, constraint, colonna mancante...).
        console.error('Errore creazione tappa:', result.error)
        setError('Impossibile salvare la tappa. Riprova.')
        return
      }
      setError(null)
      queryClient.invalidateQueries({ queryKey: queryKeys.tappe.byViaggio(viaggioId) })
      showSuccess('Tappa aggiunta')
      // replace: evita che il back-button dopo il salvataggio
      // riporti al form invece che alla lista
      navigate(redirectTo, { replace: true })
    },
    onError: (err) => {
      console.error('Errore creazione tappa:', err)
      setError('Impossibile salvare la tappa. Riprova.')
    },
  })

  return {
    createTappa: (payload: NuovaTappaViaggio) => mutation.mutate(payload),
    isLoading: mutation.isPending,
    error,
  }
}

export function useUpdateTappa(viaggioId: string, redirectTo: string) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { showSuccess } = useToast()
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ModificaTappaViaggio }) =>
      updateTappa(id, payload),
    onSuccess: (result) => {
      if (result.error) {
        setError('Impossibile aggiornare la tappa. Riprova.')
        return
      }
      setError(null)
      queryClient.invalidateQueries({ queryKey: queryKeys.tappe.byViaggio(viaggioId) })
      showSuccess('Tappa aggiornata')
      navigate(redirectTo, { replace: true })
    },
    onError: () => setError('Impossibile aggiornare la tappa. Riprova.'),
  })

  return {
    updateTappa: (id: string, payload: ModificaTappaViaggio) =>
      mutation.mutate({ id, payload }),
    isLoading: mutation.isPending,
    error,
  }
}

export function useDeleteTappa(viaggioId: string, redirectTo: string) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { showSuccess } = useToast()
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (id: string) => deleteTappa(id),
    onSuccess: (result) => {
      if (result.error) {
        setError('Impossibile eliminare la tappa. Riprova.')
        return
      }
      setError(null)
      queryClient.invalidateQueries({ queryKey: queryKeys.tappe.byViaggio(viaggioId) })
      showSuccess('Tappa eliminata')
      navigate(redirectTo, { replace: true })
    },
    onError: () => setError('Impossibile eliminare la tappa. Riprova.'),
  })

  return {
    deleteTappa: (id: string) => mutation.mutate(id),
    isLoading: mutation.isPending,
    error,
  }
}

// ------------------------------------------------------------
// useCreaProgramma — salva in un colpo solo le tappe della
// "Proposta di viaggio" (ed eventualmente le date del viaggio,
// se non c'erano). Se qualcosa fallisce lancia un errore con il
// messaggio reale: la pagina lo mostra e l'utente può riprovare.
// ------------------------------------------------------------

export function useCreaProgramma(viaggioId: string) {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      tappe,
      date,
    }: {
      tappe: NuovaTappaViaggio[]
      date?: { data_inizio: string; data_fine: string }
    }) => {
      if (!user) throw new Error('Utente non autenticato')
      if (date) {
        const r = await updateViaggio(viaggioId, date)
        if (r.error) throw new Error(r.error)
      }
      const r = await createTappeBatch(user.id, tappe)
      if (r.error) throw new Error(r.error)
      return r.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tappe.byViaggio(viaggioId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.viaggi.all })
    },
  })
}
