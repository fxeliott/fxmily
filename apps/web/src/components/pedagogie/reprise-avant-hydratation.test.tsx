// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PedagogieLayout from '@/app/(pedagogie)/layout';
import { COPY } from '@/lib/pedagogie/copy';

import {
  CLE_REPRISE_PAGE,
  DELAI_PERTE_MS,
  DELAI_REDEMANDE_MS,
  DELAI_SANS_CHARGEMENT_MS,
  DELAI_SANS_PERTE_MS,
  PAGES_MAX,
  RepriseAvantHydratation,
  redemanderPuisRecharger,
  repriseAvantHydratation,
  sourceReprise,
  type OptionsReprise,
} from './reprise-avant-hydratation';

/**
 * The recovery of a page that never came alive, run here as the browser runs it,
 * before React, on the HTML of a guarded form (fictive keys and texts only). Each test arms one recovery on its own page
 * and disarms it after (its listeners live on `window` and `document`, which every test of this file shares).
 */
const O: OptionsReprise = {
  cle: CLE_REPRISE_PAGE,
  delaiPerte: DELAI_PERTE_MS,
  delaiSans: DELAI_SANS_PERTE_MS,
  delaiSansChargement: DELAI_SANS_CHARGEMENT_MS,
  max: PAGES_MAX,
  avis: COPY['reprise.avis'],
  bouton: COPY['carte.question.recharger'],
};
const BROUILLON = 'fx-carte-brouillon:independance-education.production-fictive';
const TEXTE = 'Un texte fictif tape avant la vie de la page.';
const LIEN = 'https://www.tradingview.com/x/fictif/';

/**
 * The server's HTML of a card: a guarded form, alive (`data-fx-pret`) or not, a typed answer and a typed link ; `vide`, the
 * fields as the server sends them (empty) ; `repondue`, a card served answered (« Franchi », no submit button, read-only).
 */
function page(vivante: boolean, { vide = false, repondue = false } = {}) {
  document.body.innerHTML =
    `<div data-formation=""><form data-fx-garde=""${vivante ? ' data-fx-pret=""' : ''} method="post">` +
    `<textarea data-fx-brouillon="${BROUILLON}"${repondue ? ' readonly' : ''}></textarea>` +
    `<input type="text" data-fx-brouillon="${BROUILLON}:lien"${repondue ? ' readonly' : ''}>` +
    (repondue ? '<p>Franchi</p>' : '<button type="submit" disabled>Envoyer</button>') +
    '</form></div>';
  if (vide) return;
  document.querySelector('textarea')!.value = TEXTE;
  document.querySelector('input')!.value = LIEN;
}

/** A <script> of the build that did not load: its error event, which does not bubble (captured on window). */
function perdreUnFichier(src = '/_next/static/chunks/fictif.js') {
  const s = document.createElement('script');
  s.src = src;
  document.head.append(s);
  s.dispatchEvent(new Event('error'));
}

/** A stylesheet of the build that did not load (v6: on WebKit it is one of the files a plain reload never asks for again). */
function perdreUneFeuille(href = '/_next/static/chunks/fictif.css') {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = href;
  document.head.append(l);
  l.dispatchEvent(new Event('error'));
}

/** The absolute address the browser gives a relative one, as the recovery hands it to the reload. */
const absolue = (chemin: string) => new URL(chemin, window.location.href).href;

/** The document as the browser has it while it still reads the HTML (jsdom says « complete » once loaded). */
function enLecture(etat: DocumentReadyState) {
  return vi.spyOn(document, 'readyState', 'get').mockReturnValue(etat);
}

let recharger: ReturnType<
  typeof vi.fn<(perdus: readonly string[], encoreMorte: () => boolean) => void>
