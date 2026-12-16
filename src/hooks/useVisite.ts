import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import { queryKeys } from '@/lib/queryKeys'
import { getVisite } from '@/features/mondo/mondoService'

// ============================================================
// ROAMLY — useVisite
// Le visite dell'utente (luoghi dei ricordi, già localizzati in paese/regione).
// React Query è l'unica cache: statistiche e badge si ricalcolano da qui.
// ============================================================

export function useVisite() {
  const { user } = useAuth()
  return useQuery({
    queryKey: queryKeys.mondo.visite(user?.id ?? ''),
    queryFn: async () => {
      const { data, error } = await getVisite()
      if (error) throw new Error(error)
      return data
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 5,
  })
}
