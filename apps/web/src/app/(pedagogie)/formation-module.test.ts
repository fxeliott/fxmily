import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { BOUGIES, CHAMP, LIMITE, SCENARIO, ZONE } from '@/lib/pedagogie/gravure/b-carte5-recul';

import { COPY } from '@/lib/pedagogie/copy';
import { moduleParcours, ORDRE } from '@/lib/pedagogie/parcours';

/**
 * Visuel p9, P9-A1: the guards of the module screen, the path and its vignettes, read on the sources (a jsdom render
 * never sees forced colours, a clipped ring or a copied id). Each one was seen red on the tree of the visuel p8.
 */
const SRC = path.join(import.meta.dirname, '..', '..');
const CSS = readFileSync(path.join(import.meta.dirname, 'formation.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

/** Every innermost rule of a sheet: its prelude, its body, and the at-rules around it. */
function reglesDe(texte: string): { prelude: string; corps: string; contexte: string }[] {
  const out: { prelude: string; corps: string; contexte: string }[] = [];
  const ouvertes: string[] = [];
  let debut = 0;
  for (let i = 0; i < texte.length; i++) {
    if (texte[i] === '{') {
      ouvertes.push(texte.slice(debut, i).trim());
      debut = i + 1;
    } else if (texte[i] === '}') {
      const prelude = ouvertes.pop() ?? '';
      if (!prelude.startsWith('@'))
        out.push({ prelude, corps: texte.slice(debut, i), contexte: ouvertes.join(' | ') });
      debut = i + 1;
    }
  }
  return out;
}

/** Commas at depth 0 only: `:is(a, b)` stays one selector. */
function auPremierNiveau(s: string): string[] {
  const out: string[] = [];
  let prof = 0;
  let debut = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') prof++;
    else if (s[i] === ')') prof--;
    else if (s[i] === ',' && prof === 0) {
      out.push(s.slice(debut, i).trim());
      debut = i + 1;
    }
  }
  out.push(s.slice(debut).trim());
  return out.filter(Boolean);
}

/**
 * The shape a selector draws, named by its last class: `fx-segments > *` for a child box, `fx-station::after` for a
 * pseudo-element, the class alone otherwise ; null without a class of the formation.
 */
function formeDe(selecteur: string): string | null {
  const classes = [...selecteur.matchAll(/\.(fx-[a-z0-9-]+)/g)];
  const derniere = classes.at(-1);
  if (!derniere) return null;
  const apres = selecteur.slice(derniere.index! + derniere[0].length);
  const pseudo = /::(before|after)\s*$/.exec(apres)?.[0] ?? '';
  const enfant = /^[^\s>]*\s*>\s*[^\s>]+\s*$/.test(apres) ? ' > *' : '';
  return `${derniere[1]}${enfant}${pseudo}`;
}

/**
 * The families swept: the whole sheet (P9-A1 §5.4, at the integration of the p9). A family added later is swept
 * without being named: an enumerated perimeter only covers the past.
 */
const BALAYEES = /^fx-/;

/** A box painted by a solid fill or a shadow: what forced colours repaint to Canvas or remove. */
// The spaces live inside each look-ahead: outside it, the engine gives a space back and lets a gradient through.
const peinte = (corps: string) =>
  /(?:^|[;\s])background(?:-color)?\s*:(?!\s*(?:none|transparent|inherit|[a-z-]*gradient\(|url\())[^;]+/.test(
    corps,
  ) || /(?:^|[;\s])box-shadow\s*:(?!\s*none\s*(?:;|$))[^;]+/.test(corps);

/** What keeps a shape in forced colours: its own colours kept (`forced-color-adjust: none`), or a border or outline. */
const tenue = (corps: string) =>
  /forced-color-adjust:\s*none/.test(corps) ||
  /(?:^|[;\s])(?:border(?:-[a-z]+)*|outline)\s*:(?!\s*(?:none|0)\s*(?:;|$))[^;]+/.test(corps);

const FORCEES = '@media (forced-colors: active)';

function formesSansTenue(texte: string): string[] {
  const regles = reglesDe(texte);
  const aRisque = new Set<string>();
  const tenues = new Set<string>();
  for (const r of regles)
    for (const sel of auPremierNiveau(r.prelude)) {
      const f = formeDe(sel);
      if (!f || !BALAYEES.test(f)) continue;
      if (r.contexte.includes(FORCEES)) {
        if (tenue(r.corps)) tenues.add(f);
      } else if (/::(before|after)$| > \*$/.test(f) && peinte(r.corps)) aRisque.add(f);
    }
  return [...aRisque].filter((f) => !tenues.has(f)).sort();
}

describe('couleurs forcees : toute forme dessinee par un fond ou une ombre reste visible', () => {
  it('le balayage voit chaque forme vide de ces familles, et chacune a sa regle en couleurs forcees', () => {
    expect(formesSansTenue(CSS)).toEqual([]);
  });

  it('temoins du balayage : une forme peinte sans regle est vue, une regle qui la tient la ferme', () => {
    const piege = '[data-formation] .fx-segments > span { width: 12px; background: var(--fx-t3); }';
    expect(formesSansTenue(piege)).toEqual(['fx-segments > *']);
    const tenu = `${piege}\n${FORCEES} {\n  [data-formation] .fx-segments > [data-case='faite'] {\n    forced-color-adjust: none;\n    background: Highlight;\n  }\n}`;
    expect(formesSansTenue(tenu)).toEqual([]);
    expect(
      formeDe("[data-formation] .fx-station:is([data-etat='fait'], [data-etat='courant'])::before"),
    ).toBe('fx-station::before');
    // A gradient is light, never a shape: the vignette's waiting ground is not one.
    expect(peinte('background: radial-gradient(90% 90% at 80% 0%, #000, #111);')).toBe(false);
  });
});

describe('style A de la page du module', () => {
  const regles = reglesDe(CSS);
  // the rules of a prelude at the top of the sheet (no media query), or under forced colours
  const corps = (prelude: string, forcees: boolean) =>
    regles
      .filter(
        (r) =>
          r.prelude === prelude && (forcees ? r.contexte.includes(FORCEES) : r.contexte === ''),
      )
      .map((r) => r.corps)
      .join(';');
  const jalon = (cas: string) =>
    `[data-formation] .fx-progression .fx-segments > [data-case='${cas}']::after`;
  /**
   * A length of the rules joined for one prelude, in px (a bare 0 counts): the LAST declaration, the one the cascade
   * keeps (an older rule of the same prelude may say otherwise before it).
   */
  const px = (texte: string, prop: string) => {
    const valeur = [...texte.matchAll(new RegExp(`(?:^|[;\\s])${prop}:\\s*([^;]+)`, 'g'))]
      .at(-1)?.[1]
      ?.trim();
    if (valeur === undefined) throw new Error(`${prop} absent`);
    // a later rem, calc() or !important would win in the browser: never read an older px past it
    const m = /^(-?[\d.]+)(?:px)?$/.exec(valeur);
    if (!m) throw new Error(`${prop} : « ${valeur} » n'est pas une longueur en px`);
    return Number(m[1]);
  };

  it('les etapes faites pleines de son bleu, le chemin derriere elles eclaire ; l ouverte cerclee et creuse', () => {
    expect(corps(jalon('faite'), false)).toMatch(/background: var\(--fx-bleu\)/);
    expect(
      corps("[data-formation] .fx-progression .fx-segments > [data-case='faite']::before", false),
    ).toMatch(/background: var\(--fx-bleu\)/);
    const ouverte = corps(jalon('ouverte'), false);
    expect(ouverte).toMatch(/border: 2px solid var\(--fx-bleu\)/);
    expect(ouverte).not.toMatch(/background/);
    // A milestone to come is a hollow ring: nothing paints the ground under it.
    expect(corps('[data-formation] .fx-progression .fx-segments > span::after', false)).not.toMatch(
      /background/,
    );
    // In forced colours the same reading: done in Highlight, open ringed in Highlight.
    expect(corps(jalon('faite'), true)).toMatch(/background: Highlight/);
    expect(corps(jalon('ouverte'), true)).toMatch(/border-color: Highlight/);
  });

  it('les regles neuves l emportent : la case ne peint plus sa barre, ni en couleurs forcees sa boite', () => {
    const cas = '[data-formation] .fx-progression .fx-segments > span';
    // Without these, the old segment (`.fx-segments > [data-case='faite']`, a bar of his blue) and the old forced box
    // (`.fx-segments > span`, Canvas with a CanvasText border) come back under the line.
    expect(corps(cas, false)).toMatch(/background: none/);
    expect(corps(cas, true)).toMatch(/border: 0/);
    expect(corps(cas, true)).toMatch(/background: none/);
    // The last milestone closes the line: no piece of line after it, and its box is the milestone's own width, so it
    // sits at the very end of the line (flex 1 would leave it at four fifths, a void after it).
    expect(corps(`${cas}:last-child::before`, false)).toMatch(/content: none/);
    expect(corps(`${cas}:last-child`, false)).toMatch(
      new RegExp(`flex: 0 0 ${px(corps(`${cas}::after`, false), 'width')}px`),
    );
  });

  it('chaque jalon centre sur le trait, au demi-pixel ; le trait laisse le meme blanc avant et apres chaque jalon', () => {
    const cas = '[data-formation] .fx-progression .fx-segments > span';
    const trait = corps(`${cas}::before`, false);
    const petit = corps(`${cas}::after`, false);
    const ouvert = corps(jalon('ouverte'), false);
    const milieuTrait = px(trait, 'top') + px(trait, 'height') / 2;
    expect(px(petit, 'top') + px(petit, 'height') / 2).toBe(milieuTrait);
    expect(px(ouvert, 'top') + px(ouvert, 'height') / 2).toBe(milieuTrait);
    // and on the same vertical: the milestones fall at equal intervals
    expect(px(ouvert, 'left') + px(ouvert, 'width') / 2).toBe(
      px(petit, 'left') + px(petit, 'width') / 2,
    );
    // The white between the line and a milestone, after it and before it, for the small one and the ring: all equal,
    // and never zero (a line that crossed a hollow milestone would show through it).
    // between two boxes: the end of the line in the first, the gap of the row, the start of the milestone in the next
    const ligne = corps('[data-formation] .fx-progression .fx-segments', false);
    const ecart = px(ligne, 'gap');
    const apresPetit = px(trait, 'left') - (px(petit, 'left') + px(petit, 'width'));
    const avantPetit = px(trait, 'right') + ecart + px(petit, 'left');
    const apresOuvert =
      px(
        corps(
          "[data-formation] .fx-progression .fx-segments > [data-case='ouverte']::before",
          false,
        ),
        'left',
      ) -
      (px(ouvert, 'left') + px(ouvert, 'width'));
    const avantOuvert =
      px(corps(`${cas}:has(+ [data-case='ouverte'])::before`, false), 'right') +
      ecart +
      px(ouvert, 'left');
    expect(apresPetit).toBeGreaterThan(0);
    expect([avantPetit, apresOuvert, avantOuvert]).toEqual([apresPetit, apresPetit, apresPetit]);
    // The ring, 2 px wider on each side, stays inside the column.
    expect(px(ligne, 'padding-inline')).toBe(-px(ouvert, 'left'));
  });

  it('en couleurs forcees seule la lumiere de l affiche part, jamais l affiche ni sa puce, qui dit la duree', () => {
    expect(corps('[data-formation] .fx-affiche > .fx-plaque-lumiere', true)).toMatch(
      /display: none/,
    );
    const cachees = regles.filter(
      (r) =>
        r.contexte.includes(FORCEES) &&
        /display: none|visibility: hidden|opacity: 0(?![.\d])/.test(r.corps),
    );
    // The poster is `.fx-affiche` AND `.fx-plaque`; its chip lives in `.fx-affiche-parties` and `.fx-affiche-puce`: none
    // may be hidden, nor any child of the poster, except its light. The plate of « Avant de commencer » goes whole.
    expect(
      cachees.filter((r) =>
        auPremierNiveau(r.prelude).some(
          (s) =>
            /\.fx-affiche|\.fx-plaque(?![-\w])/.test(s) &&
            !/\.fx-plaque-lumiere\s*$/.test(s) &&
            !/\.fx-avant|\.fx-plaque-vivante/.test(s),
        ),
      ),
    ).toEqual([]);
  });
});

describe('style A du test de fin de module', () => {
  const regles = reglesDe(CSS);
  const poids = (cible: RegExp) =>
    regles.filter(
      (r) => auPremierNiveau(r.prelude).some((s) => cible.test(s)) && /font-weight/.test(r.corps),
    );

  it('la certitude cochee ne change pas de graisse : son mot ne bouge pas sous le doigt, le contour et le rond la disent', () => {
    expect(poids(/\.fx-certitude-pastille:has\(input:checked\)/)).toEqual([]);
    // the chosen pill still shows: its border takes his blue
    expect(
      regles.some(
        (r) =>
          auPremierNiveau(r.prelude).some((s) =>
            /\.fx-certitude-pastille:has\(input:checked\)/.test(s),
          ) && /border-color: var\(--fx-bleu\)/.test(r.corps),
      ),
    ).toBe(true);
  });

  it('la raison choisie d une erreur garde son gras (corrections et revisions, autre ecran)', () => {
    expect(
      poids(/\.fx-raison-bouton\[aria-pressed='true'\]/).some((r) =>
        /font-weight: 600/.test(r.corps),
      ),
    ).toBe(true);
  });
});

describe('style A de la carte : le filet de plan', () => {
  const regles = reglesDe(CSS);
  const corps = (prelude: string, forcees: boolean) =>
    regles
      .filter(
        (r) =>
          r.prelude === prelude && (forcees ? r.contexte.includes(FORCEES) : r.contexte === ''),
      )
      .map((r) => r.corps)
      .join(';');
  const filet = '[data-formation] .fx-carte-tete > .fx-carte-segments';

  it('une ligne d un point sur toute la colonne, sans trou ni mouvement ; les cartes franchies en bleu ET plus epaisses, la perle sur la sienne', () => {
    expect(corps(filet, false)).toMatch(/width: 100%/);
    expect(corps(filet, false)).toMatch(/gap: 0/);
    const segment = corps(`${filet} > span`, false);
    expect(segment).toMatch(/height: 1px/);
    expect(segment).toMatch(/transition: none/);
    // the state is said by the thickness too, not by a hue alone on a line this thin
    const franchie = corps(`${filet} > [data-etat='franchie']`, false);
    expect(franchie).toMatch(/background: var\(--fx-bleu\)/);
    expect(franchie).toMatch(/height: 2px/);
    // this card, not yet crossed: its first half lit, as thick as the crossed ones
    const courante = corps(`${filet} > [data-etat='courante']::before`, false);
    expect(courante).toMatch(/width: 50%/);
    expect(courante).toMatch(/height: 2px/);
    expect(courante).toMatch(/background: var\(--fx-bleu\)/);
    expect(corps(`${filet} > [data-ici]::after`, false)).toMatch(/background: var\(--fx-bleu\)/);
    // the old rail of the foot is gone: no rule paints a segment outside the plan line
    expect(
      regles.filter(
        (r) =>
          r.contexte === '' &&
          auPremierNiveau(r.prelude).some(
            (s) =>
              /\.fx-carte-segments/.test(s) && !/\.fx-carte-tete > \.fx-carte-segments/.test(s),
          ),
      ),
    ).toEqual([]);
  });

  it('en couleurs forcees la perle garde sa couleur de selection', () => {
    expect(corps(`${filet} > [data-ici]::after`, true)).toMatch(/background: Highlight/);
  });
});

describe('le lecteur au clavier', () => {
  it('l anneau du lecteur est porte par son cadre, que son overflow ne rogne pas', () => {
    const regles = reglesDe(CSS);
    const cadre = regles.find((r) => r.prelude === '[data-formation] .fx-affiche-lecteur');
    // Witness of the cause: the frame clips what passes its box, and the generic ring is drawn outside the box.
    expect(cadre?.corps).toMatch(/overflow: hidden;/);
    expect(regles.find((r) => r.prelude === '[data-formation] :focus-visible')?.corps).toMatch(
      /outline-offset: [1-9]/,
    );
    const anneau = regles.find((r) =>
      r.prelude.includes('.fx-affiche-lecteur:has(iframe:focus-visible)'),
    );
    expect(anneau?.corps).toMatch(/outline: 2px solid var\(--fx-anneau\);/);
  });

  it('l anneau du bouton pose sur l image est porte par l image, jamais par le rond qu il contient', () => {
    const regles = reglesDe(CSS).filter((r) =>
      r.prelude.includes('.fx-affiche-lecture:focus-visible'),
    );
    const portent = regles.filter((r) => /outline: 2px solid var\(--fx-anneau\);/.test(r.corps));
    // The robot reads the ring on the control, its parents or its neighbours, never on what is inside it.
    expect(portent.map((r) => r.prelude)).toEqual([
      '[data-formation] .fx-affiche:has(> .fx-affiche-lecture:focus-visible)',
    ]);
    expect(portent[0]!.corps).toMatch(/outline-offset: 3px;/);
  });
});

/**
 * K8-10 and A1-1: an id of a video lives in parcours.ts only (a public repository must never copy one). Swept over every
 * source of the formation ; the files that already carried such a string before the p9 are named below, a closed list
 * that can only shrink (each must still carry one, so a cleaned file leaves the list).
 */
const RACINES = [
  'lib/pedagogie',
  'components/pedagogie',
  'app/(pedagogie)',
  'app/api/media-pedagogie',
];
const SEULE_SOURCE = 'lib/pedagogie/parcours.ts';
const DETTE = [
  'lib/pedagogie/banques.test.ts',
  'lib/pedagogie/evenements.test.ts',
  'lib/pedagogie/formation-actions.test.ts',
  'lib/pedagogie/lecon/lesson-no-fork.test.ts',
  'lib/pedagogie/lecon/schemas-retires.test.ts',
  'lib/pedagogie/lecons.test.ts',
  'lib/pedagogie/media-cles.test.ts',
  'lib/pedagogie/media-route.test.ts',
  'lib/pedagogie/question-libre.test.ts',
];
const DIX_CHIFFRES = /(['"`])\d{10}\1/;

describe('aucun identifiant de video hors de parcours.ts, dans les quatre racines de la formation', () => {
  const fichiers = RACINES.flatMap((r) =>
    readdirSync(path.join(SRC, r), { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.(tsx?|mjs|json)$/.test(f))
      .map((f) => `${r}/${f.split(path.sep).join('/')}`),
  );
  const porteurs = fichiers.filter((f) =>
    DIX_CHIFFRES.test(readFileSync(path.join(SRC, f), 'utf8')),
  );

  it('le balayage lit les quatre racines, et la seule source en porte', () => {
    expect(fichiers.length).toBeGreaterThan(40);
    expect(fichiers).toContain('lib/pedagogie/vue-parcours.test.ts');
    expect(porteurs).toContain(SEULE_SOURCE);
    // Witness of the sieve, built here so this file never carries one.
    const q = "'";
    expect(DIX_CHIFFRES.test(`${q}${'1'.repeat(10)}${q}`)).toBe(true);
    expect(DIX_CHIFFRES.test(`${q}${'1'.repeat(11)}${q}`)).toBe(false);
  });

  it('aucun fichier neuf ne recopie un identifiant ; la dette ne fait que fondre', () => {
    expect(porteurs.filter((f) => f !== SEULE_SOURCE && !DETTE.includes(f))).toEqual([]);
    expect(DETTE.filter((f) => !porteurs.includes(f))).toEqual([]);
  });
});

describe('module 1 : sa legende dit ce que montre le dessin, la promesse dit la lecon (K3J)', () => {
  /** What the drawing shows: its candles, the level they touch, its blue key cell. */
  const ditLeDessin = (s: string) => /bougie/.test(s) && /\bstop\b/.test(s) && /bleu/.test(s);

  it('la legende nomme les bougies, le stop et la case bleue, sans redire la promesse', () => {
    const legende = COPY['schema-module.independance-education.legende'];
    expect(ditLeDessin(legende)).toBe(true);
    // The turn of the promise (never on the result) is said once, by the promise, beside the drawing.
    expect(legende).not.toMatch(/jamais|résultat/);
    // Witness: the promise itself names no candle, so this guard can fail.
    expect(ditLeDessin(COPY['module.independance-education.promesse'])).toBe(false);
  });
});

/**
 * RP9-6 d: the sieve above reads the four roots of the formation only. Here the whole of apps/web/src, every text file,
 * against the real ids, read in parcours.ts through its API (never copied here): one test file still carries one, a
 * closed list that can only shrink. Outside apps/web/src (docs/, ops/) no test reads: the question of those public
 * files goes to the session (report of W2-A).
 */
const TEXTES = /\.(?:tsx?|mjs|cjs|jsx?|json|md|mdx|css|txt|ya?ml|html|svg)$/;
const DETTE_REELLE = ['lib/pedagogie/evenements.test.ts'];

describe('aucun identifiant reel de video hors de parcours.ts, dans tout apps/web/src', () => {
  const ids = ORDRE.flatMap((id) => moduleParcours(id).videos.map((v) => v.vimeoId));
  const fichiers = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((f) => TEXTES.test(f))
    .map((f) => f.split(path.sep).join('/'));
  const porteurs = fichiers.filter((f) => {
    const texte = readFileSync(path.join(SRC, f), 'utf8');
    return ids.some((id) => id.length >= 6 && texte.includes(id));
  });

  it('le balayage lit tout l arbre, chaque identifiant est un vrai nombre, la seule source en porte (temoins)', () => {
    expect(ids.length).toBeGreaterThan(3);
    expect(ids.filter((i) => !/^\d{6,}$/.test(i))).toEqual([]);
    expect(fichiers).toContain('app/(pedagogie)/formation.css');
    expect(
      fichiers.filter((f) => !RACINES.some((r) => f.startsWith(`${r}/`))).length,
    ).toBeGreaterThan(100);
    expect(porteurs).toContain(SEULE_SOURCE);
  });

  it('aucun autre fichier n en porte ; la dette ne fait que fondre', () => {
    expect(porteurs.filter((f) => f !== SEULE_SOURCE && !DETTE_REELLE.includes(f))).toEqual([]);
    expect(DETTE_REELLE.filter((f) => !porteurs.includes(f))).toEqual([]);
  });
});

describe('RP9-5 et W2-A : l ecran du module place ses parties par leur classe, le dessin sur toute la largeur', () => {
  /** The grid areas set under the module screen by the rank of a child: none may be. */
  const parRang = (texte: string) =>
    reglesDe(texte)
      .filter((r) => /\.fx-module\b/.test(r.prelude) && /grid-area:/.test(r.corps))
      .filter((r) => /:(?:last|first|nth|nth-last)-(?:child|of-type)/.test(r.prelude))
      .map((r) => r.prelude);

  it('aucune zone posee par le rang d un enfant ; le dessin par sa classe (temoin : la regle de la p9 est vue)', () => {
    expect(
      parRang('[data-formation] .fx-module > :last-child { grid-area: schema; }'),
    ).toHaveLength(1);
    expect(parRang(CSS)).toEqual([]);
    const dessin = reglesDe(CSS).find(
      (r) => r.prelude === '[data-formation] .fx-module > .fx-schema',
    );
    expect(dessin?.corps).toMatch(/grid-area: schema;/);
  });

  it('au bureau, l affiche puis les etapes a gauche, l action seule a droite, le dessin sur toute la largeur', () => {
    // The action sits beside the video and the steps under the poster (the right column stood empty on 70 to 80 % of
    // its height otherwise). The screens of the steps left the 360 px column, which would leave the steps alone at
    // right, the same hole.
    // The desktop has two templates by the weight of the action panel, read by `:has()` under the module (after the
    // video, the right column stood empty on 78 to 94 % otherwise): a form in it (heavy), the action at right ; a
    // button alone or nothing (light), the earlier template.
    // The light template follows the step open, which the server writes as `data-panneau` (the template jumped under
    // the hand at each gesture otherwise).
    const zones = reglesDe(CSS)
      .filter(
        (r) =>
          r.prelude.startsWith('[data-formation] .fx-module') &&
          /grid-template-areas:/.test(r.corps) &&
          r.contexte === '@media (min-width: 1280px)',
      )
      .map((r) => [r.prelude, /grid-template-areas:\s*([^;]+);/.exec(r.corps)?.[1]]);
    expect(zones).toEqual([
      [
        '[data-formation] .fx-module',
        "'tete tete' 'affiche action' 'etapes action' 'schema schema'",
      ],
      [
        "[data-formation] .fx-module[data-panneau='leger']",
        "'tete tete' 'affiche etapes' 'action etapes' 'schema schema'",
      ],
    ]);
    // No rule of the module follows its content any more: no `:has(` under `.fx-module`.
    expect(
      reglesDe(CSS)
        .filter(
          (r) => r.prelude.startsWith('[data-formation] .fx-module') && r.prelude.includes(':has('),
        )
        .map((r) => r.prelude),
    ).toEqual([]);
    // The column that held the work is gone at every width: no rule gives it a place of its own.
    const cote = reglesDe(CSS).filter((r) => r.prelude.includes('.fx-module-cote'));
    expect(cote.map((r) => r.corps.trim())).toEqual(['display: contents;']);
  });

  it('de 1024 a 1279 px, une seule colonne (le travail aurait eu 304 px a cote des etapes)', () => {
    // The phone's rule (no context) declares one track ; only a rule of two tracks puts the work beside the steps.
    const deux = reglesDe(CSS).filter(
      (r) =>
        r.prelude === '[data-formation] .fx-module' &&
        /grid-template-columns:\s*minmax\(0, 1fr\) minmax\(/.test(r.corps),
    );
    expect(deux.map((r) => r.contexte)).toEqual(['@media (min-width: 1280px)']);
  });

  // The return of the session is drawn on the waiting screen too, outside a card, an end or a module: there its
  // field drew square and flat, the same fault.
  it('les jetons des cartes vivent aussi sur la fin, l ecran du module et le retour de seance', () => {
    // Without them the answer field of BlocQuestionLibre drew square and flat outside a card.
    for (const prelude of [
      '[data-formation] :is(.fx-carte, .fx-fin, .fx-module, .fx-seance)',
      '.light [data-formation] :is(.fx-carte, .fx-fin, .fx-module, .fx-seance)',
    ]) {
      const regle = reglesDe(CSS).find((r) => r.prelude === prelude);
      expect([prelude, /--fx-carte-rayon:\s*20px;/.test(regle?.corps ?? '')]).toEqual([
        prelude,
        prelude.startsWith('[data-formation]'),
      ]);
      expect([prelude, /--fx-surface-ombre:/.test(regle?.corps ?? '')]).toEqual([prelude, true]);
    }
  });

  it('l auto-evaluation : un plan par objectif, ses trois reponses cote a cote des que la colonne fait 600 px (AUDIT-A et B)', () => {
    const composant = readFileSync(
      path.join(SRC, 'components', 'pedagogie', 'auto-evaluation.tsx'),
      'utf8',
    );
    // The form carries its guard attributes now, Prettier puts each on its own line.
    expect(composant).toMatch(/<form\s+className="fx-porte fx-auto-eval"/);
    const plan = reglesDe(CSS).find(
      (r) => r.prelude === '[data-formation] .fx-auto-eval > .fx-porte-question',
    );
    expect(plan?.corps).toMatch(/background: var\(--fx-plan-fond\);/);
    const cote = reglesDe(CSS).filter(
      (r) =>
        r.prelude === '[data-formation] .fx-auto-eval .fx-porte-options' &&
        r.contexte === '@container (min-width: 600px)',
    );
    expect(cote.map((r) => /grid-template-columns:\s*([^;]+);/.exec(r.corps)?.[1])).toEqual([
      'repeat(3, minmax(0, 1fr))',
    ]);
  });

  it('rien ne reste en vue dans l ecran du module : l action, a droite, peut etre plus haute que l ecran (temoin vu)', () => {
    // The steps sit under the poster, where holding them in view means nothing, and the right column goes to the
    // action, which can be taller than a 1440 x 900 screen.
    // Held at the top, a column taller than a 1440 x 900 screen hid its foot (« Passer cette question », the video
    // gate), which no scroll could bring into view.
    const colles = (texte: string) =>
      reglesDe(texte).filter(
        (r) => /\.fx-module\b|\.fx-module-/.test(r.prelude) && /position: sticky;/.test(r.corps),
      );
    expect(
      colles('[data-formation] .fx-module-action { position: sticky; top: 24px; }'),
    ).toHaveLength(1);
    expect(colles(CSS).map((r) => [r.prelude, r.contexte])).toEqual([]);
  });

  it('PLEIN-ECRAN : la fin compose sa propre largeur, jamais la grille du module', () => {
    // The defect pinned: at 1024 px and wider the end held the test, the corrections and the mirror in
    // the 360 px column of `.fx-module`. The page of the end never carries the module screen's class again ...
    const page = readFileSync(
      path.join(import.meta.dirname, 'formation', 'fin', '[module]', 'page.tsx'),
      'utf8',
    );
    expect(page).toMatch(/className="fx-fin"/);
    expect(page).not.toMatch(/className="[^"]*\bfx-module\b[^"]*"/);
    // ... and no rule gives `.fx-fin` a column of its own.
    const fin = reglesDe(CSS).filter((r) =>
      auPremierNiveau(r.prelude).some((s) => /\.fx-fin$/.test(s)),
    );
    expect(fin.length).toBeGreaterThan(0);
    expect(fin.filter((r) => /grid-template-(columns|areas):/.test(r.corps))).toEqual([]);
    // The corrections sit in ONE column, no longer in the rule they shared with the mirror's self-assessment, whose
    // grid adds columns ; the test is below.
    // The corrections in ONE column at every width, by a rule of their own.
    const de = (cible: RegExp) =>
      reglesDe(CSS).filter((r) => auPremierNiveau(r.prelude).some((s) => cible.test(s)));
    const liste = de(/\.fx-test-corrections ol$/);
    expect(liste.map((r) => [r.prelude, r.contexte])).toEqual([
      ['[data-formation] .fx-test-corrections ol', ''],
    ]);
    expect(liste[0]!.corps).toMatch(/grid-template-columns: minmax\(0, 1fr\);/);
    // The self-assessment left the mirror, its list there with it: no rule of it is left behind.
    expect(de(/\.fx-miroir-(auto|etat)\b/).map((r) => r.prelude)).toEqual([]);
    // Readable: each correction at the size of the body, in the colour of the text, no longer the small grey.
    const li = de(/\.fx-test-corrections li$/);
    expect(li.length).toBe(1);
    expect(li[0]!.corps).toMatch(/\bcolor: var\(--fx-t1\);/);
    expect(li[0]!.corps).toMatch(/\bfont-size: 17px;/);
  });

  it('selon toi et selon tes reponses : deux colonnes egales qui tiennent dans 288 px, leurs mots libres d aller a la ligne', () => {
    const de = (prelude: string) => reglesDe(CSS).filter((r) => r.prelude === prelude);
    const [etats, ...autres] = de('[data-formation] .fx-controle-etats');
    expect([etats?.contexte, autres]).toEqual(['', []]);
    // Never wider than its line (a phone of 320 px leaves it 288 px), the states of both columns on one line.
    expect(etats!.corps).toMatch(/flex: 0 0 min\(100%, 20em\);/);
    expect(etats!.corps).toMatch(/grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
    expect(etats!.corps).toMatch(/grid-template-rows: auto auto;\s+grid-auto-flow: column;/);
    for (const r of reglesDe(CSS).filter((x) => x.prelude.includes('.fx-controle')))
      expect([r.prelude, /white-space: nowrap|overflow: hidden/.test(r.corps)]).toEqual([
        r.prelude,
        false,
      ]);
  });

  it('la reponse repliee d un exemple garde la colonne et le rythme des blocs de la carte', () => {
    // `.fx-carte-repli` sets no margin: without a rule of the card, the block stuck to the one above, off its column.
    const regle = reglesDe(CSS).filter(
      (r) => r.prelude === '[data-formation] .fx-carte-corps > .fx-carte-repli',
    );
    expect(regle.map((r) => [r.contexte, r.corps.trim()])).toEqual([
      ['', 'margin: var(--fx-rythme-texte) auto 0;'],
    ]);
  });

  it('sur papier et sans script, une reponse ou une lecture repliee est ecrite ; a l ecran, la legende attend avec son image', () => {
    const ligne = (s: string) =>
      s.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')').trim();
    const de = (prelude: string) =>
      reglesDe(CSS)
        .filter((r) => ligne(r.prelude) === `[data-formation] ${prelude}`)
        .map((r) => [ligne(r.contexte), ligne(r.corps)]);
    const PLI = ':is(.fx-carte-reponse, .fx-carte-lecture > .fx-carte-repli)';
    const ECRIT = 'display: block; block-size: auto; content-visibility: visible;';
    const papier = '@supports selector(::details-content) | @media print';
    const sansScript = '@supports selector(::details-content) | @media (scripting: none)';
    expect(de(`${PLI}::details-content`)).toEqual([[papier, ECRIT]]);
    expect(de(`${PLI} > summary`)).toEqual([[papier, 'display: none;']]);
    // Without a script no answer can be sent: the reading is there ; the answer of an exercise keeps its button.
    expect(de('.fx-carte-lecture > .fx-carte-repli::details-content')).toEqual([
      [sansScript, ECRIT],
    ]);
    expect(de('.fx-carte-lecture > .fx-carte-repli > summary')).toEqual([
      [sansScript, 'display: none;'],
    ]);
    expect(de('.fx-capture[data-attente]')).toEqual([
      ['@media screen', 'display: none;'],
      ['@media (scripting: none)', 'display: block;'],
    ]);
    // Its place in the card: the rhythm of the blocks, and the link to the minute on a line of its own.
    expect(de('.fx-carte-lecture > .fx-carte-repli')).toEqual([
      ['', 'margin-top: var(--fx-rythme-texte);'],
    ]);
    expect(de('.fx-carte-lecture .fx-carte-revoir')[0]?.[1]).toMatch(/justify-self: start;/);
  });

  it('seule la prochaine etape dit ce qui l ouvre ; les suivantes tiennent sur une ligne, leur condition lue', () => {
    const regle = reglesDe(CSS).find(
      (r) =>
        r.prelude ===
        "[data-formation] .fx-etape[data-etat='fermee'] ~ .fx-etape[data-etat='fermee'] .fx-etape-meta",
    );
    expect(regle?.corps).toMatch(/clip-path: inset\(50%\);/);
    expect(regle?.corps).not.toMatch(/display: none/);
  });
});

/**
 * The layout of module 1 on the phone and the tablet, read on the sheet. The real browser measures the screens.
 */
describe('ECRANS-B : la mise en page du module 1 sur telephone et tablette', () => {
  const corpsDe = (prelude: string, contexte = '') =>
    reglesDe(CSS)
      .filter((r) => r.prelude === prelude && r.contexte === contexte)
      .map((r) => r.corps)
      .join(' ');

  it('l etape ouverte sous l action, avant le dessin ; au bureau, la grille de D3 (a)', () => {
    // The 1280 px template puts the action beside the video ; the phone's order stays the same.
    const zones = (contexte: string) =>
      reglesDe(CSS)
        .filter((r) => r.prelude === '[data-formation] .fx-module' && r.contexte === contexte)
        .map((r) => /grid-template-areas:\s*([^;]+);/.exec(r.corps)?.[1])
        .filter(Boolean);
    expect(zones('')).toEqual(["'tete' 'affiche' 'action' 'etapes' 'schema'"]);
    expect(zones('@media (min-width: 1280px)')).toEqual([
      "'tete tete' 'affiche action' 'etapes action' 'schema schema'",
    ]);
  });

  it('dans sa case de la carte 7, un mot ne passe a la ligne qu a une coupure ecrite, jamais par la cesure du navigateur', () => {
    const corps = corpsDe('[data-formation] .fx-cases-case');
    // The real browser showed what automatic hyphenation does in a narrow case: Chromium cut
    // « re-fais » for no need, and a WebKit without a dictionary cut « recommen / ce » with no hyphen. A word now breaks only
    // at a cut WRITTEN in it (U+00AD, the table `COUPURES_ECRITES` of copy.ts), the same in every engine ; the prefixed form
    // comes first for Safari before 17. `anywhere` stays the last resort: the real-browser measure reports any word it breaks.
    expect(corps).toMatch(/(?:^|[;\s])-webkit-hyphens: manual;\s*hyphens: manual;/);
    expect(corps).not.toMatch(/hyphens: auto/);
    expect(corps).toMatch(/(?:^|[;\s])overflow-wrap: anywhere;/);
    expect(readFileSync(path.join(SRC, 'app', 'layout.tsx'), 'utf8')).toMatch(/<html\s+lang="fr"/);
  });

  it('le heros en deux colonnes a partir de 900 px, des 640 px sur un ecran plus large que haut', () => {
    const deux = reglesDe(CSS)
      .filter(
        (r) =>
          /^\[data-formation\] \.fx-heros(?: > :first-child)?$/.test(r.prelude) &&
          /grid-template-columns:|order:/.test(r.corps),
      )
      .map((r) => [r.prelude, r.contexte]);
    const contexte = '@media (min-width: 900px), (min-width: 640px) and (orientation: landscape)';
    expect(deux).toEqual([
      ['[data-formation] .fx-heros', contexte],
      ['[data-formation] .fx-heros > :first-child', contexte],
    ]);
  });

  it('le + des profils de la carte 2 a toutes les largeurs ; sur une surface etroite, la puce sous le nom', () => {
    const plus = reglesDe(CSS).filter((r) => r.prelude === '[data-formation] .fx-profil-plus');
    expect(plus.filter((r) => /display:\s*none/.test(r.corps)).map((r) => r.contexte)).toEqual([]);
    const px = (prelude: string, motif: RegExp) => Number(motif.exec(corpsDe(prelude))?.[1]);
    const droitePlus = px('[data-formation] .fx-profil-plus', /(?:^|[;\s])right: (\d+)px;/);
    const largeurPlus = px('[data-formation] .fx-profil-plus', /(?:^|[;\s])width: (\d+)px;/);
    expect([droitePlus, largeurPlus]).toEqual([16, 28]);
    // Narrow, the chip of the minute in the flow under the name, above the stretch of the button ;
    // the name keeps clear of the "+" alone (16 + 28), never of the chip (an earlier version kept 122 px, 62 px of
    // name at 320).
    const puce = corpsDe('[data-formation] .fx-profil-puce');
    expect(puce).not.toMatch(/position:\s*absolute/);
    expect(puce).toMatch(/(?:^|[;\s])position: relative;/);
    expect(puce).toMatch(/(?:^|[;\s])grid-row: 2;/);
    const reserve = px('[data-formation] .fx-profil-nom', /(?:^|[;\s])padding-right: (\d+)px;/);
    expect(reserve).toBeGreaterThanOrEqual(droitePlus + largeurPlus);
    expect(reserve).toBeLessThanOrEqual(droitePlus + largeurPlus + 16);
    // From 640 px of surface the chip goes back to the top right, out of the grid lines (an absolute box placed on row 2
    // would take row 2 as its containing block).
    const large = corpsDe(
      '[data-formation] .fx-profil-puce',
      '@container fx-surface (min-width: 640px)',
    );
    expect(large).toMatch(/(?:^|[;\s])position: absolute;/);
    expect(large).toMatch(/(?:^|[;\s])grid-row: auto;/);
  });

  // The words of card 5 were drawn in an SVG and shrank with it, so two tests measured their units at every
  // width. They are HTML now: one size, the running text of a drawing, on every surface.
  it('point 5 : les mots de la carte 5 sont en HTML, au corps (17 px), et rien ne les rapetisse', () => {
    const dessin = readFileSync(
      path.join(
        SRC,
        'components',
        'pedagogie',
        'carte',
        'schemas',
        'celui-qui-a-analyse-et-toi.tsx',
      ),
      'utf8',
    );
    expect(dessin).not.toMatch(/<text|fontSize/);
    expect(dessin.match(/className="fx-recul-mot"/g)).toHaveLength(6);
    const tailles = reglesDe(CSS).filter(
      (r) =>
        /\.fx-recul-(?:mot|suit|champ|scenes|temps|plan)(?![\w-])/.test(r.prelude) &&
        /(?:^|[;\s])(?:font|font-size|zoom|scale):|scale[XY]?\(/.test(r.corps),
    );
    expect(tailles.map((r) => [r.prelude, r.contexte])).toEqual([
      ['[data-formation] .fx-recul-mot', ''],
    ]);
    expect(/(?:^|[;\s])font-size: ([^;]+);/.exec(tailles[0]!.corps)?.[1]).toBe(
      'var(--fx-sch-courant)',
    );
    expect(
      /(?:^|[;\s])--fx-sch-courant: (\d+)px;/.exec(corpsDe('[data-formation] .fx-carte'))?.[1],
    ).toBe('17');
  });

  /** « correction » is written in his zone, and under his map where the zone is too short: nothing ever crosses it. */
  it('point 5 bis : « correction » tient dans sa zone, hors des bougies et de la courbe, loin de la limite, a chaque largeur', () => {
    const dessinDe5 = readFileSync(
      path.join(
        import.meta.dirname,
        '..',
        '..',
        'components',
        'pedagogie',
        'carte',
        'schemas',
        'celui-qui-a-analyse-et-toi.tsx',
      ),
      'utf8',
    );
    const CORRECTION = "[data-formation] .fx-recul-mot[data-mot='correction']";
    const [champ, mot] = [corpsDe('[data-formation] .fx-recul-champ'), corpsDe(CORRECTION)];
    const ratio = /(?:^|[;\s])aspect-ratio: (\d+) \/ (\d+);/.exec(champ);
    expect([Number(ratio?.[1]), Number(ratio?.[2])]).toEqual([CHAMP.largeur, CHAMP.hauteur]);
    const cote = Number(/(?:^|[;\s])margin: 0 ([\d.]+)%;/.exec(champ)?.[1]) / 100;
    // Its end is at a share of the field, the same at every width ; the sentence of the drawing places it.
    expect(mot).toMatch(/right: var\(--fx-recul-mot-x\);/);
    const DROITE = Number(/const COUPE_DU_MOT = (\d+);/.exec(dessinDe5)?.[1]);
    expect(DROITE).toBeGreaterThan(0);
    expect(mot).toMatch(/top: calc\(var\(--fx-recul-zone\) \+ var\(--fx-recul-zone-h\) \/ 2\);/);
    const haut =
      (17 * Number(/line-height: ([\d.]+);/.exec(corpsDe('[data-formation] .fx-recul-mot'))?.[1])) /
      2;
    // 85 px of word (17 px, 600), measured in the browser.
    const LARGE = 85;
    // And air on both sides of it: it touches neither the candle before it nor the curve after it, at 320 too.
    const AIR = 5;
    // One place, at every width: never moved under the map, next to the limit.
    expect(
      reglesDe(CSS)
        .filter((r) => r.prelude === CORRECTION)
        .map((r) => r.contexte),
    ).toEqual(['']);
    const fautes: string[] = [];
    for (let s = 256; s < 760; s++) {
      const k = (s * (1 - 2 * cote)) / CHAMP.largeur;
      const milieu = ((ZONE.haut + ZONE.bas) / 2) * k;
      const droite = DROITE * k;
      const dessus = (x: number, y: number) =>
        x * k > droite - LARGE - AIR && x * k < droite + AIR && y * k > milieu - haut;
      if (milieu + haut > LIMITE * k - 10) fautes.push(`${s} px : limite`);
      if (droite - LARGE < 0) fautes.push(`${s} px : bord`);
      if (BOUGIES.some((b) => dessus(b.x + CHAMP.demi, b.bas))) fautes.push(`${s} px : bougie`);
      SCENARIO.slice(1).forEach(([x, y], i) => {
        const [xa, ya] = SCENARIO[i]!;
        for (let p = 0; p <= 1; p += 0.05)
          if (dessus(xa + (x - xa) * p, ya + (y - ya) * p)) fautes.push(`${s} px : courbe`);
      });
    }
    expect([...new Set(fautes)]).toEqual([]);
  });
});

describe('GRAND-ECRAN (G1) : au-dessus de 1800 px, le module et la fin prennent l ecran, les cartes gardent leur colonne', () => {
  // Prettier breaks a long value over several lines: values are compared flattened.
  const plat = (s: string) => s.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')');
  // The page takes the whole width of a wide screen: at 1920 to 2560 px it stayed at 1180 px.
  it('la page s elargit a partir de 1800 px, seulement la ou vit le module ou la fin', () => {
    const larges = reglesDe(CSS).filter(
      (r) =>
        auPremierNiveau(r.prelude).some((s) => /\.fx-page(?![\w-])/.test(s)) &&
        /(?:^|[;\s])width:/.test(r.corps),
    );
    expect(larges.map((r) => [r.prelude, r.contexte])).toEqual([
      ['[data-formation] .fx-page', ''],
      ['[data-formation] .fx-page:has(.fx-module, .fx-fin)', '@media (min-width: 1800px)'],
      ['[data-formation] .fx-page:has(.fx-module)', '@media (min-width: 1800px)'],
    ]);
    expect(larges[0]?.corps).toMatch(
      /(?:^|[;\s])width: min\(100% - 2 \* var\(--fx-marge\), 1180px\);/,
    );
    expect(larges[1]?.corps).toMatch(
      /(?:^|[;\s])width: min\(100% - 2 \* var\(--fx-marge\), 1600px\);/,
    );
  });

  it('la page du module se borne a la hauteur de l ecran, l appel reste au premier ecran', () => {
    // At 1920 x 900 the poster of 1 200 x 675 pushed « Revoir la vidéo » to 917-969 px. The page, not the poster, is held:
    // a poster held alone left 244 px of void before the steps. Never under the 1180 px of before.
    const pageModule = reglesDe(CSS).find(
      (r) => r.prelude === '[data-formation] .fx-page:has(.fx-module)',
    );
    expect(plat(pageModule?.corps ?? '')).toMatch(
      /(?:^|[;\s])width: min\(100% - 2 \* var\(--fx-marge\), 1600px, max\(1180px, calc\(\(100svh - 340px\) \* 16 \/ 9 \+ 400px\)\)\);/,
    );
    // 400 px is the steps' column and its gap, the poster takes the rest of the page.
    const grille = reglesDe(CSS).find(
      (r) =>
        r.prelude === '[data-formation] .fx-module' && r.contexte === '@media (min-width: 1280px)',
    );
    expect(grille?.corps).toMatch(
      /grid-template-columns: minmax\(0, 1fr\) minmax\(300px, 360px\);/,
    );
    expect(grille?.corps).toMatch(/column-gap: 40px;/);
    // The ratio of the plate shown on the first screen (.fx-plaque), not of the player opened on a click.
    expect(reglesDe(CSS).find((r) => r.prelude === '[data-formation] .fx-plaque')?.corps).toMatch(
      /aspect-ratio: 16 \/ 9;/,
    );
    // The old bound on the poster alone is gone.
    expect(
      reglesDe(CSS).filter(
        (r) =>
          r.prelude === '[data-formation] .fx-module > .fx-affiche' && /max-width:/.test(r.corps),
      ),
    ).toEqual([]);
  });

  it('une citation du miroir garde une mesure de lecture, quelle que soit sa taille', () => {
    const mesure = reglesDe(CSS)
      .filter(
        (r) => r.prelude === '[data-formation] .fx-miroir-reponse' && /max-width:/.test(r.corps),
      )
      .map((r) => [r.contexte, /max-width: ([^;]+);/.exec(r.corps)?.[1]]);
    expect(mesure).toEqual([['', '32em']]);
    // At 32em a short answer ended on two words alone ; its lines are evened.
    expect(
      reglesDe(CSS).find((r) => r.prelude === '[data-formation] .fx-miroir-reponse')?.corps,
    ).toMatch(/text-wrap: pretty;/);
  });

  it('la legende d un dessin garde la mesure de lecture, meme sous un dessin de 1600 px', () => {
    const legende = (prelude: string) =>
      reglesDe(CSS)
        .filter((r) => r.prelude === prelude && /max-width:/.test(r.corps))
        .map((r) => [r.contexte, /max-width: ([^;]+);/.exec(r.corps)?.[1]]);
    // Written plain (a drawing's rules take no token but its colours), equal to the formation's reading measure.
    const lecture = /--fx-lecture: (\d+)px;/.exec(CSS)?.[1];
    expect(lecture).toBe('680');
    expect(legende('[data-formation] .fx-schema-legende')).toEqual([['', `${lecture}px`]]);
    // The grid's caption is pushed 88 px right under its row labels: the measure is the text's, not the box's.
    const grille = legende("[data-formation] .fx-schema[data-schema='grille'] .fx-schema-legende");
    expect(grille.map(([, v]) => v)).toEqual([`${Number(lecture) + 88}px`]);
  });

  it('seules la fin et la page d une minute de la video portent ces classes : une carte ne s elargit jamais', () => {
    // The class token anywhere in the code (a className, cn(), a template), comments set aside.
    const sansCommentaires = (s: string) =>
      s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    const porte = (s: string) => /(?<![\w-])fx-(?:module|fin)(?![\w-])/.test(sansCommentaires(s));
    expect([
      porte("cn('fx-fin', x)"),
      porte('`fx-module ${x}`'),
      porte('fx-module-tete'),
      porte('// fx-fin'),
    ]).toEqual([true, true, false, false]);
    const porteurs = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f))
      .map((f) => f.split(path.sep).join('/'))
      .filter((f) => porte(readFileSync(path.join(SRC, f), 'utf8')));
    // The video page at a minute takes the width of the end of the module (`fx-fin`), where he comes from ;
    // it is a player page, never a card: the rule « a card never widens » holds.
    expect(porteurs.sort()).toEqual([
      'app/(pedagogie)/formation/fin/[module]/page.tsx',
      'app/(pedagogie)/formation/video/[module]/page.tsx',
    ]);
  });

  it('sur telephone, Commencer suit la promesse, la pile se borne a la hauteur, rien n est tenu au-dessus de la barre', () => {
    // Holding the call above the bar faded the promise out on 43 of 65 phone sizes. Nothing is held.
    expect(
      reglesDe(CSS).filter(
        (r) => /\.fx-entree/.test(r.prelude) && /position: sticky;/.test(r.corps),
      ),
    ).toEqual([]);
    const regle = (prelude: string, contexte: string) =>
      reglesDe(CSS).find((r) => r.prelude === prelude && r.contexte === contexte)?.corps ?? '';
    // Title, promise, call, then the first sentence of the risk, in the markup, at every width.
    const PAGE = readFileSync(
      path.join(SRC, 'app', '(pedagogie)', 'formation', 'page.tsx'),
      'utf8',
    );
    const entree = PAGE.slice(PAGE.indexOf('function Entree('));
    const risque = entree.indexOf('<RisqueEnVue');
    for (const avant of [
      'className="fx-ligne-titre"',
      "COPY['entree.promesse']",
      '<CommencerAvant',
      '<EntreeCommencer',
    ]) {
      expect(entree.indexOf(avant), avant).toBeGreaterThan(-1);
      expect(entree.indexOf(avant), avant).toBeLessThan(risque);
    }
    // The pile fills its column (a pile with auto margins and only absolute content collapses to 0: measured) and is held by
    // the small height ; the text above the call grows with the width (25vw), one line more under 360 px.
    const pile = regle('[data-formation] .fx-entree .fx-pile', '@media (max-width: 639px)');
    expect(pile).toMatch(/(?:^|[;\s])width: 100%;/);
    expect(pile).toMatch(
      /max-width: max\(96px, calc\(\(100svh - 25vw - 400px\) \* 16 \/ 9 \+ 39px\)\);/,
    );
    expect(pile).toMatch(/margin-inline: auto;/);
    // Measured against the bottom bar and the entry's text (the promise had grown a sentence, the bound had not
    // followed: the call sat under the bar on 23 of 132 phone sizes).
    // Three steps now: 400 from 375 px, 426 under 375 px, 454 under 360 px (it was 430 under 360 px, and nothing
    // between). They sit on the safe side of the real line breaks of the promise (between 367 and 374 px, between 340 and
    // 350 px): never a call under the bar, sometimes more air than 12 px. Left, and said in the sheet: a screen of 568 px
    // tall and less, 340 px wide and less (11 px of air, then the bar bites the call at 548 px tall).
    // The measure: a16/atelier-borne.mjs.
    expect(regle('[data-formation] .fx-entree .fx-pile', '@media (max-width: 374px)')).toMatch(
      /max-width: max\(96px, calc\(\(100svh - 25vw - 426px\) \* 16 \/ 9 \+ 39px\)\);/,
    );
    expect(regle('[data-formation] .fx-entree .fx-pile', '@media (max-width: 359px)')).toMatch(
      /max-width: max\(96px, calc\(\(100svh - 25vw - 454px\) \* 16 \/ 9 \+ 39px\)\);/,
    );
    expect(
      regle(
        '[data-formation] .fx-entree .fx-pile',
        '@media (max-width: 639px) and (max-height: 800px)',
      ),
    ).toMatch(/--fx-pile-haut: 10px;/);
    // The hero's gap tightened with the ranks (16 px instead of 24), part of the measured bound.
    expect(
      regle(
        '[data-formation] .fx-entree.fx-heros',
        '@media (max-width: 639px) and (max-height: 800px)',
      ),
    ).toMatch(/(?:^|[;\s])gap: 16px;/);
    // A16 (product decision: the classic bar). The bound was measured against the bar (56 px)
    // AND the Formation round that rose 31 px above it (27 px and a 4 px ring): 87 px in all. The round is gone, the bar
    // keeps its 56 px. The bound was measured again against the bar alone (the three constants above). If the bar's
    // cell changes, or the text above the call (the sentence grows the day a second module is published), the bound must
    // be measured again: the real-browser tool now refuses an entry whose call ends less than 12 px above the bar
    // (ecart_barre), on a screen of 600 px tall or more.
    const GLOBAL = readFileSync(path.join(SRC, 'app', 'globals.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    expect(GLOBAL).not.toMatch(/formation-tab-rond/);
    const cellule =
      /\[data-slot='app-bottom-nav'\] > :is\(a, button\) \{([^}]*)\}/.exec(GLOBAL)?.[1] ?? '';
    expect(/(?:^|[;\s])height: ([^;]+);/.exec(cellule)?.[1]).toBe('3.5rem');
    // The plate's chip wrapped past a plate under 200 px: it goes there (said again under « Ton parcours »).
    expect(regle('[data-formation] .fx-entree .fx-pile-devant', '')).toMatch(
      /container: fx-pile-devant \/ inline-size;/,
    );
    expect(
      regle(
        '[data-formation] .fx-entree .fx-pile-devant .fx-affiche-puce',
        '@container fx-pile-devant (max-width: 199px)',
      ),
    ).toMatch(/display: none;/);
  });

  it('algorithmes tient sur une ligne au bout de sa bande, jamais coupe, a 320 aussi', () => {
    // Card 4 at 320: the word, 100 px, ends at 6 % of the right edge of a field of 256 px: it has 240 px on its line, and
    // stands whole where its band is level.
    // Its soft hyphen stays in the copy, for a reader of 400 % of zoom ; a name of a band is never cut on two lines.
    const nom = COPY['schema.placement-ou-trading.algorithmes'];
    expect(nom).toBe(`algo${String.fromCodePoint(0xad)}rithmes`);
    const DESSIN = readFileSync(
      path.join(SRC, 'components', 'pedagogie', 'carte', 'schemas', 'placement-ou-trading.tsx'),
      'utf8',
    );
    expect(DESSIN).toMatch(/const ACTEURS = \[[^\]]*'algorithmes'[^\]]*\] as const;/);
    const regles = reglesDe(CSS).filter(
      (r) => /\.fx-arene-nom$/.test(r.prelude) && r.contexte === '',
    );
    expect(regles.some((r) => /white-space: nowrap;/.test(r.corps))).toBe(true);
    const derniere = (propriete: string) =>
      regles
        .filter((r) => r.prelude === '[data-formation] .fx-arene-nom')
        .map((r) => new RegExp(`(?:^|[;\\s])${propriete}: ([^;]+);`).exec(r.corps)?.[1])
        .filter(Boolean)
        .at(-1);
    expect(derniere('white-space')).toBe('nowrap');
    expect(derniere('right')).toBe('6%');
    expect(derniere('left')).toBe('auto');
  });

  it('le pied de page suit les bords de la page, la page plus ses 16 px, a chaque palier, sans :has() imbrique', () => {
    const GLOBAL = readFileSync(path.join(SRC, 'app', 'globals.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    const pied = reglesDe(GLOBAL)
      .filter((r) => /data-formation/.test(r.prelude) && /legal-footer-inner/.test(r.prelude))
      .map((r) => [
        r.contexte,
        r.prelude.replace(/\s+/g, ' '),
        /(?:^|[;\s])width: ([^;]+);/.exec(plat(r.corps))?.[1],
        /max-width: none;/.test(r.corps),
      ]);
    // Every width derived from its source, never written twice. The footer's px-4 is 1rem a
    // side (Tailwind v4), the page's margin is 24 px from 640 and 32 px from 1024, its cap 1180 then 1600 px, the module's
    // page held by the screen's height.
    expect(readFileSync(path.join(SRC, 'components', 'legal', 'legal-footer.tsx'), 'utf8')).toMatch(
      /data-slot="legal-footer-inner"\s+className="mx-auto flex w-full max-w-6xl [^"]*\bpx-4\b/,
    );
    const marge = (contexte: string) =>
      Number(
        /--fx-marge: (\d+)px;/.exec(
          reglesDe(CSS).find(
            (r) => r.prelude === '[data-formation] .fx-page' && r.contexte === contexte,
          )?.corps ?? '',
        )?.[1],
      );
    const [m640, m1024] = [marge('@media (min-width: 640px)'), marge('@media (min-width: 1024px)')];
    expect([m640, m1024]).toEqual([24, 32]);
    const borne = /max\(1180px, calc\([^;]*\)\)(?=\);)/.exec(
      plat(
        reglesDe(CSS).find((r) => r.prelude === '[data-formation] .fx-page:has(.fx-module)')
          ?.corps ?? '',
      ),
    )?.[0];
    expect(borne).toBe('max(1180px, calc((100svh - 340px) * 16 / 9 + 400px))');
    const tous = "body:has([data-formation] .fx-page) [data-slot='legal-footer-inner']";
    expect(pied).toEqual([
      ['@media (min-width: 640px)', tous, `min(100% - ${2 * m640}px + 2rem, 1180px + 2rem)`, true],
      [
        '@media (min-width: 1024px)',
        tous,
        `min(100% - ${2 * m1024}px + 2rem, 1180px + 2rem)`,
        false,
      ],
      [
        '@media (min-width: 1800px)',
        "body:has([data-formation] .fx-page .fx-fin) [data-slot='legal-footer-inner']",
        `min(100% - ${2 * m1024}px + 2rem, 1600px + 2rem)`,
        false,
      ],
      [
        '@media (min-width: 1800px)',
        "body:has([data-formation] .fx-page .fx-module) [data-slot='legal-footer-inner']",
        `min(100% - ${2 * m1024}px + 2rem, 1600px + 2rem, ${borne} + 2rem)`,
        false,
      ],
    ]);
    // A :has() inside a :has() is invalid CSS: the browser would drop the whole rule without a word.
    const imbriques = reglesDe(GLOBAL)
      .map((r) => r.prelude)
      .filter((p) => /:has\([^()]*(?:\([^()]*\)[^()]*)*:has\(/.test(p));
    expect(imbriques).toEqual([]);
  });
});

describe('la regle de style de la ligne au-dessus de la video, rien ne chevauche a 320 et a 375 px', () => {
  // Every rule that names the line, whatever its context: a later one could reshape it without a word.
  const toutes = reglesDe(CSS).filter((r) => r.prelude.includes('fx-affiche-avant'));
  const regle = toutes.find((r) => r.prelude === '[data-formation] .fx-affiche-avant');

  it('la regle de la ligne existe une fois, dans la formation et sans contexte (temoin : la regle est vue)', () => {
    expect(
      reglesDe('[data-formation] .fx-affiche-avant { margin: 0; }').filter((r) =>
        r.prelude.includes('fx-affiche-avant'),
      ),
    ).toHaveLength(1);
    expect(toutes).toHaveLength(1);
    expect(regle).toBeDefined();
    expect(regle!.contexte).toBe('');
  });

  it('la couleur de la ligne est un jeton existant, jamais une valeur ecrite : le gris de la promesse', () => {
    const corps = regle!.corps;
    expect([...corps.matchAll(/(?:^|[;\s])color:\s*([^;]+);/g)].map((m) => m[1])).toEqual([
      'var(--fx-t2)',
    ]);
    expect(corps).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    const chapo = reglesDe(CSS).find((r) => r.prelude === '[data-formation] .fx-chapo');
    expect(/(?:^|[;\s])color:\s*([^;]+);/.exec(chapo!.corps)?.[1]).toBe('var(--fx-t2)');
  });

  it('rien ne chevauche : ni position, ni hauteur ou largeur fixe, ni ligne tenue, ni marge negative, ni masque', () => {
    const corps = toutes.map((r) => r.corps).join('\n');
    // Witnesses: the pattern sees each of these, and sees none of the lines the rule writes.
    const interdit =
      /(?:^|[;\s{])(?:position|float|transform|translate|inset|top|right|bottom|left|height|min-height|max-height|width|display|visibility|opacity|overflow|clip-path)\s*:|white-space:\s*nowrap|margin[a-z-]*:\s*-/;
    for (const faute of [
      'position: absolute;',
      'height: 24px;',
      'width: 320px;',
      'min-height: 4em;',
      'display: none;',
      'overflow: hidden;',
      'white-space: nowrap;',
      'margin-top: -8px;',
    ])
      expect(interdit.test(`a { ${faute} }`)).toBe(true);
    for (const permis of ['max-width: 34em;', 'min-width: 0;', 'line-height: 24px;'])
      expect(interdit.test(`a { ${permis} }`)).toBe(false);
    expect(corps).not.toMatch(interdit);
  });

  it('la ligne se lit sur un telephone : 16 px au moins, interligne de 1,5, mesure de la promesse, coupe partout', () => {
    const corps = regle!.corps;
    const taille = Number(/(?:^|[;\s])font-size:\s*(\d+)px;/.exec(corps)?.[1]);
    const interligne = Number(/(?:^|[;\s])line-height:\s*(\d+)px;/.exec(corps)?.[1]);
    expect(taille).toBeGreaterThanOrEqual(16);
    expect(interligne / taille).toBeGreaterThanOrEqual(1.5);
    // The measure is the promise's (34em), bounded by the box so a narrow head never gets a longer line.
    const chapo = reglesDe(CSS).find((r) => r.prelude === '[data-formation] .fx-chapo');
    expect(/max-width:\s*(\S+);/.exec(chapo!.corps)?.[1]).toBe('34em');
    expect(corps).toMatch(/max-width:\s*min\(34em, 100%\);/);
    // `anywhere` lets the box shrink under a long word ; `break-word` would not (its min-content stays the word).
    expect(corps).toMatch(/min-width:\s*0;/);
    expect(corps).toMatch(/overflow-wrap:\s*anywhere;/);
    expect(corps).toMatch(/(?:^|[;\s])margin:\s*0;/);
  });
});