>;
let desarmer: (() => void) | null = null;
beforeEach(() => {
  vi.useFakeTimers();
  window.sessionStorage.clear();
  recharger = vi.fn<(perdus: readonly string[], encoreMorte: () => boolean) => void>();
});
afterEach(() => {
  desarmer?.();
  desarmer = null;
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

const armer = () => {
  desarmer = repriseAvantHydratation(window, document, recharger, O);
};
const avis = () => document.querySelector('.fx-reprise-avis');

describe('une page jamais vivante', () => {
  it('un fichier du build perdu : ses textes gardes dans leur brouillon, puis UN rechargement', () => {
    page(false);
    armer();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_PERTE_MS - 1);
    expect(recharger).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(recharger).toHaveBeenCalledTimes(1);
    // The reload receives the lost file, to ask for it again past every cache (WebKit).
    expect(recharger).toHaveBeenCalledWith(
      [absolue('/_next/static/chunks/fictif.js')],
      expect.any(Function),
    );
    expect(window.sessionStorage.getItem(BROUILLON)).toBe(TEXTE);
    expect(window.sessionStorage.getItem(`${BROUILLON}:lien`)).toBe(LIEN);
    expect(JSON.parse(window.sessionStorage.getItem(CLE_REPRISE_PAGE)!)).toEqual([
      window.location.pathname,
    ]);
    // Its own timer of the load fires later: still one reload, never two.
    vi.advanceTimersByTime(DELAI_SANS_PERTE_MS);
    expect(recharger).toHaveBeenCalledTimes(1);
  });

  it('un fichier perdu PENDANT la lecture du HTML (avant load) : le rechargement vient 2 s apres load', () => {
    const etat = enLecture('interactive');
    page(false);
    armer();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_PERTE_MS * 2);
    expect(recharger).not.toHaveBeenCalled();
    etat.mockReturnValue('complete');
    window.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(DELAI_PERTE_MS - 1);
    expect(recharger).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(recharger).toHaveBeenCalledTimes(1);
  });

  it('un fichier qui pend (load ne vient jamais) : 20 s apres la lecture du HTML, la reprise agit', () => {
    enLecture('loading');
    page(false);
    armer();
    document.dispatchEvent(new Event('DOMContentLoaded'));
    vi.advanceTimersByTime(DELAI_SANS_CHARGEMENT_MS - 1);
    expect(recharger).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(recharger).toHaveBeenCalledTimes(1);
  });

  it('chaque frappe va a son brouillon des la premiere lettre, avant React', () => {
    page(false);
    armer();
    const zone = document.querySelector('textarea')!;
    zone.value = 'Une premiere lettre';
    zone.dispatchEvent(new Event('input', { bubbles: true }));
    expect(window.sessionStorage.getItem(BROUILLON)).toBe('Une premiere lettre');
    zone.value = '';
    zone.dispatchEvent(new Event('input', { bubbles: true }));
    expect(window.sessionStorage.getItem(BROUILLON)).toBeNull();
    expect(recharger).not.toHaveBeenCalled();
  });

  it('une reponse servie en lecture seule (deja enregistree) n est jamais recopiee en brouillon', () => {
    page(false);
    document.querySelector('textarea')!.readOnly = true;
    armer();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem(BROUILLON)).toBeNull();
    expect(window.sessionStorage.getItem(`${BROUILLON}:lien`)).toBe(LIEN);
  });

  it('deja rechargee une fois : aucun rechargement, l avis hors de l arbre de React, son bouton garde puis recharge', () => {
    window.sessionStorage.setItem(CLE_REPRISE_PAGE, JSON.stringify([window.location.pathname]));
    page(false);
    armer();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger).not.toHaveBeenCalled();
    const a = avis()!;
    expect(a.parentElement).toBe(document.body);
    expect(document.querySelector('div[data-formation] .fx-reprise-avis')).toBeNull();
    expect(a.hasAttribute('data-formation')).toBe(true);
    expect(a.getAttribute('role')).toBe('alert');
    // Its box is its own (inline), so it shows with every stylesheet lost, and the root's min-height never stretches
    // it to the height of the screen ; a large zoom or an open keyboard make it scroll inside, never leave the screen.
    const boite = a.getAttribute('style') ?? '';
    expect(boite).toMatch(/position:\s*fixed/);
    expect(boite).toMatch(/min-height:\s*0/);
    expect(boite).toMatch(/overflow-y:\s*auto/);
    expect(boite).toMatch(/z-index:\s*60/);
    expect(a.textContent).toContain(COPY['reprise.avis']);
    // Typed after the notice: its button keeps it, then reloads.
    document.querySelector('textarea')!.value = 'Ecrit apres l avis';
    a.querySelector('button')!.click();
    expect(window.sessionStorage.getItem(BROUILLON)).toBe('Ecrit apres l avis');
    expect(recharger).toHaveBeenCalledTimes(1);
  });

  it('aucune perte vue (ecouteur ne apres elle) : le rechargement vient quand meme, 12 s apres load', () => {
    page(false);
    armer();
    vi.advanceTimersByTime(DELAI_SANS_PERTE_MS - 1);
    expect(recharger).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(recharger).toHaveBeenCalledTimes(1);
  });

  it('le refus du chargeur de code (ChunkLoadError, ou un message static/chunks) compte comme une perte', () => {
    page(false);
    armer();
    const rejet = Object.assign(new Error('Failed to load chunk /_next/static/chunks/x.js'), {
      name: 'ChunkLoadError',
    });
    const e = new Event('unhandledrejection');
    Object.defineProperty(e, 'reason', { value: rejet });
    window.dispatchEvent(e);
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger).toHaveBeenCalledTimes(1);
  });

  it('v6 : une feuille de style du build perdue compte comme une perte, et son adresse va au rechargement', () => {
    page(false);
    armer();
    perdreUneFeuille();
    perdreUnFichier();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger).toHaveBeenCalledTimes(1);
    expect(recharger).toHaveBeenCalledWith(
      [absolue('/_next/static/chunks/fictif.css'), absolue('/_next/static/chunks/fictif.js')],
      expect.any(Function),
    );
  });

  it('v6 : le refus du chargeur donne au rechargement l adresse que cite son message', () => {
    page(false);
    armer();
    const rejet = Object.assign(
      new Error('Loading chunk 7 failed. (error: /_next/static/chunks/y.js)'),
      {
        name: 'ChunkLoadError',
      },
    );
    const e = new Event('unhandledrejection');
    Object.defineProperty(e, 'reason', { value: rejet });
    window.dispatchEvent(e);
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger).toHaveBeenCalledWith(
      [absolue('/_next/static/chunks/y.js')],
      expect.any(Function),
    );
  });

  it('v6 : une feuille d un tiers qui echoue n est ni une perte ni une adresse a redemander (temoin)', () => {
    page(false);
    armer();
    perdreUneFeuille('https://fonts.example.invalid/fictif.css');
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger).not.toHaveBeenCalled();
  });

  it('un script d un tiers qui echoue n avance pas le delai (temoin)', () => {
    page(false);
    armer();
    perdreUnFichier('https://player.vimeo.com/api/fictif.js');
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger).not.toHaveBeenCalled();
  });

  it('sans stockage : rien ne reviendrait et rien n arreterait une boucle, l avis seul', () => {
    page(false);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota fictif');
    });
    armer();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger).not.toHaveBeenCalled();
    expect(avis()).not.toBeNull();
  });

  it('un onglet qui a deja recharge 20 adresses : plus de rechargement, l avis, ses textes gardes', () => {
    window.sessionStorage.setItem(
      CLE_REPRISE_PAGE,
      JSON.stringify(Array.from({ length: PAGES_MAX }, (_, i) => `/formation/fictif-${i}`)),
    );
    page(false);
    armer();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger).not.toHaveBeenCalled();
    expect(avis()).not.toBeNull();
    expect(window.sessionStorage.getItem(BROUILLON)).toBe(TEXTE);
  });
});

