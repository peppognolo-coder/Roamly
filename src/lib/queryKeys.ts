// ============================================================
// ROAMLY — Query Keys Centralizzate
// Fonte unica di verità per tutte le queryKey di React Query.
//
// Pattern: array gerarchico per permettere invalidazioni selettive.
//
// Esempio:
//   queryClient.invalidateQueries({ queryKey: queryKeys.viaggi.all })
//   → invalida TUTTE le query sui viaggi
//
//   queryClient.invalidateQueries({ queryKey: queryKeys.viaggi.detail(id) })
//   → invalida solo il dettaglio di quel viaggio
//
// Chiavi con tag versione:
//   [V1.1] — pianificate per il prossimo ciclo di sviluppo
//   [V2]   — roadmap futura, non implementate nel MVP
// ============================================================

export const queryKeys = {

  // ----------------------------------------------------------
  // PROFILO
  // ----------------------------------------------------------
  profilo: {
    /** ['profilo', userId] */
    detail: (userId: string) => ['profilo', userId] as const,
  },

  // ----------------------------------------------------------
  // CREDITI
  // ----------------------------------------------------------
  crediti: {
    /** ['crediti', 'storico', userId] */
    storico: (userId: string) => ['crediti', 'storico', userId] as const,

    /** ['crediti', 'referral', userId] */
    referral: (userId: string) => ['crediti', 'referral', userId] as const,
  },

  // ----------------------------------------------------------
  // BUDGET
  // ----------------------------------------------------------
  budget: {
    /** ['budget', viaggioId] */
    byViaggio: (viaggioId: string) => ['budget', viaggioId] as const,
    /** ['budget-pagamenti', viaggioId] — pareggi/settle-up registrati */
    pagamenti: (viaggioId: string) => ['budget-pagamenti', viaggioId] as const,
  },

  // ----------------------------------------------------------
  // RECAP
  // ----------------------------------------------------------
  recap: {
    /** ['recap', viaggioId] */
    byViaggio: (viaggioId: string) => ['recap', viaggioId] as const,
  },

  // ----------------------------------------------------------
  // VIAGGI
  // ----------------------------------------------------------
  viaggi: {
    /** ['viaggi'] — root per invalidazioni bulk */
    all: ['viaggi'] as const,

    /** ['viaggi', 'list', userId] — lista completa */
    list: (userId: string) => ['viaggi', 'list', userId] as const,

    /** ['viaggi', 'detail', viaggioId] — singolo viaggio */
    detail: (viaggioId: string) => ['viaggi', 'detail', viaggioId] as const,

    /** ['viaggi', 'attivo', userId] — viaggio attivo derivato
     *  [V2] Non usata nel MVP: useViaggioAttivo deriva dalla cache di useViaggi() */
    attivo: (userId: string) => ['viaggi', 'attivo', userId] as const,

    /** ['viaggi', 'pianificati', userId] — solo pianificati (Pianifica screen)
     *  [V2] Non usata nel MVP: usePianifica filtra dalla cache di useViaggi() */
    pianificati: (userId: string) => ['viaggi', 'pianificati', userId] as const,

    /** ['viaggi', 'statistiche', viaggioId] — conteggi ricordi/preferiti/highlight */
    statistiche: (viaggioId: string) => ['viaggi', 'statistiche', viaggioId] as const,
  },

  // ----------------------------------------------------------
  // RICORDI (MOMENTI)
  // ----------------------------------------------------------
  ricordi: {
    /** ['ricordi'] — root per invalidazioni bulk */
    all: ['ricordi'] as const,

    /** ['ricordi', 'list', viaggioId] — ricordi di un viaggio */
    byViaggio: (viaggioId: string) => ['ricordi', 'list', viaggioId] as const,

    /** ['ricordi', 'detail', ricordoId] — singolo ricordo */
    detail: (ricordoId: string) => ['ricordi', 'detail', ricordoId] as const,

    /** ['ricordi', 'recenti', userId] — ultimi N ricordi (Home + B45) */
    recenti: (userId: string) => ['ricordi', 'recenti', userId] as const,

    /** ['ricordi', 'stesso-giorno', userId, 'MM-DD'] — ricordi di anni passati nello stesso giorno (On This Day) */
    stessoGiorno: (userId: string, giornoMese: string) => ['ricordi', 'stesso-giorno', userId, giornoMese] as const,

    /** ['ricordi', 'mappa', userId] — ricordi con posizione, per la Mappa */
    mappa: (userId: string) => ['ricordi', 'mappa', userId] as const,

    /** ['ricordi', 'viaggio-ids', userId] — solo i viaggio_id, per Q2 statistiche personali */
    viaggioIds: (userId: string) => ['ricordi', 'viaggio-ids', userId] as const,

    /** ['ricordi', 'preferiti', userId] — ricordi con preferito=true
     *  [V2] Non usata nel MVP: il filtro preferiti del Diario lavora su cache locale */
    preferiti: (userId: string) => ['ricordi', 'preferiti', userId] as const,

    /** ['ricordi', 'highlight', userId] — ricordi con highlight=true
     *  [V1.1] Attivata quando highlight diventa feature utente (Sprint 8.1) */
    highlight: (userId: string) => ['ricordi', 'highlight', userId] as const,

    /** ['ricordi', 'giorno', userId] — ricordo del giorno (B45)
     *  [V2] Non usata nel MVP: getRicordoDelGiorno lavora sulla cache di recenti() */
    delGiorno: (userId: string) => ['ricordi', 'giorno', userId] as const,
  },

  // ----------------------------------------------------------
  // CHECKLIST
  // ----------------------------------------------------------
  checklist: {
    /** ['checklist'] — root */
    all: ['checklist'] as const,

    /** ['checklist', 'list', viaggioId] — items di un viaggio */
    byViaggio: (viaggioId: string) => ['checklist', 'list', viaggioId] as const,
  },

  prenotazioni: {
    /** ['prenotazioni'] — root */
    all: ['prenotazioni'] as const,

    /** ['prenotazioni', 'list', viaggioId] — prenotazioni di un viaggio */
    byViaggio: (viaggioId: string) => ['prenotazioni', 'list', viaggioId] as const,
  },

  tappe: {
    /** ['tappe'] — root */
    all: ['tappe'] as const,

    /** ['tappe', 'list', viaggioId] — tappe di un viaggio (Itinerario + Attività) */
    byViaggio: (viaggioId: string) => ['tappe', 'list', viaggioId] as const,
  },

  // ----------------------------------------------------------
  // GEOCODING — ricerca luoghi (Nominatim), non legata a Supabase
  // ----------------------------------------------------------
  geocoding: {
    /** ['geocoding', 'search', query, lat, lng, codicePaese] — il bias
     *  entra nella chiave: la stessa query testuale con priorità diversa
     *  (viaggi diversi) è una ricerca diversa, non va condivisa in cache */
    search: (query: string, lat?: number | null, lng?: number | null, codicePaese?: string | null) =>
      ['geocoding', 'search', query, lat ?? null, lng ?? null, codicePaese ?? null] as const,
  },

  // ----------------------------------------------------------
  // SPOTIFY — ricerca brani per "colonna sonora" del ricordo
  // ----------------------------------------------------------
  spotify: {
    /** ['spotify', 'search', query] */
    search: (query: string) => ['spotify', 'search', query] as const,
  },

  reazioni: {
    /** ['reazioni', 'list', ricordoId] */
    byRicordo: (ricordoId: string) => ['reazioni', 'list', ricordoId] as const,
  },

  tappeNascoste: {
    /** ['tappe-nascoste', userId] — tappe nascoste dall'utente corrente (tutte, ogni viaggio) */
    mie: ['tappe-nascoste'] as const,
  },

  luoghiSalvati: {
    /** ['luoghi-salvati'] — tutti i luoghi salvati dall'utente corrente, ogni viaggio */
    mie: ['luoghi-salvati'] as const,
    /** ['luoghi-salvati', viaggioId] — solo quelli legati a un viaggio specifico */
    byViaggio: (viaggioId: string) => ['luoghi-salvati', viaggioId] as const,
  },

  noteViaggio: {
    /** ['note-viaggio'] — root */
    all: ['note-viaggio'] as const,

    /** ['note-viaggio', 'list', viaggioId] — note di un viaggio */
    byViaggio: (viaggioId: string) => ['note-viaggio', 'list', viaggioId] as const,
  },

  inviti: {
    /** ['inviti', viaggioId] — invito attivo di un viaggio */
    attivo: (viaggioId: string) => ['inviti', 'attivo', viaggioId] as const,

    /** ['inviti', 'anteprima', token] — anteprima pubblica per /invito/:token */
    anteprima: (token: string) => ['inviti', 'anteprima', token] as const,
  },

  condivisione: {
    /** ['condivisione', viaggioId] — link pubblico del viaggio (lato proprietario) */
    byViaggio: (viaggioId: string) => ['condivisione', viaggioId] as const,

    /** ['condivisione', 'pubblico', token] — contenuto della pagina pubblica */
    pubblico: (token: string) => ['condivisione', 'pubblico', token] as const,
  },

  membri: {
    /** ['membri', 'list', viaggioId] — membri di un viaggio */
    byViaggio: (viaggioId: string) => ['membri', 'list', viaggioId] as const,

    /** ['membri', 'ruolo', viaggioId, userId] — ruolo dell'utente corrente */
    mioRuolo: (viaggioId: string, userId: string) => ['membri', 'ruolo', viaggioId, userId] as const,
  },

  // ----------------------------------------------------------
  // STATISTICHE HOME
  // ----------------------------------------------------------
  statistiche: {
    /** ['statistiche', userId] */
    utente: (userId: string) => ['statistiche', userId] as const,
  },

  // ----------------------------------------------------------
  // FOTO
  // ----------------------------------------------------------
  foto: {
    /** ['foto', 'ricordo', ricordoId] — foto con signed URL di un singolo ricordo */
    byRicordo: (ricordoId: string) => ['foto', 'ricordo', ricordoId] as const,

    /** ['foto', 'cover', ricordoId] — signed URL thumbnail per la cover di un ricordo */
    cover: (ricordoId: string) => ['foto', 'cover', ricordoId] as const,

    /** ['foto', 'coverViaggio', viaggioId] — cover visuale del viaggio (prima foto cover dei ricordi) */
    coverViaggio: (viaggioId: string) => ['foto', 'coverViaggio', viaggioId] as const,

    /** ['foto', 'countByViaggio', viaggioId] — mappa ricordoId→count per statistiche giorno */
    countByViaggio: (viaggioId: string) => ['foto', 'countByViaggio', viaggioId] as const,

    /** ['foto', 'covers', viaggioId] — mappa ricordoId→thumbnailUrl per un viaggio intero
     *  Usata da ViaggioDetailPage per evitare query N+1 nelle RicordoCard */
    coversByViaggio: (viaggioId: string) => ['foto', 'covers', viaggioId] as const,

    /** ['foto', 'covers', viaggioId, 'card'] — stesse cover in formato grande (Diario).
     *  Condivide il prefisso di coversByViaggio: ogni invalidazione di quella la rinfresca. */
    coversCardByViaggio: (viaggioId: string) => ['foto', 'covers', viaggioId, 'card'] as const,
  },

  // ----------------------------------------------------------
  // NOTIFICHE (feed)
  // ----------------------------------------------------------
  notifiche: {
    /** ['notifiche', userId] — feed dell'utente corrente */
    mie: (userId: string) => ['notifiche', userId] as const,
  },

  // ----------------------------------------------------------
  // WALLET — documenti personali
  // ----------------------------------------------------------
  wallet: {
    /** ['documenti-wallet'] — tutti i documenti dell'utente corrente, ogni viaggio */
    mie: ['documenti-wallet'] as const,
    /** ['documenti-wallet', viaggioId] — solo quelli legati a un viaggio specifico */
    byViaggio: (viaggioId: string) => ['documenti-wallet', viaggioId] as const,
    /** ['documenti-wallet', 'detail', documentoId] — singolo documento (schermata dettaglio) */
    detail: (documentoId: string) => ['documenti-wallet', 'detail', documentoId] as const,
  },

  // ----------------------------------------------------------
  // BADGES / TRAGUARDI
  // ----------------------------------------------------------
  badges: {
    /** ['badges'] — catalogo completo dei traguardi */
    all: ['badges'] as const,

    /** ['badges', 'utente', userId] — traguardi conquistati */
    byUtente: (userId: string) => ['badges', 'utente', userId] as const,
  },

  // ----------------------------------------------------------
  // MONDO — visite (luoghi visitati) e preferenze
  // ----------------------------------------------------------
  mondo: {
    /** ['mondo'] — root per invalidazioni bulk */
    all: ['mondo'] as const,
    /** ['mondo', 'visite', userId] — tutte le visite dell'utente */
    visite: (userId: string) => ['mondo', 'visite', userId] as const,
    /** ['mondo', 'profilo', userId] — preferenze (modalità, privacy) */
    profilo: (userId: string) => ['mondo', 'profilo', userId] as const,
    /** ['mondo', 'badge', userId] — badge del Mondo già sbloccati (con data) */
    badge: (userId: string) => ['mondo', 'badge', userId] as const,
  },

} as const
