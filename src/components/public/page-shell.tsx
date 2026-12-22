import type { ReactNode } from "react";
import { MotionPage } from "@/components/motion";
import { cn } from "@/lib/utils/cn";
import {
  IslandRegistrar,
  type IslandRouteConfig,
} from "./dynamic-island";
import { pageMainClass } from "./page-main";
import { VisitorTracker } from "./visitor-tracker";

/**
 * Kerangka konten halaman aplikasi. Kapsul Atas + Tab Bar dirender satu kali
 * oleh AppChromeProvider; shell ini hanya mendaftarkan konfigurasi halaman.
 */
export function PageShell({
  header,
  hideTabBar,
  profileTabLabel,
  showNotificationPrompt,
  trackVisitor = true,
  bleed = false,
  children,
}: {
  header?: IslandRouteConfig;
  hideTabBar?: boolean;
  profileTabLabel?: "Profil" | "Admin";
  showNotificationPrompt?: boolean;
  trackVisitor?: boolean;
  /** Isi halaman sampai ke tepi layar, termasuk di balik kapsul dan bilah bawah. */
  bleed?: boolean;
  children: ReactNode;
}) {
  const tabBarVisible =
    hideTabBar === undefined ? undefined : !hideTabBar;
  const notificationPromptVisible =
    showNotificationPrompt ?? tabBarVisible;

  return (
    <div className="page-shell">
      <IslandRegistrar
        config={{
          ...(header ? { island: header } : {}),
          ...(tabBarVisible !== undefined
            ? { tabBarVisible }
            : {}),
          ...(notificationPromptVisible !== undefined
            ? { notificationPromptVisible }
            : {}),
          ...(profileTabLabel ? { profileTabLabel } : {}),
        }}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className={cn(pageMainClass({ hideTabBar, bleed }), "outline-hidden")}
      >
        <MotionPage>{children}</MotionPage>
      </main>

      {trackVisitor && <VisitorTracker />}
    </div>
  );
}
