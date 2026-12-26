import path from "node:path";
import type { NextConfig } from "next";

// Baseline security headers on every route (security audit M1). The CSP
// here only covers directives that can't break anything the app loads —
// framing (clickjacking on transfer/withdrawal/admin pages), <base> and
// plugins. A full script-src/style-src policy needs nonces (the inline
// theme script in app/layout.tsx) and should be rolled out as
// Content-Security-Policy-Report-Only first.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  {
    key: "Strict-Transport-Security",
    // No includeSubDomains/preload: those commit every subdomain of the
    // production domain to HTTPS, which is a decision for whoever owns the
    // DNS zone, not this app.
    value: "max-age=63072000",
  },
];

// The full policy, observed before enforced (security audit SEC-08): sent
// as Content-Security-Policy-Report-Only, so it never blocks anything — the
// browser reports what it would have blocked to /api/csp-report, logged on
// Vercel. Once the reports are clean, it can move to the enforced header
// above. 'unsafe-inline' scripts stay allowed until nonces are in place (the
// inline theme/PWA scripts in app/layout.tsx); everything else names its
// sources: the Supabase project (images, storage) and the video players
// lessons embed (lib/video-embed.ts). Production only — the dev server's
// own tooling would only add noise.
const supabaseOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
  } catch {
    return "https://*.supabase.co";
  }
})();

const reportOnlyCsp = [
  "default-src 'self'",
  // Meta's pixel library, loaded only after consent
  // (components/marketing/marketing-consent.tsx).
  "script-src 'self' 'unsafe-inline' https://connect.facebook.net https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabaseOrigin} https://www.facebook.com https://i.ytimg.com`,
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseOrigin} https://www.facebook.com https://connect.facebook.net https://challenges.cloudflare.com`,
  `media-src 'self' ${supabaseOrigin}`,
  "frame-src https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://drive.google.com https://docs.google.com https://iframe.mediadelivery.net https://player.mediadelivery.net https://challenges.cloudflare.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "report-uri /api/csp-report",
].join("; ");

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Image uploads (course thumbnails, reward pictures) go through
      // Server Actions, limited to 1 MB by default. The upload forms shrink
      // images in the browser first (lib/resize-image.ts); this is the
      // safety net, kept under Vercel's own 4.5 MB request limit.
      bodySizeLimit: "4mb",
    },
  },
  // The level certificate (app/dashboard/levels/[levelCode]/certificate)
  // draws the logo and its fonts from disk: neither is bundled with server
  // functions unless asked.
  outputFileTracingIncludes: {
    "/dashboard/levels/*/certificate": [
      "./public/logo-horizontal.png",
      "./src/assets/fonts/*.ttf",
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers:
          process.env.NODE_ENV === "production"
            ? [
                ...securityHeaders,
                {
                  key: "Content-Security-Policy-Report-Only",
                  value: reportOnlyCsp,
                },
              ]
            : securityHeaders,
      },
      // The service worker (public/sw.js) must never be served from a cache,
      // or a fix to it wouldn't reach installed apps (Next.js PWA guide).
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; script-src 'self'",
          },
        ],
      },
    ];
  },
  turbopack: {
    root: path.join(__dirname),
  },
  // Dev-only: lets this machine's LAN IP load HMR/CSS/JS dev resources —
  // without it, Next.js blocks cross-origin dev requests by default and the
  // page renders as bare, unstyled HTML when opened from another device
  // (e.g. http://192.168.1.69:3000 instead of http://localhost:3000).
  allowedDevOrigins: ["192.168.1.69"],
};

export default nextConfig;