describe('la carte repondue, le second chargement mort', () => {
  it('une carte servie repondue (sans bouton d envoi) n est jamais rechargee, aucun avis', () => {
    page(false, { repondue: true });
    armer();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_SANS_CHARGEMENT_MS * 2);
    expect(recharger).not.toHaveBeenCalled();
    expect(avis()).toBeNull();
  });

  it('au second chargement mort, le champ vide du serveur n efface jamais le brouillon garde au premier', () => {
    window.sessionStorage.setItem(CLE_REPRISE_PAGE, JSON.stringify([window.location.pathname]));
    page(false, { vide: true });
    armer();
    // The draft posed AFTER arming, so rendre() has passed and the field stays empty: garder() alone is judged.
    window.sessionStorage.setItem(BROUILLON, TEXTE);
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(window.sessionStorage.getItem(BROUILLON)).toBe(TEXTE);
    avis()!.querySelector('button')!.click();
    expect(window.sessionStorage.getItem(BROUILLON)).toBe(TEXTE);
    expect(recharger).toHaveBeenCalledTimes(1);
    // v6: the notice's button asks for the lost files again too (a plain reload brings nothing back on WebKit).
    expect(recharger).toHaveBeenCalledWith(
      [absolue('/_next/static/chunks/fictif.js')],
      expect.any(Function),
    );
  });

  it('un champ vide dont le brouillon attend le montre aussitot, avant React', () => {
    window.sessionStorage.setItem(BROUILLON, TEXTE);
    page(false, { vide: true });
    armer();
    expect(document.querySelector('textarea')!.value).toBe(TEXTE);
  });

  it('sous la lecture du HTML, un champ vide montre son brouillon des DOMContentLoaded (le vrai chemin)', () => {
    const etat = enLecture('loading');
    window.sessionStorage.setItem(BROUILLON, TEXTE);
    page(false, { vide: true });
    armer();
    expect(document.querySelector('textarea')!.value).toBe('');
    etat.mockReturnValue('interactive');
    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(document.querySelector('textarea')!.value).toBe(TEXTE);
  });

  it('un champ deja rempli garde ce que le membre a tape (le brouillon ne l ecrase jamais)', () => {
    window.sessionStorage.setItem(BROUILLON, 'Un ancien brouillon fictif');
    page(false);
    armer();
    expect(document.querySelector('textarea')!.value).toBe(TEXTE);
  });

  it('une carte repondue ne recoit jamais un vieux brouillon (lecture seule)', () => {
    window.sessionStorage.setItem(BROUILLON, 'Un ancien brouillon fictif');
    page(true, { vide: true, repondue: true });
    armer();
    expect(document.querySelector('textarea')!.value).toBe('');
  });
});

