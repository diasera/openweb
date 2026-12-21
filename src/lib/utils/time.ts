/**
 * Waktu relatif Bahasa Indonesia, mis. "2 jam lalu". Bergantung pada jam saat
 * ini, jadi halaman publik (ISR/klien) memakai <RelativeTime> agar label tidak
 * beku di cache maupun berbeda saat hidrasi; render admin dinamis boleh langsung.
 */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 60) return "baru saja";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} menit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} hari lalu`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo} bulan lalu`;
  return `${Math.floor(mo / 12)} tahun lalu`;
}

const DEFAULT_TIME_ZONE = "Asia/Jakarta";

function resolveTimeZone(value: string | undefined): string {
  const candidate = value?.trim();
  if (!candidate) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

/**
 * Zona waktu tampilan situs (agenda, "kenangan hari ini"). Render server dan
 * browser memakai zona yang sama agar teks waktu identik (tanpa hydration mismatch).
 */
export const SITE_TIME_ZONE = resolveTimeZone(process.env.NEXT_PUBLIC_SITE_TIME_ZONE);

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const partFormatters = new Map<string, Intl.DateTimeFormat>();

export function zonedParts(date: Date, timeZone = SITE_TIME_ZONE): ZonedParts {
  let formatter = partFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partFormatters.set(timeZone, formatter);
  }
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

function offsetMs(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  return (
    Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) -
    Math.floor(date.getTime() / 1000) * 1000
  );
}

/** Nilai `datetime-local` ("2026-10-12T19:00") di zona situs → instan UTC. */
export function zonedInputToDate(
  value: string,
  timeZone = SITE_TIME_ZONE,
): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number) as number[];
  const guess = Date.UTC(y!, mo! - 1, d!, h!, mi!);
  const first = guess - offsetMs(new Date(guess), timeZone);
  const firstOffset = offsetMs(new Date(first), timeZone);
  let result = first;
  if (guess - firstOffset !== first) {
    // Offset berganti di sekitar jam ini (DST). Jam dinding yang tidak ada
    // (celah) digeser maju, sama seperti kalender umum dan Temporal "compatible".
    const second = guess - firstOffset;
    result =
      offsetMs(new Date(second), timeZone) === firstOffset
        ? second
        : Math.max(first, second);
  }
  const date = new Date(result);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Instan ISO → nilai `datetime-local` di zona situs. */
