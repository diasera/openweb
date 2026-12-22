"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { GraphicsProvider } from "@/components/3d/graphics-provider";
import { LazyMotion, MotionConfig } from "motion/react";
import { getAppTabs, type AppTabSlot } from "@/lib/navigation/app-routes";
import { loadUntilReady } from "@/lib/utils/on-demand";
import { getRouteMotion, type RouteMotionKind } from "./route-motion";
import { useDepthPointer } from "./use-depth-pointer";
import { useGlobalLiquidJelly } from "./use-global-liquid-jelly";
import { useTriggerOriginTracker } from "./trigger-origin";
import { useSpatial4DRuntime } from "./spatial-4d";

/** Tanpa ini, elemen yang masuk dengan animasi tetap transparan. */
const loadMotionFeatures = () =>
  loadUntilReady(() => import("./motion-features").then((mod) => mod.default));

interface RouteHistoryEntry {
  path: string;
  scrollTop: number;
}

interface PendingScroll {
  targetPath: string;
  top: number;
}

interface MotionIntent {
  targetPath: string;
  transition: RouteMotionKind;
}

interface NavigateOptions {
  /** Ganti halaman ini di riwayat, jadi Kembali tidak melewati tiap pin yang digeser. */
  replace?: boolean;
  /** Bawaannya dihitung dari hubungan kedua rute. */
  transition?: RouteMotionKind;
}

interface MotionContextValue {
  goBack: (fallbackHref: string) => void;
  markPageReady: (pathname: string) => void;
  registerHydratedRoot: (node: HTMLElement) => () => void;
  navigate: (href: string, options?: NavigateOptions) => void;
  pathname: string;
  transition: RouteMotionKind;
}

const MotionContext = createContext<MotionContextValue | null>(null);

function targetPath(href: string) {
  try {
    return new URL(href, window.location.href).pathname || "/";
  } catch {
    return "/";
  }
}

function restoreScroll(pathname: string, top: number) {
  window.scrollTo(0, top);
  requestAnimationFrame(() => {
    if (window.location.pathname === pathname) window.scrollTo(0, top);
  });
}

/**
 * Pusat navigasi, restorasi scroll, dan pointer kedalaman 3D. Gerak route
 * dikerjakan CSS agar navigasi tidak pernah menunggu kompilasi, jaringan,
 * atau data halaman. Arah geser antar-tab mengikuti tab ke-4 pilihan admin.
 */
export function MotionProvider({
  tabSlot,
  children,
}: {
  tabSlot: AppTabSlot;
  children: ReactNode;
}) {
  const tabs = useMemo(() => getAppTabs(tabSlot), [tabSlot]);
  const hydratedRootsRef = useRef<WeakSet<HTMLElement>>(new WeakSet());
  useDepthPointer(hydratedRootsRef);
  useGlobalLiquidJelly(hydratedRootsRef);
  useTriggerOriginTracker();
  useSpatial4DRuntime();

  // Redam penolakan View Transitions API jinak saat tab disembunyikan/dialihkan
  // (Chromium menambahkan akhiran ". Document hidden" yang kadang lolos dari filter React 19.3).
  useEffect(() => {
    function onUnhandledRejection(event: PromiseRejectionEvent) {
      const reason = event.reason;
      if (
        reason instanceof DOMException &&
        reason.name === "InvalidStateError" &&
        /Transition was aborted because of invalid state/i.test(reason.message)
      ) {
        event.preventDefault();
      }
    }
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    return () => window.removeEventListener("unhandledrejection", onUnhandledRejection);
  }, []);
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [motionIntent, setMotionIntent] = useState<MotionIntent>({
    targetPath: pathname,
    transition: "initial",
  });
  const history = useRef<RouteHistoryEntry[]>([
    { path: pathname, scrollTop: 0 },
  ]);
  const pendingScroll = useRef<PendingScroll | null>(null);

  const transition =
    motionIntent.targetPath === pathname ? motionIntent.transition : "fade";

  const navigate = useCallback(
    (href: string, { replace = false, transition: kind }: NavigateOptions = {}) => {
      const nextPath = targetPath(href);
      if (nextPath === pathname) {
        router.push(href as Route, { scroll: true });
        return;
      }

      setMotionIntent({
        targetPath: nextPath,
        transition: kind ?? getRouteMotion(pathname, nextPath, tabs),
      });
      pendingScroll.current = { targetPath: nextPath, top: 0 };
      const routerOptions = { scroll: false, transitionTypes: kind ? [kind] : undefined };
      if (replace) {
        history.current[history.current.length - 1] = { path: nextPath, scrollTop: 0 };
        router.replace(href as Route, routerOptions);
        return;
      }
      const currentEntry = history.current.at(-1);
      if (currentEntry?.path === pathname) currentEntry.scrollTop = window.scrollY;
      router.push(href as Route, routerOptions);
    },
    [pathname, router, tabs],
  );

  const goBack = useCallback(
    (fallbackHref: string) => {
      const stack = history.current;
      const currentEntry = stack.at(-1);
      if (currentEntry?.path === pathname) currentEntry.scrollTop = window.scrollY;

      const previousEntry = stack.length > 1 ? stack[stack.length - 2] : null;
      if (!previousEntry) {
        navigate(fallbackHref);
        return;
      }
      pendingScroll.current = {
        targetPath: previousEntry.path,
        top: previousEntry.scrollTop,
      };
      setMotionIntent({
        targetPath: previousEntry.path,
        transition: getRouteMotion(pathname, previousEntry.path, tabs),
      });
      router.back();
    },
    [navigate, pathname, router, tabs],
  );

  const registerHydratedRoot = useCallback((node: HTMLElement) => {
    const roots = hydratedRootsRef.current;
    roots.add(node);
    return () => {
      roots.delete(node);
    };
  }, []);

  const markPageReady = useCallback((readyPath: string) => {
    const scroll = pendingScroll.current;
    if (scroll?.targetPath === readyPath) {
      pendingScroll.current = null;
      restoreScroll(readyPath, scroll.top);
    }
  }, []);

  useLayoutEffect(() => {
    const stack = history.current;
    const current = stack[stack.length - 1];
    if (current.path !== pathname) {
      if (stack.length > 1 && stack[stack.length - 2].path === pathname) {
        const restored = stack[stack.length - 2];
        stack.pop();
        if (pendingScroll.current?.targetPath !== pathname) {
          restoreScroll(pathname, restored.scrollTop);
        }
      } else {
        stack.push({ path: pathname, scrollTop: 0 });
      }
    }
  }, [pathname]);

  const value = useMemo(
    () => ({
      goBack,
      markPageReady,
      registerHydratedRoot,
      navigate,
      pathname,
      transition,
    }),
    [goBack, markPageReady, registerHydratedRoot, navigate, pathname, transition],
  );

  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user">
        <MotionContext value={value}>
          <GraphicsProvider>{children}</GraphicsProvider>
        </MotionContext>
      </MotionConfig>
    </LazyMotion>
  );
}

export function useAppMotion() {
  const value = useContext(MotionContext);
  if (!value) throw new Error("useAppMotion harus dipakai di dalam MotionProvider");
  return value;
}
