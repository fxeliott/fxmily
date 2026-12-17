/**
 * Sentry server-side init (Node.js runtime).
 *
 * Loaded at module-eval from `instrumentation.ts → register()` when
 * `NEXT_RUNTIME === 'nodejs'`. Same DSN as the client (single Sentry project)
 * but no replay / no client-only integrations.
 */
import * as Sentry from '@sentry/nextjs';

import { scrubPrismaBreadcrumb, scrubPrismaErrors } from './src/lib/observability/prisma-scrub';
import { hashUserId } from './src/lib/observability/user-scrub';
import {
  scrubRequestHeaders,
  stripSensitiveQueryParams,
  stripSensitiveUrlParams,
} from './src/lib/observability/url-scrub';

const dsn = process.env.SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    tracesSampleRate: 0.1,
    enableLogs: false,
    // Critical for Fxmily's audit posture : never include the request body
    // in the event payload. The audit log row IS the canonical record;
    // Sentry only carries the stack + breadcrumbs.
    sendDefaultPii: false,
    // 9c-G2b: a breadcrumb that carries a Prisma error is rewritten before it is kept, for a
    // transaction carries the breadcrumbs too, and beforeSend never sees a transaction.
    beforeBreadcrumb: (breadcrumb) => scrubPrismaBreadcrumb(breadcrumb),
    async beforeSend(event, hint) {
      // 9c-G2b: a Prisma error keeps its type and code, whatever path brought it here (a report, a
      // relay, a try forgotten, onRequestError of instrumentation.ts).
      scrubPrismaErrors(event, hint);
      if (event.request) {
        delete event.request.cookies;
        // Body of a request can contain trade screenshots / check-in fields —
        // never let it leave the server-only audit boundary.
        delete event.request.data;
        // J10 Phase G — security-auditor T4.13 : auth flows like
        // `/api/auth/callback/email?token=...` can carry magic-link or
        // verification tokens in the query string. Strip them before any
        // event leaves the process.
        if (typeof event.request.query_string === 'string') {
          event.request.query_string = stripSensitiveQueryParams(event.request.query_string);
        }
        if (typeof event.request.url === 'string') {
          event.request.url = stripSensitiveUrlParams(event.request.url);
        }
      }
      if (event.user) {
        delete event.user.ip_address;
        delete event.user.email;
        // Session W Voie A2 — pseudonymise the userId cuid (SHA-256 hex first
        // 16 chars). Preserves Sentry "events grouped by user" while breaking
        // the raw-cuid leak (RGPD §16 + SPEC §16 PII minimisation). Returns
        // null on empty/invalid input → fallback to '[Filtered]' so Sentry
        // never sees a raw cuid even on guard miss.
        if (event.user.id !== undefined && event.user.id !== null) {
          const hashed = await hashUserId(String(event.user.id));
          event.user.id = hashed ?? '[Filtered]';
        }
      }
      return scrubRequestHeaders(event);
    },
    // Transactions never pass through beforeSend: the same header rule for them.
    beforeSendTransaction: (event) => scrubRequestHeaders(event),
  });
}
