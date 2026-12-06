"use client";

import {
  isManagedImageKind,
  type ManagedImageKind,
} from "@/lib/assets/managed-image-specs";
import { requestSignedUpload, uploadFileDirectly } from "./client";

/**
 * Unggah satu gambar terkelola admin langsung ke Supabase Storage via signed
 * URL / TUS dan kembalikan token tiket untuk diverifikasi di Server Action
 * atau Route Handler. Byte gambar tidak pernah melewati Server Action.
 */
export async function uploadManagedImageDirect(
  kind: ManagedImageKind,
  file: File,
): Promise<string> {
  const signed = await requestSignedUpload(kind, file);
  await uploadFileDirectly(file, signed);
  return signed.ticket;
}

/**
 * Temukan seluruh input file milik ImageField di dalam form, unggah gambar
 * yang dipilih langsung ke Storage, tulis tiket ke `${name}_ticket`, lalu
 * hapus File mentah dari FormData agar payload Server Action tetap ringan.
 */
export async function prepareFormManagedImageTickets(
  form: HTMLFormElement,
  formData: FormData,
): Promise<void> {
  const inputs = Array.from(
    form.querySelectorAll<HTMLInputElement>(
      "input[type='file'][data-managed-image-kind]",
    ),
  );
  const pending: Array<{
    name: string;
    kind: ManagedImageKind;
    file: File;
  }> = [];

  for (const input of inputs) {
    const kind = input.dataset.managedImageKind;
    const name = input.name;
    const file = input.files?.[0];
    if (!name || !isManagedImageKind(kind)) continue;
    // Pastikan field file mentah tidak dikirim melewati Server Action.
    formData.delete(name);
    if (file && file.size > 0) {
      pending.push({ name, kind, file });
    }
  }

  if (pending.length === 0) return;

  const tickets = await Promise.all(
    pending.map(async (item) => ({
      name: item.name,
      ticket: await uploadManagedImageDirect(item.kind, item.file),
    })),
  );
  for (const item of tickets) {
    formData.set(`${item.name}_ticket`, item.ticket);
  }
}
