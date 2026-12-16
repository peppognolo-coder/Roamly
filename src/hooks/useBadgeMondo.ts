import { useEffect, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { queryKeys } from '@/lib/queryKeys'
import { badgeSbloccati } from '@/features/mondo/badges'
import { badgeDaRegistrare, messaggiSblocco, novitaVisite } from '@/features/mondo/novita'
import { getBadgeSbloccati, registraBadge } from '@/features/mondo/mondoService'
import type { MondoStats } from '@/features/mondo/types'

/** Badge del Mondo già sbloccati, con la data della prima volta. */
export function useBadgeMondo() {
  const { user } = useAuth()
  return useQuery({
    queryKey: queryKeys.mondo.badge(user?.id ?? ''),
    queryFn: getBadgeSbloccati,
    enabled: !!user,
    staleTime: 1000 * 60 * 5,
  })
}

/**
 * Rete di sicurezza all'apertura del Mondo: se ci sono badge meritati ma non ancora registrati
 * (es. visite create prima di questa funzione) li registra una volta e lo dice in una riga.
 */
export function useRegistraBadgeMancanti(stats: MondoStats | null, regioniPerPaese: Record<string, number> | undefined) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const { showSuccess } = useToast()
  const { data: salvati } = useBadgeMondo()
  const fatto = useRef(false)

  useEffect(() => {
    if (!user || !stats || !salvati || fatto.current) return
    const nuovi = badgeDaRegistrare(badgeSbloccati(stats), salvati.map(b => b.badge_id))
    fatto.current = true
    if (nuovi.length === 0) return
    registraBadge(user.id, nuovi)
      .then(() => {
        messaggiSblocco(novitaVisite(null, stats), nuovi, stats, regioniPerPaese ?? {}).forEach(showSuccess)
        qc.invalidateQueries({ queryKey: queryKeys.mondo.badge(user.id) })
      })
      .catch(e => console.error('[Mondo] badge non registrati:', e))
  }, [user, stats, salvati, regioniPerPaese, qc, showSuccess])
}
