-- ============================================================
-- ROAMLY — Migrazione: sezione "Mondo" (visite, modalità, badge)
-- Da lanciare nel SQL Editor di Supabase, DOPO averla riletta.
-- Idempotente: si può rilanciare senza danni.
--
-- Adattata allo schema reale del repo:
--   · ricordi(id uuid) e viaggi(id uuid) esistono (supabase-schema-v1.sql)
--   · cancellando un ricordo si cancellano anche le sue visite
--     (scelta di Giuseppe: ON DELETE CASCADE su ricordo_id)
--   · cancellando un viaggio spariscono già i suoi ricordi (CASCADE),
--     quindi anche le visite collegate; viaggio_id resta CASCADE per coerenza.
--   · la chiave di paese/regione è il nome Natural Earth in inglese.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.visite (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  viaggio_id  uuid REFERENCES public.viaggi(id)  ON DELETE CASCADE,
  ricordo_id  uuid REFERENCES public.ricordi(id) ON DELETE CASCADE,
  nome        text NOT NULL,
  lat         double precision NOT NULL CHECK (lat BETWEEN -90  AND 90),
  lng         double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  visitata_il date NOT NULL DEFAULT current_date,
  ora         numeric(4,2) CHECK (ora >= 0 AND ora < 24),
  paese       text NOT NULL,   -- nome Natural Earth in inglese (es. 'France')
  regione     text,            -- NULL se per quel paese non ci sono regioni nei dati
  origine     text NOT NULL DEFAULT 'manuale' CHECK (origine IN ('manuale','foto_gps','ricerca')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS visite_user_data_idx ON public.visite (user_id, visitata_il);
CREATE INDEX IF NOT EXISTS visite_viaggio_idx   ON public.visite (viaggio_id);
-- una sola visita per ricordo (la posizione di un ricordo è unica)
CREATE UNIQUE INDEX IF NOT EXISTS visite_ricordo_uq ON public.visite (ricordo_id) WHERE ricordo_id IS NOT NULL;

ALTER TABLE public.visite ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "visite_select_proprie" ON public.visite;
DROP POLICY IF EXISTS "visite_insert_proprie" ON public.visite;
DROP POLICY IF EXISTS "visite_update_proprie" ON public.visite;
DROP POLICY IF EXISTS "visite_delete_proprie" ON public.visite;
CREATE POLICY "visite_select_proprie" ON public.visite FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "visite_insert_proprie" ON public.visite FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "visite_update_proprie" ON public.visite FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "visite_delete_proprie" ON public.visite FOR DELETE USING (user_id = auth.uid());

-- Preferenze Mondo: la modalità è solo una preferenza di visualizzazione,
-- le statistiche NON si salvano mai (si ricalcolano dalle visite).
CREATE TABLE IF NOT EXISTS public.profilo_mondo (
  user_id          uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  modalita         text NOT NULL DEFAULT 'semplice' CHECK (modalita IN ('semplice','percentuale')),
  profilo_pubblico boolean NOT NULL DEFAULT false,   -- privacy: privato di default
  updated_at       timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profilo_mondo ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "profilo_mondo_proprio" ON public.profilo_mondo;
CREATE POLICY "profilo_mondo_proprio" ON public.profilo_mondo
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Data di sblocco dei badge del Mondo. La regola di sblocco vive nel codice (badges.ts);
-- qui si salva solo QUANDO è scattato, la prima volta. Nome distinto da user_badges (Traguardi).
CREATE TABLE IF NOT EXISTS public.badge_sbloccati (
  user_id      uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  badge_id     text NOT NULL,
  sbloccato_il timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, badge_id)
);

ALTER TABLE public.badge_sbloccati ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "badge_sbloccati_select_propri" ON public.badge_sbloccati;
DROP POLICY IF EXISTS "badge_sbloccati_insert_propri" ON public.badge_sbloccati;
CREATE POLICY "badge_sbloccati_select_propri" ON public.badge_sbloccati FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "badge_sbloccati_insert_propri" ON public.badge_sbloccati FOR INSERT WITH CHECK (user_id = auth.uid());

-- Permessi: in questo progetto i privilegi si danno tabella per tabella
-- (come per ricordi). anon non ha accesso; l'isolamento tra utenti lo fa RLS.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.visite          TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profilo_mondo   TO authenticated;
GRANT SELECT, INSERT                 ON public.badge_sbloccati TO authenticated;
