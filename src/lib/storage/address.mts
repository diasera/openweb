import { isEnvConfigured } from "../env.mts";

/**
 * Alamat Supabase Storage. Hanya di sini bentuk URL-nya ditulis; dipakai
 * server, peramban, `next.config.ts`, dan skrip, jadi tidak pernah menyentuh
 * kunci (itu tugas `access.mts`).
 */

/** Alamat layanannya, `…/storage/v1/`; `null` = alamat proyek belum diisi atau rusak. */
function serviceUrl(): URL | null {
  const project = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!isEnvConfigured(project) || !/^https?:\/\//i.test(project) || !URL.canParse(project)) {
    return null;
  }
  return new URL("storage/v1/", project.endsWith("/") ? project : `${project}/`);
}

export function storageServiceUrl(): string {
  const service = serviceUrl();
  if (service) return service.href.slice(0, -1);
  throw new Error(
    'Environment variable "NEXT_PUBLIC_SUPABASE_URL" belum berisi alamat proyek Supabase.',
  );
}

/** Halaman dasbor Supabase tempat pemilik situs membuat kunci unggahannya. */
export function apiKeysPage(): string {
  const [, project = "_"] = /^([^.]+)\.supabase\.co$/.exec(serviceUrl()?.hostname ?? "") ?? [];
  return `https://supabase.com/dashboard/project/${project}/settings/api-keys`;
}

/**
 * Alamat publik sebuah berkas. Kolom `url` di database dicocokkan persis
 * dengan hasil fungsi ini, jadi cara penulisannya tidak boleh berubah.
 */
export const publicFileUrl = (bucket: string, path: string): string =>
  encodeURI(`${storageServiceUrl()}/object/public/${bucket}/${path}`);

/**
 * Path berkas dari alamat publiknya, hanya bila benar milik bucket situs ini.
 * Alamat luar, kredensial di dalam URL, dan path yang keluar dari foldernya
 * ditolak, karena hasilnya dipakai untuk memindahkan dan menghapus.
 */
export function publicFilePath(bucket: string, url: string): string | null {
  const service = serviceUrl();
  if (!service || !URL.canParse(url)) return null;
  const root = new URL(`object/public/${bucket}/`, service);
  const { origin, username, password, pathname } = new URL(url);
  if (origin !== root.origin || username || password || !pathname.startsWith(root.pathname)) {
    return null;
  }
  let path: string;
  try {
    path = decodeURIComponent(pathname.slice(root.pathname.length));
  } catch {
    return null;
  }
  const clean =
    !/[\\\p{Cc}]/u.test(path) &&
    path.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..");
  return clean ? path : null;
}

/** Berkas publik yang boleh lewat pengoptimal gambar; dipakai `next.config.ts`. */
export function publicFilePattern(): URL[] {
  const service = serviceUrl();
  return service ? [new URL("object/public/**", service)] : [];
}

/** Apakah alamat ini cocok dengan `publicFilePattern`: berkas publik situs ini, tanpa query. */
export function isPublicFile(url: string): boolean {
  const service = serviceUrl();
  return (
    service !== null &&
    URL.canParse(url) &&
    !url.includes("?") &&
    new URL(url).href.startsWith(new URL("object/public/", service).href)
  );
}

/** Host Storage langsung, lebih cepat untuk berkas besar. Host selain Supabase tidak berubah. */
function directUrl(address: URL): URL {
  const direct = new URL(address);
  direct.hostname = address.hostname.replace(
    /^([^.]+)\.supabase\.(co|in|red)$/i,
    "$1.storage.supabase.$2",
  );
  return direct;
}

/** Asal yang dihubungi peramban saat mengunggah dan memutar berkas; dipakai kebijakan keamanannya. */
export function storageOrigins(): string[] {
  const service = serviceUrl();
  return service ? [...new Set([service.origin, directUrl(service).origin])] : [];
}

/**
 * Titik unggah bertahap (TUS) untuk izin `signedUrl`. Akhiran `/sign` wajib:
 * tanpa itu layanannya meminta kunci, dan peramban tidak memegang kunci apa pun.
 */
export function resumableUploadUrl(signedUrl: string): string {
  const permit = directUrl(new URL(signedUrl));
  const [service] = permit.pathname.split("/object/");
  return `${permit.origin}${service}/upload/resumable/sign`;
}
