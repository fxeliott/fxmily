import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import localFont from 'next/font/local';
import { GeistSans } from 'geist/font/sans';
import { Suspense } from 'react';
import { auth, signOut } from '@/auth';
import { MicroObjectivePillSlot } from '@/components/coaching/micro-objective-pill';
import { RankFooterSlot } from '@/components/leaderboard/rank-footer-slot';
import { CookieBanner } from '@/components/legal/cookie-banner';
import { showsCookieBanner } from '@/lib/legal/cookie-banner-visibility';
import { LegalFooter } from '@/components/legal/legal-footer';
import { MotionProvider } from '@/components/motion-provider';
import { RouteFocusAnnouncer } from '@/components/route-focus-announcer';
import { ThemeProvider } from '@/components/theme-provider';
import { AppShell } from '@/components/nav/app-shell';
import { formationDeLaCoque, masquesDeLaCoque } from '@/components/pedagogie/formation-nav';
import { LogExpressFab } from '@/components/track/log-express-fab';
import { TooltipProvider } from '@/components/ui/tooltip';
import { getSessionAvatar } from '@/lib/avatar/read-url';
import { env } from '@/lib/env';
import './globals.css';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin'],
  display: 'swap',
});

// Signature typographique : Clash Display (Indian Type Foundry, licence ITF FFL
// — cf. src/fonts/ClashDisplay-LICENSE-FFL.txt). Fichiers woff2 officiels
// Fontshare utilisés tels quels (la licence interdit la conversion de format).
// Trois graisses (Medium 500 + Semibold 600 + Bold 700) : la face display ne
// sert qu'aux titres/hero/KPI, le corps de texte reste sur Inter/Geist. Le
// Medium est la graisse par défaut des gros titres (tour 16) : en dark mode
// l'halation fait percevoir une graisse un cran au-dessus, un 500 se lit
// comme un 600 — impact préservé, pavés illisibles éliminés.
// `adjustFontFallback` calibre la métrique du fallback système pour tuer le CLS
// pendant le swap ; `--font-display-face` est la variable consommée par
// `--font-display` dans globals.css.
const clashDisplay = localFont({
  variable: '--font-display-face',
  display: 'swap',
  adjustFontFallback: 'Arial',
  fallback: ['Geist', 'Inter', 'system-ui', 'sans-serif'],
  src: [
    {
      path: '../fonts/ClashDisplay-Medium.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: '../fonts/ClashDisplay-Semibold.woff2',
      weight: '600',
      style: 'normal',
    },
    {
      path: '../fonts/ClashDisplay-Bold.woff2',
      weight: '700',
      style: 'normal',
    },
  ],
});

