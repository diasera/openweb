/**
 * Arti status jawaban Supabase Storage. Hampir semua penolakan dibalas dengan
 * status 400 dan status aslinya ditaruh di isi. Tanpa membacanya, layanan yang
 * sedang sibuk terlihat seperti permintaan yang salah.
 */
export function actualStatus(status: number, body: string): number {
  try {
    return Number(JSON.parse(body).statusCode) || status;
  } catch {
    return status;
  }
}

/** Reda sendiri: terkunci, terlalu ramai, atau layanannya sedang terganggu. */
export const isBusyStatus = (status: number): boolean =>
  status >= 500 || [408, 423, 429].includes(status);
