import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/hooks/useToast'
import { queryKeys } from '@/lib/queryKeys'
import {
  createRicordo,
  updateRicordo,
  deleteRicordo,
  togglePreferito,
  reorderRicordi,
} from '@/services/ricordiService'
import { useAuth } from '@/hooks/useAuth'
import { useVerificaTraguardi } from '@/hooks/useBadges'
import { sincronizzaVisita } from '@/features/mondo/mondoService'
import type { ExtraPosizione } from '@/features/mondo/visita'
import type { NuovoRicordo, ModificaRicordo, Ricordo } from '@/types'

// Allinea la visita del Mondo al ricordo salvato. Non deve MAI far fallire il salvataggio del ricordo:
// se qualcosa va storto si registra l'errore e il ricordo resta salvato (la visita si riallinea al
// prossimo salvataggio di quel ricordo).
async function aggiornaVisita(
  queryClient: ReturnType<typeof useQueryClient>,
  userId: string,
  ricordo: Ricordo,
  extra?: ExtraPosizione,
) {
  try {
    await sincronizzaVisita(userId, ricordo, extra)
  } catch (e) {
    console.error('[Mondo] visita non aggiornata:', e)
  } finally {
    queryClient.invalidateQueries({ queryKey: queryKeys.mondo.visite(userId) })
  }
}

// ============================================================
// ROAMLY — useCrudRicordo
// Mutations per create, update, delete, togglePreferito.
//
// Regola invalidazioni:
//   create  → byViaggio + statistiche + recenti
//   update  → byViaggio + detail + recenti          ← 🔴 fix: aggiunto recenti
//   delete  → byViaggio + statistiche + recenti + removeDetail
//   toggle  → ottimistico su byViaggio + detail; poi statistiche
//
// Regola viaggioId opzionale:
//   useUpdateRicordo, useDeleteRicordo, useTogglePreferito
//   accettano viaggioId?: string.
//   Le invalidazioni che dipendono da viaggioId vengono eseguite
//   solo se viaggioId è una stringa non vuota — mai queryKey orfane.
// ============================================================

// ------------------------------------------------------------
// useCreateRicordo
// ------------------------------------------------------------

export function useCreateRicordo(
  opzioni?: {
    /** Callback chiamata dopo la creazione riuscita — riceve il ricordo creato.
     *  Usata da NuovoRicordoPage per caricare le foto pre-selezionate. */
    onCreato?: (ricordoId: string, viaggioId: string) => void
    /** Se true, non naviga automaticamente dopo la creazione. */
    skipNavigate?: boolean
  }
) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  const { showSuccess } = useToast()
  const { verifica: verificaTraguardi } = useVerificaTraguardi()

  const mutation = useMutation({
    mutationFn: ({ payload }: { payload: NuovoRicordo; mondo?: ExtraPosizione }) => {
      if (!user) throw new Error('Utente non autenticato')
      return createRicordo(user.id, payload)
    },
    onSuccess: (result, { payload, mondo }) => {
      if (result.error) {
        setError('Impossibile salvare il ricordo. Riprova.')
        return
      }

      setError(null)
      showSuccess('Ricordo salvato')
      verificaTraguardi()

      queryClient.invalidateQueries({ queryKey: queryKeys.ricordi.byViaggio(payload.viaggio_id) })
      queryClient.invalidateQueries({ queryKey: queryKeys.viaggi.statistiche(payload.viaggio_id) })
      queryClient.invalidateQueries({ queryKey: queryKeys.ricordi.recenti(user!.id) })
      // Invalida statistiche utente globali (Sprint 5 — Quick Stats Home)
      queryClient.invalidateQueries({ queryKey: queryKeys.statistiche.utente(user!.id) })

      // Visita del Mondo (solo se il ricordo ha una posizione) — in background, non blocca nulla
      if (result.data && result.data.lat != null && result.data.lng != null) {
        void aggiornaVisita(queryClient, user!.id, result.data, mondo)
      }

      // Callback post-creazione (es. NuovoRicordoPage → upload foto pre-selezionate)
      if (opzioni?.onCreato && result.data) {
        opzioni.onCreato(result.data.id, payload.viaggio_id)
      }

      if (!opzioni?.skipNavigate) {
        navigate(`/viaggi/${payload.viaggio_id}`)
      }
    },
    onError: () => {
      setError('Impossibile salvare il ricordo. Riprova.')
    },
  })

  return {
    createRicordo: (payload: NuovoRicordo, mondo?: ExtraPosizione) => mutation.mutate({ payload, mondo }),
    isLoading:     mutation.isPending,
    error,
    clearError:    () => setError(null),
  }
}

