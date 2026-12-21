"use client";

import { Bell, Box, Droplets, Moon, Music2 } from "lucide-react";
import { useGraphics } from "@/components/3d/graphics-provider";
import { IconPlate } from "@/components/ui/icon-plate";
import { LiquidSlider } from "@/components/ui/liquid-slider";
import { MenuGroup } from "@/components/ui/menu-row";
import { ToggleRow } from "@/components/ui/toggle-row";
import { useToast } from "@/components/ui/toast";
import { useMusic } from "@/components/public/music";
import { useThemeMode } from "@/components/public/theme-toggle";
import { useBellSubscription } from "@/components/public/use-bell-subscription";
import {
  DEFAULT_GLASS_LOOK,
  glassLookLabel,
  setGlassLookPref,
  setSpatialModePref,
  useAppearancePrefs,
} from "@/lib/appearance";

/**
 * Preferensi pengunjung di hub Profil: lonceng notifikasi, musik latar,
 * mode gelap, slider **Tampilan Kaca** (Ultra Bening ↔ Pekat),
 * dan sakelar **Ruang 3D & 4D** (Penuh ↔ Hemat Daya). Semua tersimpan lokal.
 */
export function ProfilPreferences({ initialBell }: { initialBell: boolean }) {
  const bell = useBellSubscription(initialBell);
  const music = useMusic();
  const { toast } = useToast();
  const appearance = useAppearancePrefs();
  const { lite } = useGraphics();
  const theme = useThemeMode();

  return (
    <MenuGroup>
      <ToggleRow
        icon={<IconPlate icon={Bell} size="sm" className="bg-tone-red text-white" />}
        label="Notifikasi"
        description="Kabar artikel, agenda, dan pengumuman terbaru."
        checked={bell.enabled}
        onChange={bell.setEnabled}
        disabled={bell.pending}
      />
      <ToggleRow
        icon={<IconPlate icon={Music2} size="sm" className="bg-tone-pink text-white" />}
        label="Musik latar"
        description={
          music.currentTrack
            ? `${music.currentTrack.title} · ${music.currentTrack.artist || "Playlist website"}`
            : "Playlist opsional, tetap berjalan saat berpindah halaman."
        }
        checked={music.enabled}
        onChange={(value) => {
          void music.setEnabled(value).catch((error: unknown) => {
            toast.error(error instanceof Error ? error.message : "Musik tidak dapat diaktifkan.");
          });
        }}
        disabled={music.status === "loading"}
      />
      <ToggleRow
        icon={<IconPlate icon={Moon} size="sm" className="bg-tone-gray text-white" />}
        label="Mode gelap"
        description="Tampilan redup untuk malam hari. Juga ada di panel cepat kapsul atas."
        checked={theme.dark}
        onChange={(value) => theme.setDark(value)}
      />
      <ToggleRow
        icon={<IconPlate icon={Box} size="sm" className="bg-tone-indigo text-white" />}
        label="Tampilan Spasial"
        description={
          appearance.spatialMode === "eco"
            ? "Hemat daya aktif. Kartu dan galeri ditampilkan tanpa animasi 3D."
            : lite
              ? "Efek diringankan otomatis untuk perangkat atau preferensi tampilan saat ini."
              : "Efek 3D menyesuaikan kelancaran gulir. Matikan untuk menghemat daya."
        }
        checked={appearance.spatialMode === "4d"}
        onChange={(checked) => setSpatialModePref(checked ? "4d" : "eco")}
      />
      <div className="px-4 py-3.5">
        <div className="flex items-center gap-3">
          <IconPlate icon={Droplets} size="sm" className="bg-tone-cyan text-white" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Tampilan Kaca</span>
              <span className="glass-pill-subtle text-primary-readable rounded-full px-2.5 py-0.5 text-caption2 font-semibold tabular-nums">
                {glassLookLabel(appearance.glassLook)}
              </span>
            </div>
            <p className="text-muted mt-0.5 text-caption1">
              Geser kejernihan Liquid Glass dari ultra bening hingga pekat.
            </p>
          </div>
        </div>
        <div className="mt-3 pl-11 pr-2">
          <LiquidSlider
            min={0}
            max={100}
            step={2}
            defaultValue={DEFAULT_GLASS_LOOK}
            value={appearance.glassLook}
            onChange={setGlassLookPref}
            label="Kejernihan Tampilan Liquid Glass"
            displayValue={glassLookLabel(appearance.glassLook)}
          />
          <div className="text-muted mt-1 flex justify-between text-[0.65rem] font-medium">
            <span>Ultra Bening</span>
            <span>Seimbang</span>
            <span>Pekat</span>
          </div>
        </div>
      </div>
    </MenuGroup>
  );
}