export const metadata: Metadata = {
  // Base de toute URL absolue de métadonnée (og:image, twitter:image, canonical,
  // alternates). Sans elle, Next retombe sur `http://localhost:3000` : mesuré en
  // production le 2026-08-05, le HTML servi de `/`, `/login` et `/rejoindre`
  // annonçait `<meta property="og:image" content="http://localhost:3000/...">`.
  // L'image elle-même répond pourtant 200 en `image/png` — seule la BASE était
  // fausse. Conséquence : aucune vignette quand un lien est partagé dans un
  // groupe ou envoyé à un prospect, et la seule référence `http://` non
  // sécurisée du document.
  //
  // Source unique de vérité : `env.AUTH_URL`, déjà validé par Zod et contraint
  // en HTTPS en production (`lib/env.ts`) — c'est la même origine que celle dont
  // dépendent la garde same-origin de l'export RGPD et les URL des e-mails.
  // Ne PAS écrire l'adresse en dur ici : une seconde copie dériverait.
  //
  // Lecture au chargement du module, donc dans le PROCESS QUI SERT — pas au
  // build. C'est ce qui compte : `ops/docker/Dockerfile.prod` construit l'image
  // avec `AUTH_URL=https://build.fxmily.invalid` et n'injecte les vraies valeurs
  // qu'au runtime via `env_file`. Toutes les pages de l'app sont `ƒ`
  // (server-rendered on demand), elles lisent donc la bonne valeur. Les rares
  // routes `○` prérendues au build (`/offline`, les icônes) figent le
  // placeholder — sans effet : elles ne se partagent pas, et `sitemap.ts` comme
  // `robots.ts` n'émettent aucune URL absolue.
  metadataBase: new URL(env.AUTH_URL),
  title: {
    default: 'Fxmily',
    template: '%s · Fxmily',
  },
  description:
    'Suivi comportemental des membres de la formation de trading Fxmily : journal, check-ins, scoring, coaching.',
  applicationName: 'Fxmily',
  authors: [{ name: 'Fxmily' }],
  generator: 'Next.js',
  referrer: 'origin-when-cross-origin',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/logo.png', type: 'image/png' },
    ],
    apple: '/logo.png',
  },
  manifest: '/manifest.webmanifest',
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  // Light + dark : la couleur de chrome UA/PWA suit la préférence OS (le thème
  // in-app est piloté par le toggle next-themes, dark par défaut).
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#07090f' },
    { media: '(prefers-color-scheme: light)', color: '#f1f3f7' },
  ],
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'dark light',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Session lue UNE fois ici pour piloter l'AppShell (nav globale). L'appel à
  // auth() rend le layout dynamique — acceptable pour une app privée (cohorte
  // fermée, robots noindex). L'AppShell se retire de lui-même sur les routes
  // publiques / hors session (il rend alors uniquement `children`).
  const session = await auth();
  // Avatar for the nav-shell chip (desktop column + the Menu of the phone), resolvable
  // for ANY authenticated user — member OR admin — so the face shows next to the
  // first name immediately, independent of the nightly leaderboard snapshot.
  // `getSessionAvatar` is React.cache()-wrapped, so this is a single PK lookup
  // shared with any other server surface that reads it in the same render.
  const shellAvatar = session?.user?.id ? await getSessionAvatar(session.user.id) : null;
  const sessionLite = session?.user
    ? {
        name: session.user.name?.trim() || session.user.email?.split('@')[0] || 'Membre',
        email: session.user.email ?? '',
        isAdmin: session.user.role === 'admin',
        avatarUrl: shellAvatar?.url ?? null,
        firstName:
          shellAvatar?.firstName ||
          session.user.name?.trim() ||
          session.user.email?.split('@')[0] ||
          'Membre',
      }
    : null;

  // Phase 06, decision 3 (L3-bis, MAJEUR 4) and B3 : the formation tab and its block exist only when
  // the one access rule permits it ; for anyone else, the shell is unchanged. The decision lives in
  // formationDeLaCoque(), which asks that rule alone with the session read above, never a second
  // auth() (P7). For a member it reads the base : the switch row, then his facts once the formation
  // left `fermee` ; the block streams in its own Suspense and never delays the shell.
  const formation = await formationDeLaCoque(session);

  async function handleSignOut() {
    'use server';
    await signOut({ redirectTo: '/login' });
  }

  return (
    <html
      lang="fr"
      // next-themes écrit la classe .dark/.light côté client avant le paint →
      // le SSR (sans classe) diffère : suppressHydrationWarning est obligatoire.
      suppressHydrationWarning
      className={`${GeistSans.variable} ${inter.variable} ${jetbrainsMono.variable} ${clashDisplay.variable} h-full antialiased`}
    >
      <body className="bg-background text-foreground flex min-h-full flex-col font-sans">
        <ThemeProvider>
          {/*
          Skip-link (J10 Phase I — a11y H1 / WCAG 2.4.1 Bypass Blocks). Hidden
          off-screen until focused via Tab from page-load ; clicking it jumps
          straight to the main content, bypassing the global header/footer.
          `tabindex="-1"` on the target lets the link focus a non-interactive
          container without making it tab-stoppable in the regular flow.
          Named for the sheet: under an open Menu of the phone the page it targets is hidden, and so is this link
          (it would show over the Menu and lead nowhere).
        */}
          <a
            href="#main-content"
            data-slot="evitement"
            className="absolute top-2 left-2 z-50 -translate-y-16 rounded-md bg-[var(--acc-btn)] px-3 py-2 text-[12px] font-semibold text-[var(--acc-fg)] shadow-[var(--sh-toast)] transition-transform focus:translate-y-0"
          >
            Aller au contenu principal
          </a>
          {/*
          App-wide ambient backplate (§245 "prend tout l'écran, jamais coincé
          au milieu"). A single fixed `z-index:-1` deep-space mesh painted behind
          ALL content so no route ever shows a flat letterbox gutter on large /
          ultra-wide screens. Pages that own an opaque-bg `<main>` + a hero
          ambient (dashboard, library, login, reflect…) fully cover it → no
          double aurora; transparent-`<main>` pages (forms, journal, admin)
          reveal it through their gutters. Full rationale: `.app-ambient` in
          globals.css. Decorative → aria-hidden, pointer-events:none.
        */}
          <div className="app-ambient" aria-hidden="true" />
          <TooltipProvider>
            <MotionProvider>
              <AppShell
                session={sessionLite}
                signOutAction={handleSignOut}
                formation={formation}
                // Tour 10 — micro-objectif ouvert épinglé dans le chrome (membres
                // uniquement : l'admin n'a pas de boucle de coaching). Suspense
                // fallback null : le shell flush sans attendre la requête ; la
                // requête est React.cache()-ée avec /dashboard et /objectifs.
                pill={
                  session?.user?.id && session.user.role !== 'admin' ? (
                    <Suspense fallback={null}>
                      <MicroObjectivePillSlot userId={session.user.id} />
                    </Suspense>
                  ) : null
                }
                // Classement du membre (avatar + rang) épinglé dans le chrome,
                // sous le micro-objectif. Membres uniquement (l'admin n'est pas
                // classé). Suspense null : le shell flush sans attendre ; la
                // requête est React.cache()-ée avec /dashboard et /classement.
                rankSlot={
                  session?.user?.id && session.user.role !== 'admin' ? (
                    <Suspense fallback={null}>
                      <RankFooterSlot userId={session.user.id} />
                    </Suspense>
                  ) : null
                }
              >
                <div id="main-content" tabIndex={-1} className="flex min-h-full flex-1 flex-col">
                  {/* S15 #23 — SPA focus reset + sr-only route announcement. Mounted
                    here (persists across navigations) so usePathname changes are
                    observed without remounting. */}
                  <RouteFocusAnnouncer />
                  {children}
                </div>
              </AppShell>
            </MotionProvider>
            <LogExpressFab masquesEnPlus={masquesDeLaCoque(formation)} />
            <LegalFooter />
          </TooltipProvider>
          {/*
            Visiteurs uniquement — mesuré, pas préféré. Hit-test au centre réel,
            build déployé, 375×667, session ouverte, scrollY=0 : la bannière
            (`fixed`, 445..531) recouvrait l'action principale de `/dashboard`
            (`hero-next-action` → /checkin/evening, 483..568) et une carte-lien
            de `/journal` (402..597). Contrôle négatif : la même page avec la
            bannière déjà fermée rend le CTA libre — c'est donc bien elle.

            La variable n'est pas sa hauteur, c'est l'ancrage du slot partagé :
            `bottom: calc(safe-area + 8.5rem)` = 136 px, soit un bord bas à 531
            pour un centre de CTA à 525,5. Tout locataire de ce slot haut de
            plus de 6 px échoue le hit-test — d'où l'inutilité de le rétrécir
            (mesuré : la version compacte fait passer de 1 à 2 cibles
            recouvertes, le coller au-dessus de la nav à 3). Sortir du flux le
            rejette à 7222 px dans un document de 7412, donc invisible ; et
            l'insérer en tête du flux donne 0 recouvrement mais un CLS mesuré à
            0,1484 — au-delà du seuil « good » de 0,1 (repère Google : ce dépôt
            ne l'impose par aucun garde). Ce chiffre vaut pour un îlot monté
            CÔTÉ CLIENT, absent du HTML serveur, donc décalant tout de 99 px ;
            un rendu serveur + script pré-paint (le motif de next-themes, que
            la CSP autorise déjà) coûterait 0 — piste ouverte, non prise ici.

            Ce que ce geste ferme, et rien de plus : le recouvrement PAR LA
            BANNIÈRE. Deux autres locataires du même slot restent montés sur
            `/dashboard` (`<A2HSHint>`, `<IOSInstallHint>`) et recouvrent pareil
            — vérifié en reproduisant leur géométrie exacte (461..531). Leur
            défaut PRÉEXISTE : `globals.css` ne les masquait que tant que la
            bannière était là, donc il apparaissait dès qu'on la fermait. Le
            retrait de la bannière l'avance, il ne le crée pas, et ne le ferme
            pas non plus.

            Ce que ça ne coûte pas : l'information. Le parcours d'un membre
            invité ne passe ni par `/` ni par `/login` (le courriel pointe sur
            `/onboarding/welcome`, puis `signIn()` l'amène directement sur
            `/onboarding/photo`) — mais il ne peut pas s'inscrire sans cocher
            `consentRgpd`, case obligatoire et non pré-cochée qui lie la
            politique de confidentialité et les CGU. C'est une acceptation
            tracée, pas un simple affichage. Ensuite `<LegalFooter>` rend
            « Confidentialité » sur chacune de ses pages. SPEC §9.1 (RGPD/CNIL,
            SPEC.md:491) : cookies strictement nécessaires en V1, donc aucun
            bandeau bloquant obligatoire — l'info-banner y est décrit comme
            permis, jamais comme dû.
          */}
          {showsCookieBanner(sessionLite) ? <CookieBanner /> : null}
        </ThemeProvider>
      </body>
    </html>
  );
}
