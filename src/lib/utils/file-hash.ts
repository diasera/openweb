/**
 * SHA-256 isi berkas dalam heksadesimal. `null` bila peramban tidak menyediakan
 * Web Crypto (halaman non-HTTPS); pemanggil cukup melewati pencocokan berkas.
 */
export async function sha256Hex(file: Blob): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
