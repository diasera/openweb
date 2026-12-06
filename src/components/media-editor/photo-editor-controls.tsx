"use client";

import type { ComponentType, SVGProps } from "react";
import {
  Aperture,
  Contrast,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  Lock,
  LockOpen,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  ThermometerSun,
} from "lucide-react";
import { buildPhotoFilter } from "@/lib/media-editor";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import type {
  PhotoAdjustments,
  PhotoAspectId,
  PhotoEditRecipe,
  PhotoEditorProfile,
  PhotoFilterId,
} from "@/lib/media-editor";
import { cn } from "@/lib/utils/cn";

export type PhotoEditorTool = "crop" | "adjust" | "filter";
type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const ADJUSTMENTS: ReadonlyArray<{
  key: keyof PhotoAdjustments;
  label: string;
  icon: Icon;
  min?: number;
}> = [
  { key: "exposure", label: "Eksposur", icon: Aperture },
  { key: "brightness", label: "Kecerahan", icon: Sun },
  { key: "contrast", label: "Kontras", icon: Contrast },
  { key: "highlights", label: "Sorotan", icon: Sun },
  { key: "shadows", label: "Bayangan", icon: Contrast },
  { key: "saturation", label: "Saturasi", icon: Sparkles },
  { key: "warmth", label: "Kehangatan", icon: ThermometerSun },
  { key: "vignette", label: "Vinyet", icon: Aperture, min: 0 },
];

const FILTERS: ReadonlyArray<{ id: PhotoFilterId; label: string }> = [
  { id: "none", label: "Asli" },
  { id: "vivid", label: "Cerah" },
  { id: "dramatic", label: "Dramatis" },
  { id: "warm", label: "Hangat" },
  { id: "cool", label: "Sejuk" },
  { id: "mono", label: "Mono" },
  { id: "noir", label: "Noir" },
];

function RangeControl({
  label,
  value,
  icon: Icon,
  min = -100,
  max = 100,
  step = 1,
  suffix = "",
  disabled = false,
  onChange,
  onGestureStart,
  onGestureEnd,
}: {
  label: string;
  value: number;
  icon: Icon;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
  onGestureStart: () => void;
  onGestureEnd: () => void;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 flex items-center gap-2 text-xs font-medium text-white/65">
        <Icon className="h-4 w-4" aria-hidden="true" />
        <span className="flex-1">{label}</span>
        <output className="min-w-11 text-right tabular-nums text-white">
          {Math.round(value * 10) / 10}
          {suffix}
        </output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        disabled={disabled}
        onPointerDown={onGestureStart}
        onPointerUp={onGestureEnd}
        onPointerCancel={onGestureEnd}
        onKeyDown={onGestureStart}
        onKeyUp={onGestureEnd}
        onBlur={onGestureEnd}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        className="h-11 w-full cursor-pointer accent-white disabled:cursor-default disabled:opacity-30"
      />
    </label>
  );
}

function RoundTool({
  label,
  active = false,
  disabled = false,
  icon: Icon,
  onClick,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  icon: Icon;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "motion-pressable grid h-11 w-11 shrink-0 place-items-center rounded-full border transition disabled:opacity-30",
        active
          ? "border-white bg-white text-black shadow-[0_6px_16px_-4px_rgb(0_0_0/0.4)]"
          : "border-white/22 bg-white/12 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.3)] hover:bg-white/20",
      )}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}

function ToolTabs({
  active,
  onChange,
}: {
  active: PhotoEditorTool;
  onChange: (tool: PhotoEditorTool) => void;
}) {
  return (
    <div className="border-t border-white/12 px-4 py-2.5">
      <LiquidPillScrubber
        tone="dark"
        role="tablist"
        layout="equal"
        size="sm"
        ariaLabel="Alat edit foto"
        value={active}
        onChange={onChange}
        className="w-full"
        options={[
          {
            value: "crop",
            label: "Pangkas",
            icon: <Crop className="size-4" aria-hidden="true" />,
          },
          {
            value: "adjust",
            label: "Sesuaikan",
            icon: <SlidersHorizontal className="size-4" aria-hidden="true" />,
          },
          {
            value: "filter",
            label: "Filter",
            icon: <Sparkles className="size-4" aria-hidden="true" />,
          },
        ]}
      />
    </div>
  );
}

