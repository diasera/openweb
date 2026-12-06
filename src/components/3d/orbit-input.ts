import {
  clamp,
  stepAngularInertia,
  type AngularInertiaOptions,
  type AngularInertiaState,
} from "./math";

export interface OrbitPointerController {
  state: AngularInertiaState;
  readonly isDragging: boolean;
  /** Kembalikan true bila aksi terakhir adalah seret (bukan klik singkat). */
  wasDragged: () => boolean;
  /** Dorong kecepatan sudut (mis. tombol keyboard atau klik interaktif). */
  impulse: (dVelX: number, dVelY: number) => void;
  /** Maju satu langkah fisika inersia; dipanggil dari onFrame. */
  step: (dt: number) => AngularInertiaState;
  dispose: () => void;
}

/**
 * Pengendali pointer/sentuh terpusat untuk memutar objek 3D secara bebas
 * dengan fisika momentum inersia (dipakai bersama oleh Kartu ID 3D, Medali
 * Komunitas 3D, Kristal Kilas Balik, dan Panggung 404).
 */
export function attachOrbitPointer(
  target: HTMLElement,
  options: AngularInertiaOptions & {
    initialRotX?: number;
    initialRotY?: number;
    sensitivityX?: number;
    sensitivityY?: number;
    /** Kunci sumbu vertikal agar scroll halaman tetap mulus pada elemen inline. */
    lockVertical?: boolean;
    onInteract?: () => void;
  } = {},
): OrbitPointerController {
  const {
    initialRotX = 0,
    initialRotY = 0,
    sensitivityX = 0.0085,
    sensitivityY = 0.0105,
    lockVertical = false,
    onInteract,
    ...inertiaOpts
  } = options;

  let state: AngularInertiaState = {
    rotX: initialRotX,
    rotY: initialRotY,
    velX: 0,
    velY: 0,
  };

  let dragging = false;
  let pointerId = -1;
  let lastX = 0;
  let lastY = 0;
  let lastMoveTs = 0;
  let totalTravel = 0;
  let draggedRecently = false;
  let resetDragFlagTimer = 0;

  const maxPitch = inertiaOpts.maxPitch ?? 0.58;

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    dragging = true;
    pointerId = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    lastMoveTs = performance.now();
    totalTravel = 0;
    state = { ...state, velX: 0, velY: 0 };
    try {
      target.setPointerCapture(pointerId);
    } catch {
      // Elemen mungkin belum menerima capture pada beberapa peramban
    }
    onInteract?.();
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!dragging || event.pointerId !== pointerId) return;
    const now = performance.now();
    const dt = Math.max(0.008, (now - lastMoveTs) / 1000);
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    lastMoveTs = now;
    totalTravel += Math.hypot(dx, dy);

    const dRotY = dx * sensitivityY;
    const dRotX = lockVertical ? 0 : dy * sensitivityX;
    state = {
      rotX: clamp(state.rotX + dRotX, -maxPitch, maxPitch),
      rotY: state.rotY + dRotY,
      velX: clamp(dRotX / dt, -6, 6),
      velY: clamp(dRotY / dt, -9, 9),
    };
    onInteract?.();
  };

  const endDrag = (event: PointerEvent) => {
    if (!dragging || event.pointerId !== pointerId) return;
    dragging = false;
    try {
      if (target.hasPointerCapture(pointerId)) {
        target.releasePointerCapture(pointerId);
      }
    } catch {
      // Abaikan bila capture sudah dilepas browser
    }
    pointerId = -1;
    if (totalTravel > 6) {
      draggedRecently = true;
      window.clearTimeout(resetDragFlagTimer);
      resetDragFlagTimer = window.setTimeout(() => {
        draggedRecently = false;
      }, 180);
    }
    onInteract?.();
  };

  target.addEventListener("pointerdown", onPointerDown);
  target.addEventListener("pointermove", onPointerMove);
  target.addEventListener("pointerup", endDrag);
  target.addEventListener("pointercancel", endDrag);

  return {
    get state() {
      return state;
    },
    set state(next: AngularInertiaState) {
      state = next;
    },
    get isDragging() {
      return dragging;
    },
    wasDragged: () => draggedRecently,
    impulse: (dVelX, dVelY) => {
      state = {
        ...state,
        velX: clamp(state.velX + dVelX, -6, 6),
        velY: clamp(state.velY + dVelY, -9, 9),
      };
      onInteract?.();
    },
    step: (dt) => {
      state = stepAngularInertia(state, dt, { ...inertiaOpts, dragging });
      return state;
    },
    dispose: () => {
      window.clearTimeout(resetDragFlagTimer);
      target.removeEventListener("pointerdown", onPointerDown);
      target.removeEventListener("pointermove", onPointerMove);
      target.removeEventListener("pointerup", endDrag);
      target.removeEventListener("pointercancel", endDrag);
    },
  };
}
