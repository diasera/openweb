import "server-only";
import { type Attempt, attempt, gone, Rejected } from "@/lib/store/job";
import {
  addPin,
  deletePin,
  editPin,
  type NewPin,
  PIN_FILE_USED,
  PIN_GONE,
  type PinEdit,
  pinFilesInUse,
  type PinState,
  readPin,
  reviewPin,
} from "@/lib/store/pins";
import { type PinFiles, placePinFiles, removeUnusedFiles, returnUnusedFiles } from "./files";
import { revalidateMusicLibrary } from "./revalidate";

/*
 * Alur hidup sebuah Pin: baris database dan berkasnya di Storage diubah
 * bersama-sama di sini. Berkas dibuka sebelum barisnya tayang, dan barisnya
 * disembunyikan sebelum berkasnya ditarik.
 */

const filesOf = ({ files, song }: PinState): PinFiles => ({
  urls: files.map((file) => file.url),
  song: song?.path ?? null,
});

/**
 * Taruh berkas sebuah Pin sesuai statusnya sekarang. Statusnya dibaca lagi
 * setelah dipindahkan: bila admin lain mengubahnya di tengah jalan, diulang.
 * `known` = berkas yang dibersihkan bila Pin-nya ternyata sudah dihapus.
 */
async function settlePinFiles(id: string, known?: PinFiles): Promise<void> {
  await attempt("media:settle", "", async () => {
    const pin = await readPin(id);
    if (!pin) {
      if (known) await removeUnusedFiles(known);
      return;
    }
    if (!(await placePinFiles(filesOf(pin), pin.status === "approved"))) {
      console.warn("[media:settle] ada berkas yang belum berada di tempatnya", { id });
    }
    const latest = await readPin(id);
    if (latest?.status !== pin.status) await settlePinFiles(id, known);
  });
}

/** Setujui Pin; berkas dan lagu kirimannya dibuka untuk umum lebih dulu. */
export function approvePin(id: string, adminId: string): Promise<Attempt<void>> {
  return attempt("media:approve", "Gagal menyetujui media.", async () => {
    const pin = await readPin(id);
    if (!pin) throw gone();
    const files = filesOf(pin);
    let droppedSong: string | null;
    try {
      if (!(await placePinFiles(files, true))) {
        throw new Rejected("File media tidak dapat dipublikasikan. Coba lagi.");
      }
      droppedSong = await reviewPin(id, { status: "approved", adminId, version: pin.version });
    } catch (error) {
      await settlePinFiles(id, files);
      throw error;
    }
    if (droppedSong) await removeUnusedFiles({ urls: [], song: droppedSong });
    else if (pin.song) revalidateMusicLibrary();
  });
}

/** Tolak Pin, bila diminta sekaligus blokir IP pengunggahnya; berkasnya kembali privat. */
export function rejectPin(
  id: string,
  adminId: string,
  { blockUploader = false } = {},
): Promise<Attempt<void>> {
  return attempt("media:reject", "Gagal menolak media.", async () => {
    await reviewPin(id, { status: "rejected", adminId, blockUploader });
    await settlePinFiles(id);
  });
}

/**
 * Simpan Pin baru. Kiriman admin langsung disetujui lewat jalur yang sama
 * dengan tombol Setujui; bila itu gagal, Pin-nya tetap aman di antrean.
 */
export async function createPin(pin: NewPin): Promise<Attempt<{ approved: boolean }>> {
  const files: PinFiles = {
    urls: pin.files.map((file) => file.url),
    song: pin.music && "path" in pin.music ? pin.music.path : null,
  };
  const saved = await attempt("media:create", "Gagal menyimpan data media.", () => addPin(pin));
  if (!saved.ok) {
    // Penolakan itu final. Gangguan sesaat bisa diulang dengan berkas yang sama.
    if (saved.status < 500) await removeUnusedFiles(files);
    return saved;
  }
  const { id, songKept } = saved.data;
  if (files.song && !songKept) await removeUnusedFiles({ urls: [], song: files.song });
  const approved = pin.adminId !== null && (await approvePin(id, pin.adminId)).ok;
  return { ok: true, data: { approved } };
}

/** Simpan "Edit postingan" beserta berkas barunya; `expected` = berkas yang dilihat editor. */
export async function savePin(
  id: string,
  { expected, ...edit }: Omit<PinEdit, "seen"> & { expected: readonly string[] },
): Promise<Attempt<void>> {
  const added: PinFiles = {
    urls: (edit.files ?? []).flatMap((file) => (typeof file === "string" ? [] : file.url)),
    song: null,
  };
  const saved = await attempt("media:edit", "Gagal menyimpan postingan.", async () => {
    const pin = await readPin(id);
    if (!pin) throw gone(PIN_GONE);
    // Tiket yang dipakai ulang tidak boleh ikut membuka berkas milik Pin lain.
    if ((await pinFilesInUse(added.urls)).size > 0) throw new Rejected(PIN_FILE_USED);
    if (pin.status === "approved" && !(await placePinFiles(added, true))) {
      throw new Rejected("Gagal memublikasikan media baru. Coba lagi.", 503);
    }
    return editPin(id, { ...edit, seen: { files: expected, status: pin.status } });
  });
  if (saved.ok) {
    await removeUnusedFiles(saved.data);
    return { ok: true, data: undefined };
  }
  if (saved.status < 500) await removeUnusedFiles(added);
  else await returnUnusedFiles(added);
  return saved;
}

/** Hapus Pin beserta semua berkasnya. */
export function removePin(id: string): Promise<Attempt<void>> {
  return attempt("media:delete", "Gagal menghapus media.", async () =>
    removeUnusedFiles(await deletePin(id)),
  );
}
