import type { NextConfig } from 'next';
import bundleAnalyzer from '@next/bundle-analyzer';
import { withSentryConfig } from '@sentry/nextjs/config';

/**
 * Session W Voie A2 — `@next/bundle-analyzer` wire. No-op unless
 * `ANALYZE=true` is set (so prod builds + CI stay silent). To inspect bundle
 * splits locally :
 *   `ANALYZE=true pnpm --filter @fxmily/web build`
 * → produces `apps/web/.next/analyze/{client,nodejs,edge}.html` (open them in
 * a browser). Used to measure framer-motion / Recharts / Sentry chunk sizes
 * before pushing perf hardening work to V2 hot paths.
 */
const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

/**
 * Security headers — defense in depth on top of Caddy's HSTS / TLS termination.
 *
 * The CSP shipped here is intentionally a "good baseline" rather than a
 * nonce-based strict CSP. A strict CSP with nonces requires generating a fresh
 * nonce per request inside `proxy.ts` and threading it through layouts via
 * `headers()` — that refactor is scoped for the J10 production hardening pass.
 *
 * Until then, we accept `'unsafe-inline'` in `script-src` / `style-src` so
 * Next.js's framework runtime and Tailwind's injected styles work, and ban
 * everything else (frames, plugin objects, base hijacking, mixed content).
 */
