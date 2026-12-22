/**
 * Alamat unduh berkas asli. Penyimpanan mengirimnya sebagai lampiran bila
 * diberi parameter `download`, jadi peramban menyimpannya alih-alih membuka
 * tab baru (atribut `download` diabaikan untuk alamat beda origin).
 */
export function mediaDownloadHref(url: string, name: string): string | null {
  try {
    const target = new URL(url);
    const extension = /\.[a-z0-9]{2,5}$/i.exec(target.pathname)?.[0] ?? "";
    target.searchParams.set("download", `${name}${extension.toLowerCase()}`);
    return target.toString();
  } catch {
    return null;
  }
}