export function toZonedInputValue(iso: string, timeZone = SITE_TIME_ZONE): string {
  const p = zonedParts(new Date(iso), timeZone);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** Selisih hari kalender di zona situs (H-n): 0 = hari ini, 1 = besok. */
export function calendarDaysBetween(
  from: Date,
  to: Date,
  timeZone = SITE_TIME_ZONE,
): number {
  const a = zonedParts(from, timeZone);
  const b = zonedParts(to, timeZone);
  return Math.round(
    (Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) /
      86_400_000,
  );
}

const MONTHS_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const MONTHS_LONG_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

const WEEKDAYS_SHORT_ID = [
  "Min",
  "Sen",
  "Sel",
  "Rab",
  "Kam",
  "Jum",
  "Sab",
] as const;

const KNOWN_TIMEZONE_LABELS: Record<string, string> = {
  "Asia/Jakarta": "WIB",
  "Asia/Pontianak": "WIB",
  "Asia/Makassar": "WITA",
  "Asia/Ujung_Pandang": "WITA",
  "Asia/Jayapura": "WIT",
  UTC: "UTC",
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function formatZonedPartsDate(p: ZonedParts, style: SiteDateStyle): string {
  const monthIdx = Math.max(0, Math.min(11, p.month - 1));
  if (style === "monthYear") return `${MONTHS_LONG_ID[monthIdx]} ${p.year}`;
  if (style === "dayMonth") return `${p.day} ${MONTHS_SHORT_ID[monthIdx]}`;
  return `${p.day} ${MONTHS_SHORT_ID[monthIdx]} ${p.year}`;
}

function formatZonedWeekdayDate(p: ZonedParts): string {
  const weekday = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  const monthIdx = Math.max(0, Math.min(11, p.month - 1));
  return `${WEEKDAYS_SHORT_ID[weekday]}, ${p.day} ${MONTHS_SHORT_ID[monthIdx]} ${p.year}`;
}

function formatZonedClock(p: ZonedParts): string {
  return `${pad2(p.hour)}.${pad2(p.minute)}`;
}

/**
 * Singkatan zona deterministik ("WIB", "WITA", "WIT", "UTC").
 * Menghindari perbedaan tabel ICU antara Node.js server dan browser klien
 * (mis. "GMT+7" vs "WIB") yang memicu React hydration mismatch #418.
 */
export function timeZoneLabel(timeZone = SITE_TIME_ZONE): string {
  const known = KNOWN_TIMEZONE_LABELS[timeZone];
  if (known) return known;
  return (
    new Intl.DateTimeFormat("id-ID", { timeZone, timeZoneName: "short" })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value ?? timeZone
  );
}

/** Label jadwal deterministik, mis. "Sab, 12 Okt 2026 · 19.00–21.00 WIB". */
export function formatEventSchedule(startsAt: string, endsAt?: string | null): string {
  const start = new Date(startsAt);
  const sp = zonedParts(start);
  const zone = timeZoneLabel();
  if (!endsAt) return `${formatZonedWeekdayDate(sp)} · ${formatZonedClock(sp)} ${zone}`;
  const end = new Date(endsAt);
  const ep = zonedParts(end);
  return calendarDaysBetween(start, end) === 0
    ? `${formatZonedWeekdayDate(sp)} · ${formatZonedClock(sp)}–${formatZonedClock(ep)} ${zone}`
    : `${formatZonedWeekdayDate(sp)} ${formatZonedClock(sp)} – ${formatZonedWeekdayDate(ep)} ${formatZonedClock(ep)} ${zone}`;
}

export type SiteDateStyle = "medium" | "monthYear" | "dayMonth";

/**
 * Tanggal sebuah instan di zona situs dengan format deterministik lintas ICU
 * (Node.js server maupun browser klien menghasilkan teks identik byte-per-byte).
 */
export function formatSiteDate(
  iso: string,
  style: SiteDateStyle = "medium",
): string {
  return formatZonedPartsDate(zonedParts(new Date(iso)), style);
}

/** Tanggal dan jam di zona situs, mis. "16 Des 2026, 14.05". */
export function formatSiteDateTime(iso: string): string {
  const parts = zonedParts(new Date(iso));
  return `${formatZonedPartsDate(parts, "medium")}, ${formatZonedClock(parts)}`;
}

/** Kunci tanggal kalender "YYYY-MM-DD" dari komponen tahun/bulan/hari. */
export function calendarKey(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** Kunci hari kalender "YYYY-MM-DD" di zona situs (grafik aktivitas, dsb). */
export function siteDateKey(date: Date): string {
  const { year, month, day } = zonedParts(date);
  return calendarKey(year, month, day);
}

/** Format kunci "YYYY-MM-DD" apa adanya, tanpa digeser zona waktu mana pun. */
export function formatCalendarDate(
  key: string,
  style: SiteDateStyle = "medium",
): string {
  const [year = 1970, month = 1, day = 1] = key.split("-").map(Number);
  return formatZonedPartsDate(
    { year, month, day, hour: 0, minute: 0, second: 0 },
    style,
  );
}

/** Durasi pemutar "m:ss"; nilai tidak valid menjadi "0:00". */
export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Isi ubin tanggal kalender (hari + bulan singkat) di zona situs. */
export function eventDateTile(iso: string): { day: string; month: string } {
  const p = zonedParts(new Date(iso));
  const monthIdx = Math.max(0, Math.min(11, p.month - 1));
  return {
    day: String(p.day),
    month: MONTHS_SHORT_ID[monthIdx]!,
  };
}

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function countdownParts(ms: number): CountdownParts {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3_600),
    minutes: Math.floor((total % 3_600) / 60),
    seconds: total % 60,
  };
}