describe('une page vivante n est jamais touchee (temoins)', () => {
  it('formulaire hydrate et fichier perdu : aucun rechargement, aucun brouillon ecrit, aucun avis', () => {
    page(true);
    armer();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_SANS_CHARGEMENT_MS * 2);
    expect(recharger).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(BROUILLON)).toBeNull();
    expect(avis()).toBeNull();
  });

  it('une page sans formulaire garde : rien, ni rechargement ni avis', () => {
    document.body.innerHTML = '<div data-formation=""><p>Une page fictive.</p></div>';
    armer();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_SANS_CHARGEMENT_MS * 2);
    expect(recharger).not.toHaveBeenCalled();
    expect(avis()).toBeNull();
  });
});

describe('le script en ligne (ce que le navigateur recoit)', () => {
  it('sa source ne depend que de ses arguments : jouee seule, elle recharge la page morte', () => {
    page(false);
    desarmer = new Function(
      'w',
      'd',
      'r',
      'o',
      `return (${repriseAvantHydratation.toString()})(w, d, r, o);`,
    )(window, document, recharger, O) as () => void;
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger).toHaveBeenCalledTimes(1);
  });

  it('aucun texte des options ne ferme le script', () => {
    const source = sourceReprise({ ...O, avis: 'Un avis fictif </script><b>x</b>' });
    expect(source).not.toContain('</script>');
    expect(source).toContain('\\u003c/script>');
  });

  it('rendu par le layout : un seul script, ses options, le rechargement du document, aucun texte visible', () => {
    const html = renderToStaticMarkup(<RepriseAvantHydratation />);
    const d = document.createElement('div');
    d.innerHTML = html;
    expect(d.children).toHaveLength(1);
    const s = d.querySelector('script')!;
    // v6: the reload of the inline script asks for the lost files again past every cache first, then reloads.
    expect(s.textContent).toMatch(/cache:\s*["']reload["']/);
    expect(s.textContent).toContain('location.reload()');
    expect(s.textContent).toContain(`,${DELAI_REDEMANDE_MS},m)`);
    expect(s.textContent).toContain(`"cle":"${CLE_REPRISE_PAGE}"`);
    expect(s.textContent).toContain(`"delaiSansChargement":${DELAI_SANS_CHARGEMENT_MS}`);
    expect(d.textContent).toBe(s.textContent);
  });

  it('la mise en page de la formation le porte, avant ses enfants, sans aucun texte visible de plus', () => {
    const html = renderToStaticMarkup(
      <PedagogieLayout>
        <p id="enfant-fictif">Une page fictive.</p>
      </PedagogieLayout>,
    );
    const d = document.createElement('div');
    d.innerHTML = html;
    const racine = d.querySelector('[data-formation]')!;
    // The layout carries more than one inline script (RetourDeVue first, on purpose: layout.tsx): the reprise is found
    // by what it says, never by its rank among them.
    const scripts = Array.from(racine.querySelectorAll('script'));
    const script = scripts.find((s) => s.textContent?.includes(`"cle":"${CLE_REPRISE_PAGE}"`));
    expect(script).toBeDefined();
    expect(
      script!.compareDocumentPosition(racine.querySelector('#enfant-fictif')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Every inline script is text no one sees: what is left is the child's alone.
    for (const s of scripts) s.remove();
    expect(racine.textContent).toBe('Une page fictive.');
  });
});

describe('v6 : redemander les fichiers perdus, puis recharger (WebKit ne les redemande jamais seul)', () => {
  const PERDUS = [absolue('/_next/static/chunks/a.js'), absolue('/_next/static/chunks/b.css')];
  const fenetre = (fetch?: ReturnType<typeof vi.fn>) => {
    const reload = vi.fn<() => void>();
    const w = {
      setTimeout: ((f: () => void, ms?: number) =>
        setTimeout(f, ms)) as unknown as Window['setTimeout'],
      fetch,
      location: { reload },
    } as Parameters<typeof redemanderPuisRecharger>[0];
    return { w, reload };
  };
  const reponse = () => Promise.resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });

  it('chaque fichier perdu redemande sans aucun cache, puis UN rechargement, jamais deux', async () => {
    const fetch = vi.fn(reponse);
    const { w, reload } = fenetre(fetch);
    redemanderPuisRecharger(w, PERDUS, DELAI_REDEMANDE_MS);
    expect(reload).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const u of PERDUS)
      expect(fetch).toHaveBeenCalledWith(u, { cache: 'reload', credentials: 'same-origin' });
    await vi.advanceTimersByTimeAsync(0);
    expect(reload).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(DELAI_REDEMANDE_MS);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('une demande qui pend ne retient pas le rechargement : il part au bout du delai, une seule fois', async () => {
    const fetch = vi.fn(() => new Promise<never>(() => {}));
    const { w, reload } = fenetre(fetch);
    redemanderPuisRecharger(w, PERDUS, DELAI_REDEMANDE_MS);
    await vi.advanceTimersByTimeAsync(DELAI_REDEMANDE_MS - 1);
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('une demande qui echoue (reseau encore coupe) n arrete rien : le rechargement vient quand meme', async () => {
    const fetch = vi.fn(() => Promise.reject(new TypeError('Load failed')));
    const { w, reload } = fenetre(fetch);
    redemanderPuisRecharger(w, PERDUS, DELAI_REDEMANDE_MS);
    await vi.advanceTimersByTimeAsync(0);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('aucun fichier perdu, ou aucun fetch : rechargement aussitot, rien n est demande', () => {
    const fetch = vi.fn(reponse);
    const a = fenetre(fetch);
    redemanderPuisRecharger(a.w, [], DELAI_REDEMANDE_MS);
    expect(a.reload).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();
    const b = fenetre(undefined);
    redemanderPuisRecharger(b.w, PERDUS, DELAI_REDEMANDE_MS);
    expect(b.reload).toHaveBeenCalledTimes(1);
  });
});

describe('la liste relue dans la page, gardee d un chargement a l autre, et la page vivante jamais rechargee', () => {
  it('une feuille du build perdue AVANT la naissance du script est relue dans la page : une perte sure', () => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = '/_next/static/chunks/avant.css';
    document.head.append(l);
    const s = document.createElement('script');
    s.src = '/_next/static/chunks/vivant.js';
    document.head.append(s);
    page(false);
    armer();
    vi.advanceTimersByTime(DELAI_SANS_PERTE_MS);
    expect(recharger).toHaveBeenCalledTimes(1);
    // The sure loss first, then every script of the build on the page (one may have died unheard).
    expect(recharger.mock.calls[0]![0]).toEqual([
      absolue('/_next/static/chunks/avant.css'),
      absolue('/_next/static/chunks/vivant.js'),
    ]);
  });

  it('aucune perte connue (entendue ni lue) : tous les scripts du build de la page sont redemandes, aucun d un tiers', () => {
    for (const src of [
      '/_next/static/chunks/s1.js',
      '/_next/static/chunks/s2.js',
      'https://player.vimeo.com/api/x.js',
    ]) {
      const s = document.createElement('script');
      s.src = src;
      document.head.append(s);
    }
    page(false);
    armer();
    vi.advanceTimersByTime(DELAI_SANS_PERTE_MS);
    expect(recharger.mock.calls[0]![0]).toEqual([
      absolue('/_next/static/chunks/s1.js'),
      absolue('/_next/static/chunks/s2.js'),
    ]);
    // Suspected only: never kept from one load to the next.
    expect(window.sessionStorage.getItem(`${CLE_REPRISE_PAGE}:perdus`)).toBe('[]');
  });

  it('m4 : une feuille du build deja appliquee n est jamais redemandee', () => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = '/_next/static/chunks/appliquee.css';
    Object.defineProperty(l, 'sheet', { value: {} });
    document.head.append(l);
    page(false);
    armer();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger.mock.calls[0]![0]).toEqual([absolue('/_next/static/chunks/fictif.js')]);
  });

  it('au second chargement, la liste du premier revient, meme sans aucun evenement', () => {
    window.sessionStorage.setItem(CLE_REPRISE_PAGE, JSON.stringify([window.location.pathname]));
    window.sessionStorage.setItem(
      `${CLE_REPRISE_PAGE}:perdus`,
      JSON.stringify([absolue('/_next/static/chunks/garde.js')]),
    );
    page(false);
    armer();
    vi.advanceTimersByTime(DELAI_SANS_PERTE_MS);
    expect(recharger).not.toHaveBeenCalled();
    avis()!.querySelector('button')!.click();
    expect(recharger.mock.calls[0]![0]).toEqual([absolue('/_next/static/chunks/garde.js')]);
  });

  it('m2 : un fichier /_next/static/ d un autre site n est ni une perte ni une adresse a redemander', () => {
    page(false);
    armer();
    perdreUnFichier('https://autre.example.invalid/_next/static/chunks/x.js');
    perdreUneFeuille('https://autre.example.invalid/_next/static/chunks/x.css');
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger).not.toHaveBeenCalled();
  });

  it('m5 : une feuille de style SEULE compte comme une perte : rechargement a 2 s, pas a 12 s', () => {
    page(false);
    armer();
    perdreUneFeuille();
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    expect(recharger).toHaveBeenCalledTimes(1);
  });

  it('m1 : le bouton de l avis ne part qu une fois, il reste baisse pendant la redemande', () => {
    window.sessionStorage.setItem(CLE_REPRISE_PAGE, JSON.stringify([window.location.pathname]));
    page(false);
    armer();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    const b = avis()!.querySelector('button')!;
    b.click();
    b.click();
    expect(recharger).toHaveBeenCalledTimes(1);
    expect(b.disabled).toBe(true);
  });

  it('le test de page morte donne au rechargement dit vrai, et faux des que la page vit', () => {
    page(false);
    armer();
    perdreUnFichier();
    vi.advanceTimersByTime(DELAI_PERTE_MS);
    const encoreMorte = recharger.mock.calls[0]![1];
    expect(encoreMorte()).toBe(true);
    document.querySelector('form')!.setAttribute('data-fx-pret', '');
    expect(encoreMorte()).toBe(false);
  });
});

describe('redemander puis recharger, les cas qui manquaient', () => {
  const fenetre = (fetch?: ReturnType<typeof vi.fn>) => {
    const reload = vi.fn<() => void>();
    const w = {
      setTimeout: ((f: () => void, ms?: number) =>
        setTimeout(f, ms)) as unknown as Window['setTimeout'],
      fetch,
      location: { reload },
    } as Parameters<typeof redemanderPuisRecharger>[0];
    return { w, reload };
  };
  const A = absolue('/_next/static/chunks/a.js');
  const B = absolue('/_next/static/chunks/b.js');

  it('la page s hydrate pendant la redemande : aucun rechargement sous le membre', async () => {
    let morte = true;
    const fetch = vi.fn(() =>
      Promise.resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) }),
    );
    const { w, reload } = fenetre(fetch);
    redemanderPuisRecharger(w, [A], DELAI_REDEMANDE_MS, () => morte);
    morte = false;
    await vi.advanceTimersByTimeAsync(DELAI_REDEMANDE_MS);
    expect(reload).not.toHaveBeenCalled();
  });

  it('m4 : une demande rejetee tout de suite et une autre qui repond a 1 s : le rechargement attend la seconde', async () => {
    const fetch = vi.fn((u: string) =>
      u === A
        ? Promise.reject(new TypeError('Load failed'))
        : new Promise((ok) =>
            setTimeout(() => ok({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) }), 1000),
          ),
    );
    const { w, reload } = fenetre(fetch);
    redemanderPuisRecharger(w, [A, B], DELAI_REDEMANDE_MS, () => true);
    await vi.advanceTimersByTimeAsync(999);
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('m4 : le corps de la reponse est lu jusqu au bout avant de recharger', async () => {
    const fetch = vi.fn(() =>
      Promise.resolve({
        arrayBuffer: () => new Promise((ok) => setTimeout(() => ok(new ArrayBuffer(0)), 1000)),
      }),
    );
    const { w, reload } = fenetre(fetch);
    redemanderPuisRecharger(w, [A], DELAI_REDEMANDE_MS, () => true);
    await vi.advanceTimersByTimeAsync(999);
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('le script compose, tel que le navigateur le recoit', () => {
  it('joue seul : une perte, la redemande sans cache, puis UN rechargement', async () => {
    const reload = vi.fn<() => void>();
    const fetch = vi.fn(
      () =>
        new Promise((ok) =>
          setTimeout(() => ok({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) }), 1000),
        ),
    );
    const fen = {
      addEventListener: window.addEventListener.bind(window),
      removeEventListener: window.removeEventListener.bind(window),
      sessionStorage: window.sessionStorage,
      location: {
        href: window.location.href,
        pathname: window.location.pathname,
        origin: window.location.origin,
        reload,
      },
      setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
      fetch,
    };
    page(false);
    // The very text the layout sends, run alone ; `return` only to disarm it after the test (its listeners live on window).
    desarmer = new Function('window', 'document', `return ${sourceReprise(O)}`)(
      fen,
      document,
    ) as () => void;
    perdreUnFichier();
    await vi.advanceTimersByTimeAsync(DELAI_PERTE_MS);
    expect(fetch).toHaveBeenCalledWith(absolue('/_next/static/chunks/fictif.js'), {
      cache: 'reload',
      credentials: 'same-origin',
    });
    await vi.advanceTimersByTimeAsync(999);
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(reload).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(DELAI_REDEMANDE_MS + DELAI_SANS_PERTE_MS);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('m8 : sa source ne contient ni fermeture de script ni commentaire HTML', () => {
    expect(sourceReprise(O)).not.toMatch(/<\/script|<!--/i);
  });
});
