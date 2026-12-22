import { isAdminProfileRoute } from "@/lib/constants";
import {
  getTopLevelAppTabIndex,
  normalizeAppPath,
  resolveAppRouteMotion,
  type AppTab,
} from "@/lib/navigation/app-routes";

export type RouteMotionKind =
  | "initial"
  | "tab-forward"
  | "tab-back"
  | "forward"
  | "back"
  | "present"
  | "dismiss"
  | "utility"
  | "fade"
  /** Isi berikutnya sudah digeser masuk oleh jari (antar-Pin), jadi rutenya diam. */
  | "swipe";

interface RouteDescriptor {
  level: number;
  parent?: string;
  presentation?: boolean;
  tabIndex?: number;
  utility?: boolean;
}

type TabHrefs = readonly Pick<AppTab, "href">[];

function describeRoute(pathname: string, tabs: TabHrefs): RouteDescriptor {
  const path = normalizeAppPath(pathname);
  const tabIndex = getTopLevelAppTabIndex(path, tabs);
  if (tabIndex >= 0) return { level: 0, tabIndex };

  if (isAdminProfileRoute(path)) {
    return {
      level: path.split("/").filter(Boolean).length,
      parent: "/profil",
      utility: true,
    };
  }

  const registered = resolveAppRouteMotion(path);
  if (registered) return registered;

  return { level: path.split("/").filter(Boolean).length };
}

/**
 * Satu kamus hubungan route untuk seluruh aplikasi. Komponen halaman tidak
 * menentukan arah/durasi sendiri; mereka hanya memakai hasil semantik ini.
 * `tabs` = bilah navigasi aktif, karena tab ke-4 dipilih admin.
 */
export function getRouteMotion(
  previousPathname: string,
  nextPathname: string,
  tabs: TabHrefs,
): RouteMotionKind {
  const previousPath = normalizeAppPath(previousPathname);
  const nextPath = normalizeAppPath(nextPathname);
  if (previousPath === nextPath) return "initial";

  const previous = describeRoute(previousPath, tabs);
  const next = describeRoute(nextPath, tabs);

  if (next.presentation) return "present";
  if (previous.presentation) return "dismiss";
  if (previous.utility && next.utility) return "utility";

  if (previous.tabIndex !== undefined && next.tabIndex !== undefined) {
    return next.tabIndex > previous.tabIndex ? "tab-forward" : "tab-back";
  }

  if (next.parent === previousPath) return "forward";
  if (previous.parent === nextPath) return "back";
  if (next.level > previous.level) return "forward";
  if (next.level < previous.level) return "back";

  return "fade";
}
