import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import { useVisite } from '@/hooks/useVisite'
import { queryKeys } from '@/lib/queryKeys'
import { caricaGeo } from '@/features/mondo/geo'
import { calcolaStats } from '@/features/mondo/stats'
import { getModalita, salvaModalita } from '@/features/mondo/mondoService'
import type { Modalita } from '@/features/mondo/types'

// I confini (~1,2 MB) si scaricano solo quando si apre il Mondo, una volta per sessione.
export function useGeo() {
  return useQuery({ queryKey: ['mondo', 'geo'], queryFn: caricaGeo, staleTime: Infinity, gcTime: Infinity, retry: 1 })
}

export function useModalita() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const key = queryKeys.mondo.profilo(user?.id ?? '')

  const { data } = useQuery({ queryKey: key, queryFn: getModalita, enabled: !!user, staleTime: 1000 * 60 * 10 })

  const mutation = useMutation({
    mutationFn: (m: Modalita) => salvaModalita(user!.id, m),
    onMutate: async (m) => {
      await qc.cancelQueries({ queryKey: key })
      const prima = qc.getQueryData<Modalita>(key)
      qc.setQueryData(key, m) // cambio immediato; se il salvataggio fallisce si torna indietro
      return { prima }
    },
    onError: (_e, _m, ctx) => { if (ctx?.prima) qc.setQueryData(key, ctx.prima) },
  })

  return { modalita: data ?? 'semplice', setModalita: (m: Modalita) => mutation.mutate(m), errore: mutation.isError }
}

/** Statistiche del Mondo: sempre ricalcolate dalle visite, mai lette da qualche parte. */
export function useMondoStats() {
  const visite = useVisite()
  const geo = useGeo()
  const { modalita, setModalita, errore } = useModalita()
  const stats = useMemo(
    () => (geo.data && visite.data ? calcolaStats(visite.data, geo.data, modalita) : null),
    [geo.data, visite.data, modalita],
  )
  return {
    stats, geo: geo.data ?? null, visite: visite.data ?? [], modalita, setModalita, erroreModalita: errore,
    isLoading: visite.isLoading || geo.isLoading,
    isError: visite.isError || geo.isError,
    riprova: () => { void visite.refetch(); void geo.refetch() },
  }
}