function buildContentSecurityPolicy(isProd: boolean): string {
  // `'unsafe-eval'` — REQUIRED (prod + dev) by the avatar picker, which converts
  // iPhone HEIC photos to JPEG on-device with libheif compiled to WebAssembly
  // (`heic-to/csp`, lazy-loaded only when a HEIC is actually picked). Its
  // Emscripten glue instantiates the module via `new Function(...)`, so
  // `'wasm-unsafe-eval'` (WASM-only) is NOT enough — runtime-proven in a real
  // Chromium (both directives tested: `'wasm-unsafe-eval'` → CSP blocks the
  // `new Function` call; `'unsafe-eval'` → converts a real HEIC 600×450 with 0
  // violations). The marginal XSS risk over the pre-existing `'unsafe-inline'`
  // (already in this baseline) is negligible: an injection that can run inline
  // script does not need eval. The tighter long-term options (scope this to
  // `/account/photo` + `/onboarding/photo`, or move HEIC decode server-side —
  // no CSP cost there) belong to the planned J10 nonce/strict-CSP refactor.
  const scriptSrc = "'self' 'unsafe-inline' 'unsafe-eval'";

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    // `worker-src` — REQUIRED: the `heic-to/csp` build runs libheif inside a Web
    // Worker it spawns from a `blob:` URL (`new Worker(URL.createObjectURL(...))`),
    // so `blob:` is mandatory or HEIC conversion is blocked (runtime-proven: drop
    // it and the worker creation throws a CSP violation). `'self'` MUST stay: the
    // PWA service worker (`/sw.js`) is same-origin and previously relied on the
    // `default-src 'self'` fallback — naming `worker-src` explicitly overrides
    // that fallback, so dropping `'self'` here would silently break the SW.
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    // J10 — Sentry ingest. The browser SDK POSTs envelope payloads to the
    // DSN host. We accept any sentry.io subdomain (cluster + region tags
    // appear in the public DSN).
    "connect-src 'self' https://*.sentry.io",
    // Réunion hub (séances) — the only third-party frame is the official Vimeo
    // privacy player embedding the séance replays. Restricted to that exact host
    // (paired with the `buildVimeoEmbedUrl` https://player.vimeo.com allowlist).
    // `frame-ancestors 'none'` + `X-Frame-Options: DENY` stay — Fxmily itself is
    // still un-frameable (anti-clickjacking unchanged).
    'frame-src https://player.vimeo.com',
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(isProd ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

const isProd = process.env.NODE_ENV === 'production';

const securityHeaders = [
  { key: 'Content-Security-Policy', value: buildContentSecurityPolicy(isProd) },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  // HSTS — prod only (otherwise it breaks local HTTP).
  ...(isProd
    ? [
        {
          key: 'Strict-Transport-Security',
          value: 'max-age=63072000; includeSubDomains; preload',
        },
      ]
    : []),
];

const nextConfig: NextConfig = {
  // J10 — Docker production build. `output: 'standalone'` produces a self-
  // contained `.next/standalone/` directory with a minimal `node_modules/`
  // (only deps actually traced by the build), shrinking the prod image
  // from ~1.5 GB → ~250 MB and avoiding the need to copy `pnpm-lock.yaml`
  // into the runtime layer (no install step at boot).
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: true,
  // Next 16.3+ writes a managed block into AGENTS.md / CLAUDE.md when `next dev`
  // detects a coding agent. This repo keeps those files hand-written, so the
  // dev server must never rewrite them.
  agentRules: false,
  // `sharp` (MT5-proof normalisation, `lib/uploads/normalize-image.ts`) is a
  // native module: since 0.33 it loads its platform binary via a DYNAMIC
  // `require('@img/sharp-<platform>')` that the webpack/NFT static analysis
  // cannot follow. Declaring it external stops Next from trying to bundle it
  // and forces a plain Node `require` at runtime, resolved from `node_modules`.
  // Paired with the Dockerfile.prod runner step that installs the linux/x64
  // binary INTO the standalone output — the static file tracer misses the
  // dynamic `@img/*` require, so without that step `import sharp` throws at
  // module load and every /api/uploads request 500s (incl. GET, since the
  // whole route module fails to evaluate). See ops/docker/Dockerfile.prod.
  serverExternalPackages: ['sharp'],
  // V2.3 post-ship perf hardening — explicit per-package tree-shaking for
  // `lucide-react`. 111+ files across the codebase do `import { X, Y, Z }
  // from 'lucide-react'`. While Next 16 + modern bundlers tree-shake named
  // imports by default, the lucide-react barrel `index.js` interacts in
  // non-obvious ways with the Sentry `withSentryConfig` wrap (which modifies
  // the module graph) — making the optim implicit risk leaking into the
  // shared client chunk. Flagging it explicitly via `optimizePackageImports`
  // guarantees per-icon import resolution at build time. Estimated gain:
  // 10-30 KB gzipped on First Load JS shared chunk. Validate via
  // `ANALYZE=true pnpm --filter @fxmily/web build` before/after — compare
  // `lucide-react*` chunk sizes in `.next/analyze/client.html`.
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  images: {
    remotePatterns: [],
  },
  // Natural-URL redirects (runtime finding 2026-07-08): members who trim the
  // URL bar or follow an old link hit a bare 404 on the two rubriques whose
  // canonical pages live one segment away. Temporary (307) on purpose — the
  // canonical URLs may still evolve; the auth proxy runs after the redirect,
  // so unauthenticated hits still land on /login with the RIGHT callbackUrl.
  async redirects() {
    return [
      { source: '/pre-trade', destination: '/pre-trade/new', permanent: false },
      { source: '/trajectoire', destination: '/progression', permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      // J9 — Service Worker headers. The SW lives at `/sw.js` (public/sw.js).
      // - `Content-Type: application/javascript` is mandatory; some hosts
      //   default to `text/html` for unknown files which breaks registration.
      // - `Cache-Control: no-cache` forces the browser to revalidate the SW
      //   on every navigation. Combined with `updateViaCache: 'none'` in the
      //   client `register()` call, this guarantees push handler updates
      //   propagate within one tab reload — critical for incident response.
      // - `Service-Worker-Allowed: /` would only matter if we placed the
      //   script at a sub-path with a desired wider scope; with `public/sw.js`
      //   serving at `/sw.js` and `register({ scope: '/' })` matching, no
      //   header override is needed.
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        ],
      },
    ];
  },
};

/**
 * Sentry plugin wrap (J10) — uploads source maps + tunnels Sentry traffic
 * through the same origin so an ad-blocker doesn't drop reports.
 *
 * The plugin is a no-op when `SENTRY_AUTH_TOKEN` / `SENTRY_DSN` are absent
 * (local dev), so the wrap is safe to ship unconditionally.
 */
export default withSentryConfig(withBundleAnalyzer(nextConfig), {
  // Filled from `.env` / CI secrets — `org` and `project` slugs from the
  // Sentry project settings page.
  org: process.env.SENTRY_ORG ?? 'fxmily',
  project: process.env.SENTRY_PROJECT ?? 'fxmily-web',
  ...(process.env.SENTRY_AUTH_TOKEN ? { authToken: process.env.SENTRY_AUTH_TOKEN } : {}),
  // Source-map handling :
  silent: !process.env.CI, // suppress non-CI noise locally
  widenClientFileUpload: true,
  sourcemaps: {
    // Hide the source maps from the user (the upload step still ships them
    // to Sentry; only the public chunks are stripped client-side).
    deleteSourcemapsAfterUpload: true,
  },
  // @sentry/nextjs v10 deprecated the top-level `disableLogger` in favour of
  // the granular `webpack.treeshake` options. `removeDebugLogging` strips the
  // SDK's debug `logger.*` calls from the production bundle — same effect as
  // the old flag, current (non-deprecated) API, so the build stops emitting
  // the deprecation warning.
  webpack: {
    treeshake: {
      removeDebugLogging: true,
    },
  },
  // Tunnel `/monitoring` → Sentry ingest. Same-origin requests are not
  // blocked by privacy extensions / corporate firewalls.
  tunnelRoute: '/monitoring',
  // Don't fail the build if upload errors out (CI may have a flaky Sentry
  // gateway window).
  errorHandler: (err: Error) => {
    console.warn('[sentry] source maps upload failed (non-fatal):', err.message);
  },
});
