import { COPY } from '@/lib/pedagogie/copy';

/** sessionStorage: the addresses of this tab already reloaded once by this recovery, never a second time (no loop). */
export const CLE_REPRISE_PAGE = 'fx-reprise-page';
/** A lost file of the build seen: once the page has loaded, it gets this long to come alive before it is reloaded. */
export const DELAI_PERTE_MS = 2000;
/** No loss seen (the listener may be born after it): the page gets this long after its load event. */
export const DELAI_SANS_PERTE_MS = 12000;
/** A file that hangs instead of failing holds the load event back: this long after the HTML is read, act all the same. */
export const DELAI_SANS_CHARGEMENT_MS = 20000;
/** A tab that has reloaded this many addresses is broken, not unlucky: the notice, no more reloads. */
export const PAGES_MAX = 20;
/** The lost files asked again for at most this long before the reload goes anyway (a request that hangs never holds it). */
export const DELAI_REDEMANDE_MS = 4000;

/**
 * On WebKit, a file of the build lost at the first load is never asked
 * for again by a plain reload: the engine serves its failure from its own memory, React never starts, and the page stays dead
 * with no error at all (real browser: 9 dead reloads out of 9 ; a third reload, or a
 * change of address, 4 out of 4 dead). Asking for each lost file again, past every cache, then reloading: 4 out of 4 alive.
 * Chromium needs none of it, and loses nothing by it (a few files fetched once more).
 *
 * Sent by its own source (`toString`) like the recovery: it uses only its arguments. It reloads once, never twice, as soon as
 * every lost file has answered (or failed), or after `delai` if one hangs ; without `fetch`, or without a lost file, at once.
 * A page that came alive during the requests is never reloaded under the member (`encoreMorte`, the recovery's own
 * test of a dead page).
 */
export function redemanderPuisRecharger(
  w: Pick<Window, 'setTimeout'> & {
    fetch?: (u: string, i: RequestInit) => Promise<{ arrayBuffer(): Promise<unknown> }>;
    location: { reload(): void };
  },
  perdus: readonly string[],
  delai: number,
  encoreMorte?: () => boolean,
): void {
  let fait = false;
  const aller = () => {
    if (fait) return;
    fait = true;
    if (encoreMorte && !encoreMorte()) return;
    w.location.reload();
  };
  try {
    const f = w.fetch;
    if (perdus.length === 0 || typeof f !== 'function') return aller();
    w.setTimeout(aller, delai);
    Promise.all(
      perdus.map((u) =>
        f(u, { cache: 'reload', credentials: 'same-origin' }).then(
          (r) => r.arrayBuffer(),
          () => null,
        ),
      ),
    ).then(aller, aller);
  } catch {
    aller();
  }
}

export type OptionsReprise = {
  readonly cle: string;
  readonly delaiPerte: number;
  readonly delaiSans: number;
  readonly delaiSansChargement: number;
  readonly max: number;
  /** The notice, in the formation's words (copy.ts), and the label of its button. */
  readonly avis: string;
  readonly bouton: string;
};

/**
 * On a real browser, card 8 was sent by
 * the server but never hydrated: a file of the build did not arrive, and the recovery of the layout (`RepriseMorceau`)
 * was not alive, or waited for a gesture, so it did nothing. The forms of the formation now refuse to leave until they
 * are hydrated (`data-fx-garde`, then `data-fx-pret`, set by their button: envoi-garde.tsx) ; this keeps the member from
 * staying in front of a dead button, and never loses what he typed.
 *
 * It runs as an inline script, before and without React. From the start, every keystroke in a field of the formation
 * goes to its draft (`data-fx-brouillon`, the very key the field reads back once React lives ; a
 * reload by hand or by `RepriseMorceau` keeps it too). When a guarded form is still not alive (2 s after a lost file of
 * the build is seen once the page has loaded, 12 s after the load if none is, 20 s after the HTML if the load never
 * comes), it keeps the texts once more and reloads the page once per address of this tab ; reloaded already, or without
 * storage, it says so in one notice, outside the tree React hydrates, with a button that keeps the texts and reloads.
 * The first guarded form that comes alive takes the notice down (envoi-garde.tsx). A page whose forms are alive: nothing.
 *
 * Sent by its own source (`toString`), so it uses nothing outside its arguments. It returns what disarms it (the page
 * never calls it: it lives as long as the document ; the tests do, one page each).
 */
