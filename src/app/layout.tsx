import type { Metadata, Viewport } from "next";
import Script from "next/script";
import {
  getLatestAnnouncement,
  getNextEvent,
  getPublicMusicTracks,
  getSettings,
  hasDatabase,
} from "@/lib/data";
import { optionalRead } from "@/lib/data/read";
import { pushPublicKey } from "@/lib/push/vapid";
import {
  getHomeSeoDescription,
  getHomeSeoTitle,
  getSiteUrl,
  getSocialHandle,
  getSocialImageUrl,
  normalizeAdsenseClientId,
  normalizeAnalyticsId,
  normalizeVerificationCode,
  OG_CARD_PATH,
  socialImageAlt,
} from "@/lib/seo";
import { resolveThemePreset, themeBackgroundHex, themeCss } from "@/lib/theme";
import { getContentLabels, toDisplayLabel } from "@/lib/site-config";
import { ThemeScript } from "@/components/public/theme-script";
import { AppChromeProvider } from "@/components/public/app-chrome-provider";
import { MotionProvider } from "@/components/motion";
import { MusicProvider } from "@/components/public/music";
import { ServiceWorkerRegistrar } from "@/components/public/service-worker-registrar";
import { displayFont } from "./fonts";
import "./globals.css";
import "../components/motion/motion.css";

export async function generateViewport(): Promise<Viewport> {
  const settings = await getSettings();
  const background = themeBackgroundHex(settings.theme);
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: background.light },
      { media: "(prefers-color-scheme: dark)", color: background.dark },
    ],
  };
}

/** Metadata brand global; metadata per halaman dibangun oleh pusat src/lib/seo. */
export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();
  const siteName = settings.site_name;
  const title = getHomeSeoTitle(settings);
  const description = getHomeSeoDescription(settings);
  const siteUrl = getSiteUrl(settings);
  const image = getSocialImageUrl(settings) ?? OG_CARD_PATH;
  const images = [
    { url: new URL(image, siteUrl).toString(), alt: socialImageAlt(settings, title) },
  ];
  const adsenseClientId = normalizeAdsenseClientId(
    settings.google_adsense_client_id,
  );
  const googleVerification = normalizeVerificationCode(
    settings.google_site_verification,
  );
  const bingVerification = normalizeVerificationCode(
    settings.bing_site_verification,
  );
  return {
    metadataBase: new URL(siteUrl),
    applicationName: siteName,
    title: { default: title, template: `%s · ${siteName}` },
    description,
    authors: [{ name: siteName, url: siteUrl }],
    creator: siteName,
    publisher: siteName,
    category: settings.site_type,
    referrer: "strict-origin-when-cross-origin",
    formatDetection: { telephone: false, address: false, email: false },
    openGraph: {
      title,
      description,
      url: siteUrl,
      siteName,
      locale: settings.locale.replace("-", "_"),
      images,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      site: getSocialHandle(settings.social),
      title,
      description,
      images,
    },
    robots: {
      index: settings.seo_indexing_enabled,
      follow: settings.seo_indexing_enabled,
      googleBot: {
        index: settings.seo_indexing_enabled,
        follow: settings.seo_indexing_enabled,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    verification:
      googleVerification || bingVerification
        ? {
            google: googleVerification ?? undefined,
            other: bingVerification
              ? { "msvalidate.01": [bingVerification] }
              : undefined,
          }
        : undefined,
    icons: settings.favicon_url
      ? { icon: settings.favicon_url, apple: settings.favicon_url }
      : { icon: "/icon.svg", apple: "/icon.svg" },
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: siteName, statusBarStyle: "default" },
    other: adsenseClientId
      ? { "google-adsense-account": adsenseClientId }
      : undefined,
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, initialTracks, nextEvent, latestAnnouncement, pushKey] = await Promise.all([
    getSettings(),
    getPublicMusicTracks(),
    getNextEvent(),
    getLatestAnnouncement(),
    optionalRead("push-key", pushPublicKey, null),
  ]);
  const theme = themeCss(settings.theme);
  const labels = getContentLabels(settings);
  const analyticsId = normalizeAnalyticsId(settings.google_analytics_id);
  const adsenseClientId = normalizeAdsenseClientId(
    settings.google_adsense_client_id,
  );

  return (
    <html
      lang={settings.locale}
      data-theme-preset={resolveThemePreset(settings.theme)}
      className={`bg-bg ${displayFont.variable}`}
      suppressHydrationWarning
    >
      <body>
        <a href="#main-content" className="skip-link">
          Loncat ke konten utama
        </a>
        <ThemeScript />
        {theme && <style dangerouslySetInnerHTML={{ __html: theme }} />}
        <MotionProvider tabSlot={settings.nav_tab}>
          <MusicProvider
            siteName={settings.site_name}
            initialTracks={initialTracks}
          >
            <AppChromeProvider
              siteName={settings.site_name}
              logoUrl={settings.logo_url}
              tagline={settings.tagline}
              memberLabel={toDisplayLabel(labels.memberPlural, settings.locale)}
              tabSlot={settings.nav_tab}
              nextEvent={
                nextEvent && {
                  id: nextEvent.id,
                  title: nextEvent.title,
                  starts_at: nextEvent.starts_at,
                  ends_at: nextEvent.ends_at,
                  location: nextEvent.location,
                }
              }
              latestAnnouncement={latestAnnouncement}
              canSubscribePush={hasDatabase()}
              pushKey={pushKey}
            >
              {/* MotionPage mengatur masuk rute. SharedMorph menghubungkan
                  elemen bernama tanpa menganimasikan seluruh kerangka awal. */}
              {children}
            </AppChromeProvider>
          </MusicProvider>
        </MotionProvider>
        <ServiceWorkerRegistrar />

        {analyticsId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${analyticsId}`}
              strategy="afterInteractive"
            />
            <Script id="ga-init" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(analyticsId)});`}
            </Script>
          </>
        )}
        {adsenseClientId && settings.google_adsense_auto_ads && (
          <Script
            id="google-adsense"
            async
            crossOrigin="anonymous"
            strategy="afterInteractive"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClientId}`}
          />
        )}
      </body>
    </html>
  );
}
