// Posizione e ora di scatto dall'EXIF di una foto. Tutto avviene sul dispositivo:
// il file non viene inviato a nessuno e le coordinate non escono dal telefono.
// IMPORTANTE: va letto dal File ORIGINALE, prima della compressione (che toglie l'EXIF).

export interface PosizioneFoto {
  lat: number
  lng: number
  /** Data di scatto locale YYYY-MM-DD, se presente nell'EXIF */
  data: string | null
  /** Ora di scatto locale in decimale (7.5 = 07:30), se presente */
  ora: number | null
}

interface ExifGrezzo {
  latitude?: unknown
  longitude?: unknown
  DateTimeOriginal?: unknown
}

const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

/** Normalizza il risultato grezzo di exifr. Funzione pura (testata): null se manca un GPS valido. */
export function normalizzaExif(raw: ExifGrezzo | null | undefined): PosizioneFoto | null {
  if (!raw || !ok(raw.latitude) || !ok(raw.longitude)) return null
  const { latitude: lat, longitude: lng } = raw
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  // (0,0) è il valore che molte fotocamere scrivono quando il GPS non ha un segnale: non è una posizione vera
  if (lat === 0 && lng === 0) return null

  let data: string | null = null
  let ora: number | null = null
  const d = raw.DateTimeOriginal
  if (d instanceof Date && !Number.isNaN(d.getTime())) {
    // exifr restituisce l'ora scritta nella foto come ora locale del dispositivo: si leggono i campi locali
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const gg = String(d.getDate()).padStart(2, '0')
    data = `${d.getFullYear()}-${mm}-${gg}`
    ora = Math.round((d.getHours() + d.getMinutes() / 60) * 100) / 100
  }
  return { lat, lng, data, ora }
}

/** Legge la posizione dalla foto. Non lancia mai: se il file non ha EXIF/GPS (o non è leggibile) torna null. */
export async function leggiPosizioneFoto(file: File): Promise<PosizioneFoto | null> {
  try {
    // import dinamico: la libreria (~10 KB) si carica solo quando serve
    const exifr = await import('exifr')
    const raw = await exifr.parse(file, { gps: true, pick: ['DateTimeOriginal'] })
    return normalizzaExif(raw)
  } catch {
    return null
  }
}
