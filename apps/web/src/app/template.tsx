/**
 * S12 — route enter transition (motion-quality gap: navigation was a hard DOM
 * swap on all 71 routes; only first-paint component entrances animated).
 *
 * In the App Router, `template.tsx` (unlike `layout.tsx`) re-mounts when the
 * segment under it changes: this root one replays its fade from `/dashboard`
 * to `/journal`, not between two pages of one segment (`/journal/a` to
 * `/journal/b`, two pages of `(pedagogie)`), exactly like its framer version.
 *
 * Design decisions (invariant-safe):
 *   - OPACITY-ONLY (no transform/y). A `transform` on this wrapper would create
 *     a containing block for `position: fixed` descendants — risking the sticky
 *     CTA bars + portaled overlays. An opacity animation never creates one ; it
 *     gives the wrapper a stacking context only while it is in effect (the 180
 *     ms of the fade, no fill mode), then nothing: the page is at its own
 *     opacity. Zero layout cost, compositor-only.
 *   - CSS, not framer-motion: the framer version
 *     serialized `style="opacity:0"` into the server HTML and relied on a client
 *     animation to reach 1 ; with reduced motion it ran at duration 0, and in
 *     WebKit (Safari, every iPhone) that animation never wrote its end: the
 *     first page loaded stayed invisible (the real browser bench measured the
 *     formation entry at 0.3 % ink, 49 texts at opacity 0, the culprit this very
 *     wrapper with its inline `opacity:0`). Now the server writes no opacity at
 *     all, the fade is the `route-fade` keyframes of globals.css, and the global
 *     reduced-motion rule ends it at once. A server component, no 'use client':
 *     the tree and its attributes are the same on the server and every client.
 *   - CALM (180ms, the smooth ease): process-oriented posture §2 — no
 *     bouncy/gamified swoosh, just enough perceived liveliness to feel
 *     "vivante" on every move.
 *   - Layout-neutral wrapper: mirrors `#main-content`'s flex chain so the page
 *     `<main>` keeps the exact same flex parent it had before.
 */
export default function RouteTransition({ children }: { children: React.ReactNode }) {
  return <div className="route-fade flex min-h-full flex-1 flex-col">{children}</div>;
}
