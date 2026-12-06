"use client";

import {
  useEffect,
  useId,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import {
  getLiquidGlassMaps,
  LIQUID_GLASS_PRESETS,
  supportsChromiumBackdropSvg,
  type LiquidGlassMaps,
  type LiquidGlassVariant,
} from "@/lib/liquid-glass/optics";

/**
 * Hook Liquid Glass optik presisi per-elemen (Pola Sarang Laba-Laba).
 *
 * Menerima `targetRef` milik pemanggil, mengukur dimensi aktual + `border-radius`
 * host via ResizeObserver, lalu membangkitkan filter SVG `<feDisplacementMap>` +
 * dispersi kromatik RGB + peta Fresnel specular sesuai rasio dimensi elemen.
 */
export function useLiquidGlassFilter<T extends HTMLElement = HTMLElement>(
  targetRef: RefObject<T | null>,
  {
    variant = "clear",
    enabled = true,
    fallbackRadius = 28,
  }: {
    variant?: LiquidGlassVariant;
    enabled?: boolean;
    fallbackRadius?: number;
  } = {},
) {
  const rawId = useId();
  const filterId = `lg-opt-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [maps, setMaps] = useState<LiquidGlassMaps | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const reduceTransparency = window.matchMedia(
      "(prefers-reduced-transparency: reduce)",
    ).matches;
    const moreContrast = window.matchMedia("(prefers-contrast: more)").matches;
    if (reduceTransparency || moreContrast || !supportsChromiumBackdropSvg()) {
      return;
    }

    const el = targetRef.current;
    if (!el) return;

    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        if (rect.width < 16 || rect.height < 16) return;
        const computedRadius =
          Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) ||
          fallbackRadius;
        const next = getLiquidGlassMaps({
          width: rect.width,
          height: rect.height,
          radius: computedRadius,
          variant,
        });
        if (next) {
          setMaps((prev) =>
            prev &&
            prev.displacementUrl === next.displacementUrl &&
            prev.specularUrl === next.specularUrl
              ? prev
              : next,
          );
        }
      });
    };

    update();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(el);

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [enabled, fallbackRadius, targetRef, variant]);

  const active = Boolean(enabled && maps);
  const filterStyle: CSSProperties | undefined = active
    ? { backdropFilter: `url(#${filterId})` }
    : undefined;

  return {
    filterId,
    maps: enabled ? maps : null,
    variant,
    active,
    filterStyle,
  };
}

/** Primitif `<filter>` SVG bersama untuk satu permukaan Liquid Glass optik. */
export function LiquidGlassFilterDef({
  id,
  maps,
  variant = "clear",
}: {
  id: string;
  maps: LiquidGlassMaps;
  variant?: LiquidGlassVariant;
}) {
  const preset = LIQUID_GLASS_PRESETS[variant];
  const scaleG = maps.maxDisplacement;
  const scaleR = scaleG * (1 + preset.aberration);
  const scaleB = scaleG * (1 - preset.aberration);

  return (
    <filter
      id={id}
      x="0%"
      y="0%"
      width="100%"
      height="100%"
      colorInterpolationFilters="sRGB"
    >
      {/* 1. Difusi mikro tipis agar teks/gambar di balik kaca tetap tajam untuk dibiaskan */}
      <feGaussianBlur
        in="SourceGraphic"
        stdDeviation={preset.blurStdDev}
        result="softBg"
      />

      {/* 2. Peta pembiasan Hukum Snell sesuai dimensi & radius elemen asli */}
      <feImage
        href={maps.displacementUrl}
        preserveAspectRatio="none"
        result="dispMap"
      />

      {/* 3. Pembiasan + dispersi kromatik RGB nyata hanya pada bibir lengkung */}
      <feDisplacementMap
        in="softBg"
        in2="dispMap"
        scale={scaleR}
        xChannelSelector="R"
        yChannelSelector="G"
        result="dispR"
      />
      <feColorMatrix
        in="dispR"
        type="matrix"
        values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
        result="rCh"
      />

      <feDisplacementMap
        in="softBg"
        in2="dispMap"
        scale={scaleG}
        xChannelSelector="R"
        yChannelSelector="G"
        result="dispG"
      />
      <feColorMatrix
        in="dispG"
        type="matrix"
        values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
        result="gCh"
      />

      <feDisplacementMap
        in="softBg"
        in2="dispMap"
        scale={scaleB}
        xChannelSelector="R"
        yChannelSelector="G"
        result="dispB"
      />
      <feColorMatrix
        in="dispB"
        type="matrix"
        values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
        result="bCh"
      />

      <feBlend in="rCh" in2="gCh" mode="screen" result="rg" />
      <feBlend in="rg" in2="bCh" mode="screen" result="refracted" />

      {/* 4. Penguatan saturasi & kejernihan kontras optik kaca bening */}
      <feColorMatrix
        in="refracted"
        type="saturate"
        values={String(preset.saturation)}
        result="saturated"
      />
      <feComponentTransfer in="saturated" result="vibrant">
        <feFuncR
          type="linear"
          slope={variant === "panel" ? "1.02" : "1.06"}
          intercept={variant === "panel" ? "-0.01" : "-0.02"}
        />
        <feFuncG
          type="linear"
          slope={variant === "panel" ? "1.02" : "1.06"}
          intercept={variant === "panel" ? "-0.01" : "-0.02"}
        />
        <feFuncB
          type="linear"
          slope={variant === "panel" ? "1.02" : "1.06"}
          intercept={variant === "panel" ? "-0.01" : "-0.02"}
        />
      </feComponentTransfer>

      {/* 5. Peta pantulan Fresnel specular terarah di tepi bezel kaca */}
      <feImage
        href={maps.specularUrl}
        preserveAspectRatio="none"
        result="specMap"
      />
      <feBlend in="vibrant" in2="specMap" mode="screen" />
    </filter>
  );
}

/** Filter SVG tersembunyi untuk satu permukaan Liquid Glass presisi. */
export function LiquidGlassFilterSvg({
  filterId,
  maps,
  variant = "clear",
}: {
  filterId: string;
  maps: LiquidGlassMaps | null;
  variant?: LiquidGlassVariant;
}) {
  if (!maps) return null;

  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      className="pointer-events-none fixed left-0 top-0 h-0 w-0 overflow-hidden"
    >
      <defs>
        <LiquidGlassFilterDef id={filterId} maps={maps} variant={variant} />
      </defs>
    </svg>
  );
}