export function repriseAvantHydratation(
  w: Window,
  d: Document,
  recharger: (perdus: readonly string[], encoreMorte: () => boolean) => void,
  o: OptionsReprise,
): () => void {
  let fini = false;
  let perte = false;
  // v6: the address of every lost file of the build, handed to the reload, which asks for each again past every cache.
  // An error fired before this script was born is never heard (the build's files live in the head, this script
  // in the body), and on WebKit the second load replays the failure at once: so the list is also read from the document at
  // the time of the reload, and kept from one load to the next under its own key.
  const CLE_PERDUS = o.cle + ':perdus';
  const perdus: string[] = [];
  // A file of the build is of this origin ; another site's /_next/static/ is neither a loss nor asked for.
  // (A basePath or an assetPrefix, none in next.config today, would move the build out of /_next/static/: change it here too.)
  const duBuild = (adresse: string): string | null => {
    try {
      const u = new URL(adresse, w.location.href);
      return u.origin === w.location.origin && u.pathname.indexOf('/_next/static/') === 0
        ? u.href
        : null;
    } catch {
      return null;
    }
  };
  const noter = (adresse: string) => {
    const u = duBuild(adresse);
    if (u && perdus.indexOf(u) === -1) perdus.push(u);
  };
  try {
    const garde: unknown = JSON.parse(w.sessionStorage.getItem(CLE_PERDUS) ?? '[]');
    if (Array.isArray(garde)) garde.forEach((x) => typeof x === 'string' && noter(x));
  } catch {
    // No storage, or a list in pieces: only what this load sees.
  }
  /** A stylesheet of the build that never applied is a sure loss, read on the page (its error may precede this script). */
  const relireFeuilles = () =>
    d.querySelectorAll('link[rel="stylesheet"][href]').forEach((z) => {
      const l = z as HTMLLinkElement;
      if (!l.sheet) noter(l.href);
    });
  /** Suspected only: every script of the build on the page, for a loss fired before this script was born and never heard. */
  const soupcons = (): string[] => {
    const s: string[] = [];
    const ajouter = (adresse: string) => {
      const u = duBuild(adresse);
      if (u && s.indexOf(u) === -1) s.push(u);
    };
    d.querySelectorAll('script[src]').forEach((z) => ajouter((z as HTMLScriptElement).src));
    d.querySelectorAll(
      'link[rel="modulepreload"][href], link[rel="preload"][as="script"][href]',
    ).forEach((z) => ajouter((z as HTMLLinkElement).href));
    return s;
  };
  // The sure losses are asked for first, then every script of the build on the page (a loss
  // fired before this script and never heard is among them: alive in both engines this
  // way) ; only the sure losses are kept from one load to the next.
  const liste = (): readonly string[] => {
    relireFeuilles();
    try {
      w.sessionStorage.setItem(CLE_PERDUS, JSON.stringify(perdus));
    } catch {
      // No storage: the list goes with this reload only.
    }
    return perdus.concat(soupcons().filter((u) => perdus.indexOf(u) === -1));
  };
  const fichierDuBuild = (e: Event): boolean => {
    // A <script> of the build, or a <link> (its stylesheets, its preloads): their error does not bubble, it is captured.
    const t = e.target as { tagName?: unknown; src?: unknown; href?: unknown } | null;
    if (t && (t.tagName === 'SCRIPT' || t.tagName === 'LINK')) {
      const adresse = duBuild(String((t.tagName === 'SCRIPT' ? t.src : t.href) ?? ''));
      if (!adresse) return false;
      noter(adresse);
      return true;
    }
    const r: unknown =
      (e as PromiseRejectionEvent).reason !== undefined
        ? (e as PromiseRejectionEvent).reason
        : (e as ErrorEvent).error;
    if (!r || typeof r !== 'object') return false;
    const nom = String((r as { name?: unknown }).name ?? '');
    const message = String((r as { message?: unknown }).message ?? '');
    if (nom !== 'ChunkLoadError' && message.indexOf('static/chunks/') === -1) return false;
    const cite = message.match(/(?:https?:\/\/[^\s'"()]+)?\/_next\/static\/[^\s'"()]+/);
    if (cite) noter(cite[0]);
    return true;
  };
  /** The field of a draft that may be written: a field served read-only (an answer already stored) never is. */
  const champDe = (z: Element): { cle: string; champ: HTMLTextAreaElement } | null => {
    const cle = z.getAttribute('data-fx-brouillon');
    const champ = z as HTMLTextAreaElement;
    return cle && !champ.readOnly ? { cle, champ } : null;
  };
  // Keeping never removes. A dead page comes back from the server with its fields empty: removing on an empty
  // field erased, at the second dead load, the very text the first had kept. Only his own keystroke empties a draft.
  const garder = () =>
    d.querySelectorAll('[data-fx-brouillon]').forEach((z) => {
      const c = champDe(z);
      if (c && c.champ.value) w.sessionStorage.setItem(c.cle, c.champ.value);
    });
  const surSaisie = (e: Event) => {
    const t = e.target as Element | null;
    if (!t || typeof t.getAttribute !== 'function' || !t.getAttribute('data-fx-brouillon')) return;
    const c = champDe(t);
    if (!c) return;
    try {
      if (c.champ.value) w.sessionStorage.setItem(c.cle, c.champ.value);
      else w.sessionStorage.removeItem(c.cle);
    } catch {
      // No storage: the text stays on screen, nothing else can keep it.
    }
  };
  // The server sends the fields empty ; an empty field whose draft waits shows it at once, before
  // React (which then reads the same draft and keeps it), so a reload never seems to have lost his text.
  const rendre = () => {
    try {
      d.querySelectorAll('[data-fx-brouillon]').forEach((z) => {
        const c = champDe(z);
        const garde = c ? w.sessionStorage.getItem(c.cle) : null;
        if (c && garde && !c.champ.value) c.champ.value = garde;
      });
    } catch {
      // No storage: nothing to show.
    }
  };
  // A dead form matters only if something of it can leave. A card served answered has no submit button (it
  // shows « Franchi »), so nothing ever marks it alive: counted, it reloaded a living page and said « rien n'a été envoyé ».
  // The same test, asked again by the reload itself just before it leaves.
  const morte = () =>
    d.querySelectorAll('form[data-fx-garde]:not([data-fx-pret]) [type="submit"]').length > 0;
  const dire = () => {
    if (d.querySelector('.fx-reprise-avis')) return;
    const avis = d.createElement('p');
    avis.className = 'fx-reprise-avis';
    // Its own tokens and theme (formation.css reads them on [data-formation]), outside the tree React hydrates.
    avis.setAttribute('data-formation', '');
    avis.setAttribute('role', 'alert');
    // With every file of the build lost, formation.css is lost too, and a notice
    // styled by it fell to the end of an unstyled page, out of sight. Its box lives here, inline, with fallbacks: the same with
    // or without the stylesheet (the tokens of [data-formation] when they exist, plain greys otherwise). Inline, it also beats
    // the root's box ([data-formation] { min-height: 100% }), which made it as tall as the screen.
    avis.style.cssText =
      'position:fixed;z-index:60;left:16px;right:16px;bottom:72px;' +
      'bottom:calc(3.5rem + env(safe-area-inset-bottom, 0px) + 16px);' +
      'box-sizing:border-box;display:grid;gap:12px;align-content:start;justify-items:start;max-width:560px;' +
      'margin:0 auto;height:auto;min-height:0;overflow-y:auto;flex:none;padding:16px;' +
      'max-height:calc(100% - 3.5rem - env(safe-area-inset-bottom, 0px) - 32px);' +
      'border:1px solid var(--fx-filet, #d4d4d8);border-radius:16px;background:var(--fx-matiere, #ffffff);' +
      'box-shadow:var(--fx-elev-2, 0 8px 24px rgba(0, 0, 0, 0.18));color:var(--fx-t1, #18181b);' +
      'font:400 15px/20px var(--fx-police, -apple-system, BlinkMacSystemFont, system-ui, sans-serif);';
    const texte = d.createElement('span');
    texte.textContent = o.avis;
    const bouton = d.createElement('button');
    bouton.type = 'button';
    bouton.className = 'fx-btn';
    bouton.textContent = o.bouton;
    bouton.addEventListener('click', () => {
      // One click, one reload: the button stays down while the lost files are asked for again.
      bouton.disabled = true;
      try {
        garder();
      } catch {
        // Nothing kept: the reload is his choice.
      }
      recharger(liste(), morte);
    });
    avis.append(texte, bouton);
    d.body.append(avis);
  };
  const agir = () => {
    if (fini || !morte()) return;
    fini = true;
    let recharge = false;
    try {
      garder();
      const lu: unknown = JSON.parse(w.sessionStorage.getItem(o.cle) ?? '[]');
      const pages = Array.isArray(lu) ? lu.filter((x): x is string => typeof x === 'string') : [];
      const ici = w.location.pathname;
      if (pages.indexOf(ici) === -1 && pages.length < o.max) {
        w.sessionStorage.setItem(o.cle, JSON.stringify(pages.concat([ici])));
        recharge = true;
      }
    } catch {
      // No storage: nothing would come back after a reload, and nothing would stop a loop. The notice only.
      recharge = false;
    }
    if (recharge) recharger(liste(), morte);
    else dire();
  };
  const charge = () => d.readyState === 'complete';
  const surPerte = (e: Event) => {
    if (fini || !fichierDuBuild(e)) return;
    perte = true;
    if (charge()) w.setTimeout(agir, o.delaiPerte);
  };
  const armer = () => w.setTimeout(agir, perte ? o.delaiPerte : o.delaiSans);
  const armerSansChargement = () => w.setTimeout(agir, o.delaiSansChargement);
  // Capture: the error of a <script> that did not load does not bubble ; an input from any field of the page.
  w.addEventListener('error', surPerte, true);
  w.addEventListener('unhandledrejection', surPerte);
  d.addEventListener('input', surSaisie, true);
  const lu = () => {
    rendre();
    armerSansChargement();
  };
  if (charge()) {
    rendre();
    armer();
  } else {
    w.addEventListener('load', armer, { once: true });
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', lu, { once: true });
    else lu();
  }
  return () => {
    fini = true;
    w.removeEventListener('error', surPerte, true);
    w.removeEventListener('unhandledrejection', surPerte);
    d.removeEventListener('input', surSaisie, true);
    w.removeEventListener('load', armer);
    d.removeEventListener('DOMContentLoaded', lu);
  };
}

/**
 * The text of the inline script: the recovery's own source, called with the page's window and its options ; its reload asks
 * for the lost files again first (v6, `redemanderPuisRecharger`).
 */
export function sourceReprise(o: OptionsReprise): string {
  // `<` escaped: no text of the options can close the script.
  return (
    `(${repriseAvantHydratation.toString()})(window,document,function(p,m){` +
    `(${redemanderPuisRecharger.toString()})(window,p,${DELAI_REDEMANDE_MS},m)},` +
    `${JSON.stringify(o).replace(/</g, '\\u003c')});`
  );
}

/**
 * The inline script of the recovery, rendered once by the formation's layout: on a page that loads, it is in the HTML
 * the browser reads before any file of the build ; React finds it at hydration and never runs it again.
 */
export function RepriseAvantHydratation() {
  const source = sourceReprise({
    cle: CLE_REPRISE_PAGE,
    delaiPerte: DELAI_PERTE_MS,
    delaiSans: DELAI_SANS_PERTE_MS,
    delaiSansChargement: DELAI_SANS_CHARGEMENT_MS,
    max: PAGES_MAX,
    avis: COPY['reprise.avis'],
    bouton: COPY['carte.question.recharger'],
  });
  return <script dangerouslySetInnerHTML={{ __html: source }} />;
}