export function PhotoEditorControls({
  activeTool,
  profile,
  aspect,
  previewUrl,
  recipe,
  disabled = false,
  onActiveToolChange,
  onAspectChange,
  onRotate,
  onDiscreteRecipe,
  onContinuousRecipe,
  onGestureStart,
  onGestureEnd,
}: {
  activeTool: PhotoEditorTool;
  profile: PhotoEditorProfile;
  aspect: PhotoAspectId;
  previewUrl: string;
  recipe: PhotoEditRecipe;
  /** Mengunci seluruh kontrol recipe (mis. selama ekspor berjalan). */
  disabled?: boolean;
  onActiveToolChange: (tool: PhotoEditorTool) => void;
  onAspectChange: (aspect: PhotoAspectId) => void;
  onRotate: () => void;
  onDiscreteRecipe: (
    update: (current: PhotoEditRecipe) => PhotoEditRecipe,
  ) => void;
  onContinuousRecipe: (
    update: (current: PhotoEditRecipe) => PhotoEditRecipe,
  ) => void;
  onGestureStart: () => void;
  onGestureEnd: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="max-h-[29dvh] min-h-28 overflow-y-auto px-4 py-3 overscroll-contain">
        {activeTool === "crop" && (
          <div className="space-y-3">
            <p className="text-center text-caption2 leading-relaxed text-white/45">
              Seret tepi atau sudut untuk memangkas; seret bagian tengah untuk
              memindahkan area.
            </p>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <RoundTool
                label="Putar 90 derajat"
                icon={RotateCw}
                disabled={disabled}
                onClick={onRotate}
              />
              <RoundTool
                label="Balik horizontal"
                icon={FlipHorizontal2}
                active={recipe.flipHorizontal}
                disabled={disabled}
                onClick={() =>
                  onDiscreteRecipe((current) => ({
                    ...current,
                    flipHorizontal: !current.flipHorizontal,
                  }))
                }
              />
              <RoundTool
                label="Balik vertikal"
                icon={FlipVertical2}
                active={recipe.flipVertical}
                disabled={disabled}
                onClick={() =>
                  onDiscreteRecipe((current) => ({
                    ...current,
                    flipVertical: !current.flipVertical,
                  }))
                }
              />
              <span className="mx-1 h-7 w-px shrink-0 bg-white/10" />
              <LiquidPillScrubber
                tone="dark"
                size="sm"
                role="group"
                ariaLabel="Rasio pangkas foto"
                value={aspect}
                onChange={onAspectChange}
                disabled={disabled}
                options={profile.aspects.map((item) => ({
                  value: item.id,
                  label: item.label,
                  icon:
                    item.ratio === null ? (
                      <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    ),
                }))}
              />
            </div>
            <RangeControl
              label="Luruskan"
              value={recipe.straighten}
              min={-45}
              max={45}
              step={0.1}
              suffix="°"
              icon={RotateCw}
              disabled={disabled}
              onChange={(straighten) =>
                onContinuousRecipe((current) => ({ ...current, straighten }))
              }
              onGestureStart={onGestureStart}
              onGestureEnd={onGestureEnd}
            />
          </div>
        )}

        {activeTool === "adjust" && (
          <div className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
            {ADJUSTMENTS.map(({ key, label, icon, min }) => (
              <RangeControl
                key={key}
                label={label}
                value={recipe.adjustments[key]}
                min={min}
                icon={icon}
                disabled={disabled}
                onChange={(value) =>
                  onContinuousRecipe((current) => ({
                    ...current,
                    adjustments: { ...current.adjustments, [key]: value },
                  }))
                }
                onGestureStart={onGestureStart}
                onGestureEnd={onGestureEnd}
              />
            ))}
          </div>
        )}

        {activeTool === "filter" && (
          <div className="flex gap-3 overflow-x-auto pb-1">
            {FILTERS.map((item) => {
              const filterRecipe = { ...recipe, filter: item.id };
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={recipe.filter === item.id}
                  disabled={disabled}
                  onClick={() =>
                    onDiscreteRecipe((current) => ({
                      ...current,
                      filter: item.id,
                    }))
                  }
                  className="w-20 shrink-0 text-center text-xs text-white disabled:opacity-40"
                >
                  <span
                    className={cn(
                      "mx-auto mb-1.5 block h-16 w-16 rounded-xl border-2 bg-cover bg-center transition",
                      recipe.filter === item.id
                        ? "scale-[1.03] border-white"
                        : "border-transparent",
                    )}
                    style={{
                      backgroundImage: `url(${JSON.stringify(previewUrl)})`,
                      filter: buildPhotoFilter(filterRecipe),
                    }}
                    aria-hidden="true"
                  />
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <ToolTabs active={activeTool} onChange={onActiveToolChange} />
    </div>
  );
}