// ------------------------------------------------------------
// useUpdateRicordo
// viaggioId è opzionale: le invalidazioni dipendenti vengono
// eseguite solo se valorizzato.
// ------------------------------------------------------------

export function useUpdateRicordo(ricordoId: string, viaggioId?: string) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const { showSuccess } = useToast()

  const mutation = useMutation({
    mutationFn: ({ payload }: { payload: ModificaRicordo; mondo?: ExtraPosizione }) =>
      updateRicordo(ricordoId, payload),
    onSuccess: (result, { mondo }) => {
      if (result.error) {
        setError('Impossibile salvare le modifiche. Riprova.')
        return
      }

      setError(null)
      showSuccess('Modifiche salvate')

      // Invalida sempre il detail del ricordo modificato
      queryClient.invalidateQueries({ queryKey: queryKeys.ricordi.detail(ricordoId) })

      // Invalida la lista del viaggio solo se viaggioId è noto
      if (viaggioId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.ricordi.byViaggio(viaggioId) })
      }

      // Invalida ricordi recenti: Sprint 5 (Home + B45) non deve vedere dati obsoleti
      if (user) {
        queryClient.invalidateQueries({ queryKey: queryKeys.ricordi.recenti(user.id) })
        // Visita del Mondo: segue la posizione del ricordo (la toglie se la posizione è stata rimossa)
        if (result.data) void aggiornaVisita(queryClient, user.id, result.data, mondo)
      }
    },
    onError: () => {
      setError('Impossibile salvare le modifiche. Riprova.')
    },
  })

  return {
    updateRicordo: (payload: ModificaRicordo, mondo?: ExtraPosizione) => mutation.mutate({ payload, mondo }),
    isLoading:     mutation.isPending,
    isSuccess:     mutation.isSuccess && !error,
    error,
    clearError:    () => setError(null),
  }
}

// ------------------------------------------------------------
// useDeleteRicordo
// viaggioId è opzionale: le invalidazioni e la navigazione
// dipendenti vengono eseguite solo se valorizzato.
// ------------------------------------------------------------

export function useDeleteRicordo(viaggioId?: string) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  const { showSuccess } = useToast()

  const mutation = useMutation({
    mutationFn: (ricordoId: string) => deleteRicordo(ricordoId),
    onSuccess: (result, ricordoId) => {
      if (result.error) {
        setError('Impossibile eliminare il ricordo. Riprova.')
        return
      }

      // Rimuove il detail dalla cache prima del navigate
      queryClient.removeQueries({ queryKey: queryKeys.ricordi.detail(ricordoId) })

      // Invalida dipendenti da viaggioId solo se noto
      if (viaggioId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.ricordi.byViaggio(viaggioId) })
        queryClient.invalidateQueries({ queryKey: queryKeys.viaggi.statistiche(viaggioId) })
      }

      // Invalida recenti e statistiche utente globali (Sprint 5 — Home)
      if (user) {
        queryClient.invalidateQueries({ queryKey: queryKeys.ricordi.recenti(user.id) })
        queryClient.invalidateQueries({ queryKey: queryKeys.statistiche.utente(user.id) })
        // Le visite del ricordo sono già sparite nel DB (ON DELETE CASCADE): basta rileggere
        queryClient.invalidateQueries({ queryKey: queryKeys.mondo.visite(user.id) })
      }

      setError(null)
      showSuccess('Ricordo eliminato')

      // Naviga al viaggio se noto, altrimenti alla home
      navigate(viaggioId ? `/viaggi/${viaggioId}` : '/', { replace: true })
    },
    onError: () => {
      setError('Impossibile eliminare il ricordo. Riprova.')
    },
  })

  return {
    deleteRicordo: mutation.mutate,
    isLoading:     mutation.isPending,
    error,
    clearError:    () => setError(null),
  }
}

// ------------------------------------------------------------
// useTogglePreferito — aggiornamento ottimistico
// viaggioId è opzionale: le operazioni sulla lista byViaggio
// vengono eseguite solo se valorizzato, mai con stringa vuota.
// ------------------------------------------------------------

