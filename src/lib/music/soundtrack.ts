import type { PublicMusicTrack } from "./types";

/**
 * Aturan soundtrack konten: lagu yang menempel pada konten (mis. Pin)
 * menyala saat kontennya tampil dan berhenti saat ditinggal. Playlist latar
 * dilanjutkan hanya bila tadinya sedang diputar. Modul ini murni agar
 * keputusan yang sama dipakai pemutar global dan teruji tanpa peramban.
 */

/** Tampilan yang sedang memegang soundtrack. */
export type SoundtrackOwner = {
  ownerId: string;
  track: PublicMusicTrack;
  startSeconds: number;
};

/** Keadaan playlist latar tepat sebelum soundtrack pertama mengambil alih. */
export type PlaylistSnapshot = {
  /** Playlist sedang berbunyi, jadi dilanjutkan setelah soundtrack selesai. */
  resume: boolean;
  /** Posisi lagu playlist (detik). */
  time: number;
  /** Elemen audio sudah memuat lagu playlist sebelumnya. */
  hadSource: boolean;
};

export type SoundtrackState = {
  active: SoundtrackOwner | null;
  /** Disimpan sampai playlist dipulihkan, termasuk selama jeda antar-konten. */
  snapshot: PlaylistSnapshot | null;
};

export const IDLE_SOUNDTRACK: SoundtrackState = { active: null, snapshot: null };

/**
 * Jeda sebelum playlist dipulihkan. Pindah konten (Pin ke Pin) sempat
 * melepas soundtrack lama sebelum yang baru tampil; dalam jeda ini klaim
 * baru membatalkan pemulihan sehingga playlist tidak berbunyi sesaat.
 */
export const PLAYLIST_RESUME_DELAY_MS = 1200;

export function beginSoundtrack(
  state: SoundtrackState,
  owner: SoundtrackOwner,
  playlist: PlaylistSnapshot,
): SoundtrackState {
  return { active: owner, snapshot: state.snapshot ?? playlist };
}

export function endSoundtrack(state: SoundtrackState, ownerId: string): SoundtrackState {
  if (state.active?.ownerId !== ownerId) return state;
  return { active: null, snapshot: state.snapshot };
}

/** Tidak ada soundtrack aktif maupun jeda pemulihan: audio milik playlist. */
export function playlistOwnsAudio(state: SoundtrackState): boolean {
  return state.active === null && state.snapshot === null;
}

/** Setelah jeda: keadaan playlist yang perlu dipulihkan, atau null bila belum waktunya. */
export function settleSoundtrack(state: SoundtrackState): {
  state: SoundtrackState;
  restore: PlaylistSnapshot | null;
} {
  if (state.active || !state.snapshot) return { state, restore: null };
  return { state: IDLE_SOUNDTRACK, restore: state.snapshot };
}

export function shouldAutoplay(options: {
  autoplay: boolean;
  muted: boolean;
  saveData: boolean;
}): boolean {
  return options.autoplay && !options.muted && !options.saveData;
}
