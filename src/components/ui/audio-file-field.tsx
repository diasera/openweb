import type { ComponentProps } from "react";
import { AudioLines } from "lucide-react";
import { AUDIO_UPLOAD_ACCEPT } from "@/lib/constants";
import { cn } from "@/lib/utils/cn";
import { IconPlate } from "./icon-plate";
import { fieldClass } from "./input";

/** Bidang pilih berkas audio: menu Musik admin dan lagu kiriman di Buat Pin. */
export function AudioFileField({
  title,
  hint,
  disabled,
  ...input
}: {
  /** Nama berkas terpilih atau ajakan memilih. */
  title: string;
  hint: string;
} & Omit<ComponentProps<"input">, "type" | "accept" | "className" | "title">) {
  return (
    <label
      className={fieldClass(
        "within",
        cn(
          "flex cursor-pointer items-center gap-3 rounded-2xl border-dashed p-3",
          disabled && "pointer-events-none opacity-60",
        ),
      )}
    >
      <IconPlate icon={AudioLines} size="md" className="bg-tone-red text-white" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="text-muted block text-caption1">{hint}</span>
      </span>
      <input
        {...input}
        type="file"
        accept={AUDIO_UPLOAD_ACCEPT}
        disabled={disabled}
        className="sr-only"
      />
    </label>
  );
}
