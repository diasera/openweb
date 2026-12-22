/** Kata pertama yang hanya singkatan ("M.", "Muh.") belum menyebut siapa pun. */
function isAbbreviation(word: string): boolean {
  return word.endsWith(".") || word.length <= 2;
}

/** Panggilan ringkas dari nama lengkap: "Nadia Putri" → "Nadia", "M. Rizky A" → "M. Rizky". */
export function shortName(name: string): string {
  const [first = "", second] = name.trim().split(/\s+/);
  return second && isAbbreviation(first) ? `${first} ${second}` : first;
}

/** "Raka dan Dewi", atau "Nadia, Raka, dan 4 lainnya" bila lebih dari dua. */
export function summarizeNames(names: readonly string[]): string {
  const [first = "", second] = names.map(shortName);
  if (!second) return first;
  if (names.length === 2) return `${first} dan ${second}`;
  return `${first}, ${second}, dan ${names.length - 2} lainnya`;
}
