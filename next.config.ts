import type { NextConfig } from "next";
import type { RemotePattern } from "next/dist/shared/lib/image-config";

/**
 * Allowlist `next/image` diturunkan langsung dari proyek Supabase yang aktif
 * (hanya bucket publik `/storage/v1/object/public/**` tanpa query/redirect),
 * sehingga proyek `*.supabase.co` milik pihak luar tidak dapat meminjam
 * endpoint `/_next/image` sebagai open proxy gambar atau membocorkan IP origin.
 */
function supabaseRemotePatterns(): RemotePattern[] {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  if (!raw || /your[-_]|YOUR-PROJECT-REF/i.test(raw)) return [];
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return [];
    const protocol = url.protocol.slice(0, -1) as "https" | "http";
    return [
      {
        protocol,
        hostname: url.hostname,
        ...(url.port ? { port: url.port } : {}),
        pathname: "/storage/v1/object/public/**",
        search: "",
      },
    ];
  } catch {
    return [];
  }
}

function supabaseConnectOrigins(): string[] {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  if (!raw || /your[-_]|YOUR-PROJECT-REF/i.test(raw)) return [];
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return [];
    const origins = [url.origin];
    // Endpoint TUS Supabase berada di subdomain `.storage.supabase.*`.
    if (
      /\.supabase\.(?:co|in|red)$/i.test(url.hostname) &&
      !url.hostname.includes(".storage.supabase.")
    ) {
      const storageUrl = new URL(url.origin);
      storageUrl.hostname = url.hostname.replace(
        ".supabase.",
        ".storage.supabase.",
      );
      origins.push(storageUrl.origin);
    }
    return origins;
  } catch {
    return [];
  }
}

function buildContentSecurityPolicy(): string {
  const isDev = process.env.NODE_ENV !== "production";
  const connectSources = [
    "'self'",
    ...supabaseConnectOrigins(),
    "https://www.google-analytics.com",
    "https://region1.google-analytics.com",
    "https://pagead2.googlesyndication.com",
    "https://googleads.g.doubleclick.net",
  ];
  const scriptSources = [
    "'self'",
    "'unsafe-inline'",
    "'wasm-unsafe-eval'",
    ...(isDev ? ["'unsafe-eval'"] : []),
    "https://www.googletagmanager.com",
    "https://pagead2.googlesyndication.com",
    "https://fundingchoicesmessages.google.com",
  ];
  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "font-src 'self' data:",
    "worker-src 'self' blob:",
    `connect-src ${connectSources.join(" ")}`,
    "frame-src 'self' https://googleads.g.doubleclick.net https://tpc.googlesyndication.com",
    "base-uri 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "form-action 'self'",
  ].join("; ");
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  reactCompiler: true,
  typedRoutes: true,
  // Izinkan dev client & HMR saat dibuka lewat 127.0.0.1 atau port preview Codespaces.
  allowedDevOrigins: ["127.0.0.1", "**.app.github.dev", "**.githubpreview.dev"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
          {
            key: "Content-Security-Policy",
            value: buildContentSecurityPolicy(),
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value:
              "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
          },
        ],
      },
      {
        // Service worker harus selalu segar dan berlaku di seluruh origin.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/mahasiswa", destination: "/anggota", permanent: true },
      { source: "/dashboard", destination: "/profil", permanent: false },
      {
        source: "/dashboard/ringkasan",
        destination: "/profil",
        permanent: false,
      },
      {
        source: "/dashboard/:path*",
        destination: "/profil/:path*",
        permanent: false,
      },
      {
        source: "/profil/ringkasan",
        destination: "/profil",
        permanent: false,
      },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
    // Pada DPR 2,75, avatar 48px dan kartu 114px / 173px membutuhkan
    // 132px, 314px, dan 476px. Pertahankan juga lebar bawaan untuk URL lama.
    imageSizes: [32, 48, 64, 96, 128, 160, 256, 320, 384, 480, 560],
    // Nama objek storage bersifat unik/immutable. Pertahankan hasil optimasi
    // Next Image agar cold request hero dan kartu tidak berulang tiap 4 jam.
    minimumCacheTTL: 31_536_000,
    maximumRedirects: 0,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'none'; frame-src 'none'; sandbox;",
    remotePatterns: supabaseRemotePatterns(),
  },
  experimental: {
    // Native Rust port dari React Compiler di dalam Turbopack (tanpa Babel).
    turbopackRustReactCompiler: true,
    optimizePackageImports: ["lucide-react", "motion", "motion/react"],
    // Seluruh aset gambar, video, dan audio kini dikirim browser langsung ke
    // Supabase Storage (signed URL / TUS) dan Server Action hanya menerima teks
    // + tiket JWT. Batas 2 MB mencegah DoS memori pra-autentikasi dan tetap
    // aman di bawah batas fungsi Vercel (4,5 MB); dicek `npm run check:media-formats`.
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;
