'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useId, useSyncExternalStore } from 'react';

import { cn } from '@/lib/utils';

/**
 * Détection de hydratation sans `setState` dans un effet (interdit par la règle
 * eslint `react-hooks/set-state-in-effect`). `useSyncExternalStore` renvoie le
 * snapshot serveur (false) au SSR ET au 1er rendu d'hydratation, puis le
 * snapshot client (true) — exactement le comportement d'un mount-guard.
 */
const noopSubscribe = () => () => {};
function useMounted(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/**
 * ThemeToggle — bascule clair / sombre (next-themes) : le bouton fixe coin
 * haut-droit des surfaces publiques (splash / login / onboarding / legal), où
 * l'AppShell ne rend aucun chrome. Dans l'app, le choix se fait par
 * `ThemeSegments` (colonne et page Menu).
 *
 * Guard hydratation : next-themes ne connaît le thème résolu qu'après le mount
 * (le SSR ne sait pas ce que le localStorage contient). On rend un placeholder
 * de mêmes dimensions tant que `mounted` est faux → zéro mismatch, zéro CLS.
 * Les deux icônes sont montées et croisées en opacité/rotation (compositor-only,
 * respecte prefers-reduced-motion via le filet global transition-duration).
 */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();

  const isDark = resolvedTheme === 'dark';
  const next = isDark ? 'light' : 'dark';
  const label = isDark ? 'Passer en mode clair' : 'Passer en mode sombre';

  return (
    <button
      type="button"
      onClick={() => mounted && setTheme(next)}
      aria-label={mounted ? label : 'Changer de thème'}
      title={mounted ? label : 'Changer de thème'}
      className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-40 grid h-10 w-10 place-items-center rounded-full border border-[var(--b-default)] bg-[var(--bg-2)]/80 text-[var(--t-2)] shadow-[var(--sh-card)] backdrop-blur-md backdrop-saturate-150 transition-[color,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-[var(--b-acc)] hover:text-[var(--acc-hi)] hover:shadow-[var(--acc-glow)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--acc)]"
    >
      <ToggleIcons mounted={mounted} isDark={isDark} />
    </button>
  );
}

/** The three appearances, in the order of the control ; the values are those of next-themes. */
const APPARENCES = [
  { valeur: 'light', nom: 'Clair' },
  { valeur: 'dark', nom: 'Sombre' },
  { valeur: 'system', nom: 'Auto' },
] as const;

/**
 * ThemeSegments — l'apparence en trois segments (A16, la maquette retenue) : clair, sombre,
 * ou celle de l'appareil (« Auto », un choix du membre, jamais le défaut : sans choix, l'app reste sombre).
 *
 * De vrais boutons radio dans leurs étiquettes : le clavier (flèches, Tab) et les lecteurs d'écran sont ceux du
 * navigateur, rien n'est réécrit. Habillé par globals.css sous `data-slot="app-segments"`. Avant le mount, aucun
 * segment n'est coché (le serveur ne connaît pas le choix gardé dans le navigateur) : zéro mismatch d'hydratation.
 */
export function ThemeSegments() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  const nom = useId();
  return (
    <fieldset data-slot="app-segments">
      <legend>Apparence</legend>
      {APPARENCES.map((a) => (
        <label key={a.valeur}>
          <input
            type="radio"
            name={nom}
            value={a.valeur}
            checked={mounted && theme === a.valeur}
            onChange={() => setTheme(a.valeur)}
          />
          <span>{a.nom}</span>
        </label>
      ))}
    </fieldset>
  );
}

function ToggleIcons({ mounted, isDark }: { mounted: boolean; isDark: boolean }) {
  // Avant mount : Sun visible par défaut (placeholder neutre, dimensions fixes).
  const showSun = !mounted || !isDark;
  return (
    <span className="relative grid h-[18px] w-[18px] place-items-center" aria-hidden>
      <Sun
        className={cn(
          'absolute h-[18px] w-[18px] transition-[opacity,transform] duration-300',
          showSun ? 'rotate-0 opacity-100' : '-rotate-90 opacity-0',
        )}
        strokeWidth={1.75}
      />
      <Moon
        className={cn(
          'absolute h-[18px] w-[18px] transition-[opacity,transform] duration-300',
          showSun ? 'rotate-90 opacity-0' : 'rotate-0 opacity-100',
        )}
        strokeWidth={1.75}
      />
    </span>
  );
}
