"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";

export interface ScrubCellBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Menentukan indeks sel terdekat terhadap titik pointer (1D horizontal atau 2D grid).
 * Fungsi murni agar mudah diuji deterministik untuk grafik, heatmap, & dot carousel.
 */
export function resolveClosestCellIndex(
  cells: readonly ScrubCellBounds[],
  clientX: number,
  clientY?: number,
): number {
  if (cells.length === 0) return -1;
  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i]!;
    const cx = (cell.left + cell.right) * 0.5;
    const dx = clientX - cx;
    const dy =
      clientY === undefined ? 0 : clientY - (cell.top + cell.bottom) * 0.5;
    const dist = dx * dx + dy * dy;
    if (dist < bestDistance) {
      bestDistance = dist;
      bestIndex = i;
    }
  }
  return bestIndex;
}

/**
 * Hook geser jari/kursor untuk grafik batang (`WrappedShowcase`), heatmap
 * aktivitas (`MemberHeatmap`), dan kapsul titik (`MediaCarousel`).
 * Menangkap pointer selama geser aktif sehingga pengguna bisa menyapu data
 * secara mulus tanpa kehilangan fokus di ponsel maupun desktop.
 */
export function useLiquidChartScrub<T extends HTMLElement = HTMLElement>(
  containerRef: RefObject<T | null>,
  {
    itemSelector,
    axis = "x",
    disabled = false,
    onSelectIndex,
  }: {
    itemSelector: string;
    axis?: "x" | "both";
    disabled?: boolean;
    onSelectIndex: (index: number) => void;
  },
) {
  const [scrubbing, setScrubbing] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const selectRef = useRef(onSelectIndex);
  const stateRef = useRef<{
    pointerId: number;
    cells: ScrubCellBounds[];
    lastIndex: number;
  } | null>(null);

  useEffect(() => {
    selectRef.current = onSelectIndex;
  }, [onSelectIndex]);

  const measureCells = useCallback(() => {
    const container = containerRef.current;
    if (!container) return [];
    return Array.from(container.querySelectorAll<HTMLElement>(itemSelector)).map(
      (el) => {
        const rect = el.getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
        };
      },
    );
  }, [containerRef, itemSelector]);

  const applyAt = useCallback(
    (clientX: number, clientY: number) => {
      const state = stateRef.current;
      if (!state || state.cells.length === 0) return;
      const idx = resolveClosestCellIndex(
        state.cells,
        clientX,
        axis === "both" ? clientY : undefined,
      );
      if (idx >= 0 && idx !== state.lastIndex) {
        state.lastIndex = idx;
        setActiveIndex(idx);
        selectRef.current(idx);
      }
    },
    [axis],
  );

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<T>) => {
      if (disabled || event.button > 0) return;
      const cells = measureCells();
      if (cells.length === 0) return;
      stateRef.current = {
        pointerId: event.pointerId,
        cells,
        lastIndex: -1,
      };
      setScrubbing(true);
      try {
        containerRef.current?.setPointerCapture(event.pointerId);
      } catch {
        // Aman diabaikan
      }
      applyAt(event.clientX, event.clientY);
    },
    [applyAt, containerRef, disabled, measureCells],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<T>) => {
      const state = stateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      applyAt(event.clientX, event.clientY);
    },
    [applyAt],
  );

  const endScrub = useCallback(
    (event: ReactPointerEvent<T>) => {
      const state = stateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      stateRef.current = null;
      setScrubbing(false);
      setActiveIndex(null);
      try {
        if (containerRef.current?.hasPointerCapture(event.pointerId)) {
          containerRef.current.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Aman diabaikan
      }
    },
    [containerRef],
  );

  return {
    scrubbing,
    activeIndex,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endScrub,
      onPointerCancel: endScrub,
    },
  };
}
