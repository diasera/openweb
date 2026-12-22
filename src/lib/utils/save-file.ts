/** Jeda sebelum blob dilepas: sebagian peramban baru membacanya setelah klik selesai. */
const RELEASE_AFTER_MS = 4000;

/** Simpan berkas buatan peramban (gambar, video) ke perangkat pengunjung. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), RELEASE_AFTER_MS);
}