export function useTogglePreferito(viaggioId?: string) {
  const queryClient = useQueryClient()

  const mutation = useMutation({
    mutationFn: ({ ricordoId, valore }: { ricordoId: string; valore: boolean }) =>
      togglePreferito(ricordoId, valore),

    onMutate: async ({ ricordoId, valore }) => {
      // Cancella refetch in volo per byViaggio (se noto) e detail
      if (viaggioId) {
        await queryClient.cancelQueries({ queryKey: queryKeys.ricordi.byViaggio(viaggioId) })
      }
      await queryClient.cancelQueries({ queryKey: queryKeys.ricordi.detail(ricordoId) })

      // Snapshot della lista per rollback
      const snapshotLista = viaggioId
        ? queryClient.getQueryData<Ricordo[]>(queryKeys.ricordi.byViaggio(viaggioId))
        : undefined

      // Snapshot del detail per rollback
      const snapshotDetail = queryClient.getQueryData<Ricordo>(
        queryKeys.ricordi.detail(ricordoId)
      )

      // Aggiornamento ottimistico lista
      if (viaggioId) {
        queryClient.setQueryData<Ricordo[]>(
          queryKeys.ricordi.byViaggio(viaggioId),
          (old) => old?.map((r) => r.id === ricordoId ? { ...r, preferito: valore } : r)
        )
      }

      // Aggiornamento ottimistico detail
      queryClient.setQueryData<Ricordo>(
        queryKeys.ricordi.detail(ricordoId),
        (old) => old ? { ...old, preferito: valore } : old
      )

      return { snapshotLista, snapshotDetail }
    },

    onError: (_err, { ricordoId }, context) => {
      // Rollback lista
      if (viaggioId && context?.snapshotLista) {
        queryClient.setQueryData(queryKeys.ricordi.byViaggio(viaggioId), context.snapshotLista)
      }
      // Rollback detail
      if (context?.snapshotDetail) {
        queryClient.setQueryData(queryKeys.ricordi.detail(ricordoId), context.snapshotDetail)
      }

      // Forza refetch per allineare con il DB
      if (viaggioId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.ricordi.byViaggio(viaggioId) })
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.ricordi.detail(ricordoId) })
    },

    onSuccess: (_result, { ricordoId }) => {
      // Invalida statistiche (contatore preferiti) e detail per sicurezza
      if (viaggioId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.viaggi.statistiche(viaggioId) })
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.ricordi.detail(ricordoId) })
    },
  })

  return {
    toggle: (ricordoId: string, valoreCorrente: boolean) =>
      mutation.mutate({ ricordoId, valore: !valoreCorrente }),
    isLoading: mutation.isPending,
  }
}

// ------------------------------------------------------------
// useReorderRicordi — riordino manuale, scoped a ViaggioDetailPage.
//
// IMPORTANTE: la cache `byViaggio` è condivisa anche con
// RecapViaggioPage e RaccontoPage, che si aspettano l'ordinamento
// canonico (data DESC, created_at DESC) restituito dalla query.
// L'update ottimistico qui sotto aggiorna SOLO il campo `ordine`
// sui singoli item della cache, senza riordinare l'array: chi
// legge la cache per data continua a vederla nell'ordine giusto,
// mentre ViaggioDetailPage applica il proprio sort per `ordine`
// in fase di render.
// ------------------------------------------------------------

export function useReorderRicordi(viaggioId: string) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (items: { id: string; ordine: number }[]) => reorderRicordi(items),

    onMutate: async (items) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.ricordi.byViaggio(viaggioId) })
      const snapshot = queryClient.getQueryData<Ricordo[]>(queryKeys.ricordi.byViaggio(viaggioId))
      const nuovoOrdine = new Map(items.map((i) => [i.id, i.ordine]))
      queryClient.setQueryData<Ricordo[]>(
        queryKeys.ricordi.byViaggio(viaggioId),
        (old) => old?.map((r) => ({ ...r, ordine: nuovoOrdine.get(r.id) ?? r.ordine }))
      )
      return { snapshot }
    },

    onSuccess: (result) => {
      if (result.error) setError('Impossibile salvare il nuovo ordine.')
      else setError(null)
    },

    onError: (_err, _vars, context) => {
      if (context?.snapshot) {
        queryClient.setQueryData(queryKeys.ricordi.byViaggio(viaggioId), context.snapshot)
      }
      setError('Impossibile salvare il nuovo ordine.')
    },

    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ricordi.byViaggio(viaggioId) })
    },
  })

  return {
    reorder: (items: { id: string; ordine: number }[]) => mutation.mutate(items),
    error,
  }
}
