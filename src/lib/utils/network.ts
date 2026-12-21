type NetworkInformationLike = EventTarget & { saveData?: boolean };

/** Info jaringan peramban (belum ada di semua peramban, jadi opsional). */
export function networkConnection(): NetworkInformationLike | undefined {
  if (typeof navigator === "undefined") return undefined;
  return (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
}

/** Pengunjung menyalakan mode hemat data. */
export function prefersSaveData(): boolean {
  return networkConnection()?.saveData === true;
}
