"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, animate, useMotionValue, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { X } from "lucide-react";
import {
  SPRING_LIQUID_PILL,
  SPRING_SHEET,
  TWEEN_FAST,
  projectMomentum,
  rubberBand,
} from "@/components/motion";
import { readRecentTriggerOrigin } from "@/components/motion/trigger-origin";
import { IconButton } from "@/components/ui/icon-button";
import { CrystalGlass } from "@/components/ui/crystal-glass";

const DISMISS_DISTANCE_PX = 110;
const DISMISS_PROJECTED_PX = 135;

interface SheetDragSession {
  pointerId: number;
  startY: number;
  lastY: number;
  lastTime: number;
  velocityPxPerSec: number;
  dragging: boolean;
}

function isOutsideRect(clientX: number, clientY: number, rect: DOMRect): boolean {
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

/**
 * Dialog antarmuka modern berbasis elemen native `<dialog>` (`showModal()` top-layer +
 * inertness otomatis + Escape & fokus kembali ke pemicu bawaan browser)
 * dengan fisika Motion v15 `useMotionValue` rubber-band & projected momentum exit
 * (tanpa snap-back saat dilepas).
 */
export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const [rendered, setRendered] = useState(open);

  if (open && !rendered) {
    setRendered(true);
  }

  if (!open && !rendered) return null;
  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence onExitComplete={() => setRendered(false)}>
      {open && (
        <NativeModalDialog
          key="modal-dialog"
          title={title}
          titleId={titleId}
          onClose={onClose}
        >
          {children}
        </NativeModalDialog>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function NativeModalDialog({
  title,
  titleId,
  onClose,
  children,
}: {
  title: string;
  titleId: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<SheetDragSession | null>(null);
  const pressedOutsideRef = useRef(false);
  const [origin] = useState(() => readRecentTriggerOrigin());
  const dragY = useMotionValue(0);
  const backdropDragOpacity = useTransform(dragY, [0, 340], [1, 0.22]);
  // Cubitan jeli penjaga volume halus saat sheet ditarik melampaui batas atasnya
  const sheetScaleY = useTransform(dragY, [-28, 0, 180], [1.038, 1, 0.976]);
  const sheetScaleX = useTransform(dragY, [-28, 0, 180], [0.97, 1, 1.015]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog.open) {
        dialog.close();
      }
    };
  }, []);

  // Pastikan dragY selalu mulai di 0 saat dialog baru dipasang.
  useEffect(() => {
    dragY.set(0);
  }, [dragY]);

  function onDialogPointerDown(event: PointerEvent<HTMLDialogElement>) {
    const sheet = sheetRef.current;
    if (!sheet) return;
    pressedOutsideRef.current = isOutsideRect(
      event.clientX,
      event.clientY,
      sheet.getBoundingClientRect(),
    );
  }

  function onDialogPointerUp(event: PointerEvent<HTMLDialogElement>) {
    const sheet = sheetRef.current;
    if (!sheet || !pressedOutsideRef.current) return;
    pressedOutsideRef.current = false;
    if (
      isOutsideRect(
        event.clientX,
        event.clientY,
        sheet.getBoundingClientRect(),
      )
    ) {
      onClose();
    }
  }

  function onHeaderPointerDown(event: PointerEvent<HTMLElement>) {
    if (
      (event.pointerType === "mouse" && event.button !== 0) ||
      (event.target as HTMLElement).closest("button, a, input, select, textarea")
    ) {
      return;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: performance.now(),
      velocityPxPerSec: 0,
      dragging: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onHeaderPointerMove(event: PointerEvent<HTMLElement>) {
    const session = dragRef.current;
    if (!session || session.pointerId !== event.pointerId) return;

    const dy = event.clientY - session.startY;
    if (!session.dragging && Math.abs(dy) < 6) return;
    session.dragging = true;

    const now = performance.now();
    const dt = Math.max(1, now - session.lastTime);
    session.velocityPxPerSec = ((event.clientY - session.lastY) / dt) * 1000;
    session.lastY = event.clientY;
    session.lastTime = now;

    dragY.set(rubberBand(dy, 28));
  }

  function onHeaderPointerEnd(event: PointerEvent<HTMLElement>) {
    const session = dragRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!session.dragging) return;

    const dy = event.clientY - session.startY;
    const projected = projectMomentum(dy, session.velocityPxPerSec, 0.18);
    const shouldDismiss =
      dy > DISMISS_DISTANCE_PX || (dy > 32 && projected > DISMISS_PROJECTED_PX);

    if (shouldDismiss) {
      // Pertahankan posisi dragY saat exit agar sheet meluncur kontinu tanpa snap-back.
      onClose();
    } else {
      void animate(dragY, 0, dy < 0 ? SPRING_LIQUID_PILL : SPRING_SHEET);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={onDialogPointerDown}
      onPointerUp={onDialogPointerUp}
      className="fixed inset-0 m-0 hidden h-dvh max-h-none w-full max-w-none items-end justify-center overflow-hidden bg-transparent p-0 text-inherit backdrop:bg-transparent open:flex sm:items-center sm:p-4"
    >
      <m.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={TWEEN_FAST}
        style={{ opacity: backdropDragOpacity }}
        className="pointer-events-none fixed inset-0 bg-black/48 backdrop-blur-md"
      />
      <m.div
        ref={sheetRef}
        initial={{
          x: origin.initialX,
          y: origin.initialY,
          scale: 0.86,
          opacity: 0.01,
        }}
        animate={{ x: 0, y: 0, scale: 1, opacity: 1 }}
        exit={{
          x: Math.round(origin.initialX * 0.65),
          y: Math.round(origin.initialY * 0.65) + 18,
          scale: 0.9,
          opacity: 0,
        }}
        transition={SPRING_SHEET}
        style={{
          y: dragY,
          scaleX: sheetScaleX,
          scaleY: sheetScaleY,
          transformOrigin: `${origin.originX} ${origin.originY}`,
        }}
        className="relative z-10 w-full max-w-lg"
      >
        <CrystalGlass
          clarity="sheet"
          bezel={26}
          thickness={14}
          className="glass-materialize rounded-t-ios-lg sm:rounded-ios-lg flex max-h-[92dvh] w-full flex-col overflow-hidden"
        >
          <header
            onPointerDown={onHeaderPointerDown}
            onPointerMove={onHeaderPointerMove}
            onPointerUp={onHeaderPointerEnd}
            onPointerCancel={onHeaderPointerEnd}
            className="shrink-0 touch-none select-none border-b border-foreground/10 px-5 pb-3.5 pt-2 dark:border-white/10 sm:py-3.5"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-2.5 h-1.25 w-10 rounded-full bg-foreground/22 shadow-[inset_0_1px_0_rgb(255_255_255/0.55)] dark:bg-white/28 sm:hidden"
            />
            <div className="flex items-center justify-between gap-3">
              <h2 id={titleId} className="font-display text-lg font-bold">
                {title}
              </h2>
              <IconButton onClick={onClose} aria-label="Tutup">
                <X className="h-5 w-5" aria-hidden="true" />
              </IconButton>
            </div>
          </header>
          <div className="motion-scroll-region overflow-y-auto p-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:pb-5">
            {children}
          </div>
        </CrystalGlass>
      </m.div>
    </dialog>
  );
}
