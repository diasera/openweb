/** Salinan `source` yang hanya memuat `keys`, misalnya daftar kolom publik. */
export function pick<Source extends object, const Key extends keyof Source>(
  source: Source,
  keys: readonly Key[],
): Pick<Source, Key> {
  return Object.fromEntries(keys.map((key) => [key, source[key]])) as Pick<Source, Key>;
}
