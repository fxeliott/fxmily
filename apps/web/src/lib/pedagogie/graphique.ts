/**
 * The real chart of a card (`::: graphique`): real candles and the few marks that say where to look. One reader for the
 * app and for the loader of the course (scripts/pedagogie/lib/dessins.mjs imports this very file), so nothing here
 * imports anything. Pure: the block is read, refused by name, then laid out ; the component only draws.
 *
 * The block: its attributes (`id`, `paire`, `unite`, `prix`: where the candles were read), its legend in plain lines,
 * then lines that open with `@`:
 *   @bougies o,h,l,c o,h,l,c ...    whole numbers, on one or several lines ; only their ratios count, no price is shown
 *   @zone <from> <high> <low> <word>        @trait <from> <price> [word]
 *   @origine <vente|achat> <candle>         @poussee <from> <to> <word>
 *   @chemin <rank>,<price> ... [word]       @position <achat|vente> <from> <entry> <stop> <exit>
 *   @bougie <candle | from-to> <word>
 * A candle is named by its rank, the first one 1 ; a planned path may go past the last one. A still that shows neither
 * its pair nor its unit is said so (`paire=inconnue`, `unite=inconnue`): nothing is written on the chart, never a guess.
 *
 * A question may carry one too, written whole in its bank item (`lireGraphiqueDeQuestion`, at the foot).
 */
export const UNITES_GRAPHIQUE = ['W1', 'D1', 'H4', 'H1'] as const;
/** `video`: read off the pixels of a still of the video ; `histdata`: the 1-minute prices of HistData. */
export const PRIX_GRAPHIQUE = ['video', 'histdata'] as const;
export const INCONNUE = 'inconnue';
export const ATTRIBUTS_GRAPHIQUE = ['id', 'paire', 'unite', 'prix'] as const;
export const BORNES_GRAPHIQUE = {
  bougiesMin: 8,
  bougiesMax: 90,
  reperesMax: 8,
  /** A word on the chart, in signs. */
  motMax: 22,
  legendeMax: 240,
  prixMax: 99_999,
  /** How far past the last candle a planned path may go, in candles. */
  futurMax: 30,
  /** A path is a few strokes, never a drawing. */
  pointsMax: 6,
} as const;
/** The words of a position, laid out here ; copy.ts writes the same three, a test compares them. */
export const MOTS_POSITION = { entree: 'entrée', stop: 'stop', sortie: 'sortie' } as const;

export type Ohlc = readonly [ouvre: number, haut: number, bas: number, ferme: number];
export type Repere =
  | { sorte: 'zone'; de: number; haut: number; bas: number; mot: string }
  | { sorte: 'trait'; de: number; prix: number; mot: string }
  | { sorte: 'origine'; sens: 'vente' | 'achat'; rang: number }
  | { sorte: 'poussee'; de: number; a: number; mot: string }
  | { sorte: 'chemin'; points: readonly (readonly [rang: number, prix: number])[]; mot: string }
  | {
      sorte: 'position';
      sens: 'vente' | 'achat';
      de: number;
      entree: number;
      stop: number;
      sortie: number;
    }
  | { sorte: 'bougie'; de: number; a: number; mot: string };
export interface Graphique {
  readonly id: string;
  /** Null: the still does not say it. */
  readonly paire: string | null;
  readonly unite: (typeof UNITES_GRAPHIQUE)[number] | null;
  readonly legende: string;
  readonly bougies: readonly Ohlc[];
  readonly reperes: readonly Repere[];
}

const ENTIER = /^\d{1,6}$/;
const lu = (mot: string | undefined) => (ENTIER.test(mot ?? '') ? Number(mot) : NaN);

/** One mark, or why it is refused. */
function lireRepere(cle: string, mots: readonly string[], n: number): Repere | string {
  const rang = (v: number) => v >= 1 && v <= n;
  const prix = (...v: number[]) => v.every((p) => p >= 0 && p <= BORNES_GRAPHIQUE.prixMax);
  const [a, b, c] = mots;
  if (cle === 'zone') {
    const [de, haut, bas] = [lu(a), lu(b), lu(c)];
    const mot = mots.slice(3).join(' ');
    return rang(de) && prix(haut, bas) && haut > bas && mot
      ? { sorte: 'zone', de, haut, bas, mot }
      : 'zone : bougie, haut, bas, mot';
  }
  if (cle === 'trait') {
    const [de, p] = [lu(a), lu(b)];
    return rang(de) && prix(p)
      ? { sorte: 'trait', de, prix: p, mot: mots.slice(2).join(' ') }
      : 'trait : bougie, prix';
  }
  if (cle === 'origine') {
    const r = lu(b);
    return (a === 'vente' || a === 'achat') && rang(r) && mots.length === 2
      ? { sorte: 'origine', sens: a, rang: r }
      : 'origine : vente ou achat, bougie';
  }
  if (cle === 'poussee') {
    const [de, fin] = [lu(a), lu(b)];
    const mot = mots.slice(2).join(' ');
    return rang(de) && rang(fin) && de < fin && mot
      ? { sorte: 'poussee', de, a: fin, mot }
      : 'poussee : bougie de depart, bougie de fin, mot';
  }
  if (cle === 'chemin') {
    const points: [number, number][] = [];
    let i = 0;
    for (; i < mots.length; i++) {
      const m = /^(\d{1,3}),(\d{1,6})$/.exec(mots[i]!);
      if (!m) break;
      points.push([Number(m[1]), Number(m[2])]);
    }
    const avance = points.every(([r], k) => k === 0 || r > points[k - 1]![0]);
    return points.length >= 2 &&
      points.length <= BORNES_GRAPHIQUE.pointsMax &&
      avance &&
      points[0]![0] >= 1 &&
      points.at(-1)![0] <= n + BORNES_GRAPHIQUE.futurMax &&
      prix(...points.map(([, p]) => p))
      ? { sorte: 'chemin', points, mot: mots.slice(i).join(' ') }
      : 'chemin : deux a six points bougie,prix qui avancent';
  }
  if (cle === 'position') {
    const [de, entree, stop, sortie] = [lu(b), lu(c), lu(mots[3]), lu(mots[4])];
    const ordre =
      a === 'achat' ? stop < entree && entree < sortie : sortie < entree && entree < stop;
    return (a === 'achat' || a === 'vente') &&
      mots.length === 5 &&
      rang(de) &&
      prix(entree, stop, sortie) &&
      ordre
      ? { sorte: 'position', sens: a, de, entree, stop, sortie }
      : 'position : achat ou vente, bougie, entree, stop, sortie, dans cet ordre de prix';
  }
  if (cle === 'bougie') {
    const m = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(a ?? '');
    const [de, fin] = m ? [Number(m[1]), Number(m[2] ?? m[1])] : [NaN, NaN];
    const mot = mots.slice(1).join(' ');
    return rang(de) && rang(fin) && de <= fin && mot
      ? { sorte: 'bougie', de, a: fin, mot }
      : 'bougie : son rang, ou de-a, puis son mot';
  }
  return `repere inconnu : ${cle}`;
}

const lignesDe = (texte: string) =>
  texte
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** The words of the block a member reads: its lines without `@`. The length of the course counts these alone. */
export const legendeGraphique = (texte: string): string =>
  lignesDe(texte)
    .filter((l) => !l.startsWith('@'))
    .join(' ');

/**
 * The block as a chart, and everything that refuses it: a chart is drawn only when nothing does. A card always says what to
 * look at ; over a question (`sansLegende`) the statement does, and the legend may be left out.
 */
export function lireGraphique(
  attributs: Readonly<Record<string, string>>,
  texte: string,
  sansLegende = false,
): { readonly graphique: Graphique | null; readonly fautes: readonly string[] } {
  const B = BORNES_GRAPHIQUE;
  const fautes: string[] = [];
  const id = attributs['id'] ?? '';
  const paire = attributs['paire'] === INCONNUE ? null : (attributs['paire'] ?? '');
  const unite =
    attributs['unite'] === INCONNUE ? null : UNITES_GRAPHIQUE.find((u) => u === attributs['unite']);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) fautes.push('graphique sans id');
  // Six letters, or three: he reads the dollar index (DXY) beside a pair.
  if (paire !== null && !/^[A-Z]{3}(?:[A-Z]{3})?$/.test(paire))
    fautes.push('paire : trois ou six lettres');
  if (unite === undefined) fautes.push('unite inconnue');
  // A file of prices always names its market: only a still may not.
  if ((paire === null || unite === null) && attributs['prix'] !== 'video')
    fautes.push('inconnue : sur une image de la video seulement');
  if (!PRIX_GRAPHIQUE.some((p) => p === attributs['prix'])) fautes.push('prix : video ou histdata');
  for (const k of Object.keys(attributs))
    if (!ATTRIBUTS_GRAPHIQUE.some((x) => x === k)) fautes.push(`attribut inconnu : ${k}`);

  const legende = legendeGraphique(texte);
  if ((!legende && !sansLegende) || legende.length > B.legendeMax)
    fautes.push(`legende : 1 a ${B.legendeMax} signes`);
  const marques = lignesDe(texte)
    .filter((l) => l.startsWith('@'))
    .map((l) => l.slice(1).split(/\s+/));

  const bougies: Ohlc[] = [];
  for (const [cle, ...mots] of marques) {
    if (cle !== 'bougies') continue;
    for (const mot of mots) {
      const m = /^(\d{1,6}),(\d{1,6}),(\d{1,6}),(\d{1,6})$/.exec(mot);
      const [o, h, l, c] = m ? m.slice(1).map(Number) : [];
      // The high holds the whole body, the low too: a column swapped by the author is refused, never drawn.
      if (h === undefined || o === undefined || l === undefined || c === undefined)
        fautes.push(`bougie ${bougies.length + 1} : ouverture,haut,bas,cloture`);
      else if (h < Math.max(o, c) || l > Math.min(o, c) || h > B.prixMax || h === l)
        fautes.push(`bougie ${bougies.length + 1} : le haut et le bas tiennent le corps`);
      else bougies.push([o, h, l, c]);
    }
  }
  if (bougies.length < B.bougiesMin || bougies.length > B.bougiesMax)
    fautes.push(`bougies : ${B.bougiesMin} a ${B.bougiesMax}`);

  const reperes: Repere[] = [];
  for (const [cle = '', ...mots] of marques) {
    if (cle === 'bougies') continue;
    const r = lireRepere(cle, mots, bougies.length);
    if (typeof r === 'string') fautes.push(r);
    else {
      if ('mot' in r && r.mot.length > B.motMax) fautes.push(`mot trop long : ${r.mot}`);
      reperes.push(r);
    }
  }
  if (reperes.length > B.reperesMax) fautes.push(`reperes : ${B.reperesMax} au plus`);
  if (fautes.length > 0 || unite === undefined) return { graphique: null, fautes };
  const graphique = { id, paire, unite, legende, bougies, reperes };
  const { sansPlace } = placerMots(graphique);
  return sansPlace.length > 0
    ? { graphique: null, fautes: sansPlace.map((m) => `mot sans place : ${m}`) }
    : { graphique, fautes };
}

/** The air above and under the prices, in shares of the field: the room of a word and of an arrow. */
const AIR = 13;
const arrondi = (v: number) => Math.round(v * 100) / 100;

/** The field in shares of its box: where a rank stands, how high a price is, how wide half a body is. */
export function champDe(g: Graphique) {
  const futur = g.reperes.flatMap((r) => (r.sorte === 'chemin' ? r.points.map(([x]) => x) : []));
  const places = Math.max(g.bougies.length, ...futur);
  const prix = [
    ...g.bougies.flatMap((b) => [b[1], b[2]]),
    ...g.reperes.flatMap((r) =>
      r.sorte === 'zone'
        ? [r.haut, r.bas]
        : r.sorte === 'trait'
          ? [r.prix]
          : r.sorte === 'position'
            ? [r.stop, r.sortie]
            : r.sorte === 'chemin'
              ? r.points.map(([, p]) => p)
              : [],
    ),
  ];
  const [min, max] = [Math.min(...prix), Math.max(...prix)];
  return {
    places,
    x: (rang: number) => arrondi(((rang - 0.5) / places) * 100),
    y: (p: number) => arrondi(AIR + ((max - p) / (max - min)) * (100 - 2 * AIR)),
    demi: arrondi((0.36 / places) * 100),
  };
}

/** The top and the foot of the candles from one rank to another. */
export function bornesDe(g: Graphique, de: number, a: number) {
  const b = g.bougies.slice(de - 1, a);
  return { haut: Math.max(...b.map((x) => x[1])), bas: Math.min(...b.map((x) => x[2])) };
}

/** A measured push goes from the far end of its first candle to the far end of its last one. */
export function pousseeDe(g: Graphique, de: number, a: number) {
  const [depart, fin] = [g.bougies[de - 1]!, g.bougies[a - 1]!];
  const baisse = fin[2] + fin[1] < depart[2] + depart[1];
  return baisse
    ? { baisse, haut: depart[1], bas: fin[2] }
    : { baisse, haut: fin[1], bas: depart[2] };
}

/** A candle is never wider than this much of the field: a short market stays tall on a desk, never flattened. */
export const LARGEUR_BOUGIE = 24;
export const LARGEUR_MIN_BUREAU = 480;
/** The boxes a chart is shown in, in CSS pixels: a phone of 320, of 390, a desk. The sheet keeps these two heights. */
export const CADRES_GRAPHIQUE = [
  { largeur: 240, hauteur: 240 },
  { largeur: 310, hauteur: 240 },
  { largeur: LARGEUR_MIN_BUREAU, hauteur: 340 },
  { largeur: 960, hauteur: 340 },
] as const;
/** A word: its height, and the width of a sign counted wide (14 px, the letters of Inter in semibold). */
const LIGNE = 18;
const SIGNE = 8;
/** An arrow of origin, drawn at one size whatever the frame ; the bracket under named candles. */
export const FLECHE = { largeur: 14, hauteur: 16, ecart: 5 } as const;
export const ACCOLADE = 8;

/** A word on the chart: hung at a point of the field (`x`, `y`, shares), `part` of its width to the left, `dy` px lower. */
export interface MotPlace {
  readonly mot: string;
  readonly sorte: Repere['sorte'];
  readonly x: number;
  readonly y: number;
  readonly part: 0 | 0.5 | 1;
  readonly dy: number;
}
type Boite = readonly [gauche: number, haut: number, droite: number, bas: number];
const seTouchent = (p: Boite, q: Boite) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];

/**
 * Where each word goes: the first of its places that touches no candle, no mark, no other word and no edge, in every
 * frame. The word of a zone, of a line or of a path that finds none goes to the key under the chart, beside the sample of
 * its mark, one word per kind of mark ; any other is named, and the block is refused: nothing is ever laid over the market.
 */
export function placerMots(g: Graphique): {
  readonly places: readonly MotPlace[];
  readonly cle: readonly Pick<MotPlace, 'mot' | 'sorte'>[];
  readonly sansPlace: readonly string[];
} {
  const champ = champDe(g);
  const { x, y, demi } = champ;
  type Lieu = Pick<MotPlace, 'x' | 'y' | 'part' | 'dy'>;
  const dessus = -LIGNE - 2;
  const voeux: { mot: string; sorte: Repere['sorte']; lieux: Lieu[] }[] = [];
  /** Along a line: over it then under it, at its right end, at its left end, at its middle. */
  const auLong = (de: number, p: number): Lieu[] =>
    [dessus, 2].flatMap((dy) => [
      { x: 100, y: y(p), part: 1 as const, dy },
      { x: x(de), y: y(p), part: 0 as const, dy },
      { x: (x(de) + 100) / 2, y: y(p), part: 0.5 as const, dy },
    ]);
  for (const r of g.reperes) {
    if (r.sorte === 'zone') {
      const milieu = (y(r.haut) + y(r.bas)) / 2;
      const dans = (p: number, part: 0 | 0.5 | 1) => ({ x: p, y: milieu, part, dy: -LIGNE / 2 });
      voeux.push({
        mot: r.mot,
        sorte: r.sorte,
        lieux: [
          dans(100, 1),
          dans(x(r.de), 0),
          ...auLong(r.de, r.haut).filter((l) => l.dy < 0),
          ...auLong(r.de, r.bas).filter((l) => l.dy > 0),
        ],
      });
    } else if (r.sorte === 'trait' && r.mot)
      voeux.push({ mot: r.mot, sorte: r.sorte, lieux: auLong(r.de, r.prix) });
    else if (r.sorte === 'position')
      for (const [k, p] of [
        ['sortie', r.sortie],
        ['entree', r.entree],
        ['stop', r.stop],
      ] as const)
        voeux.push({ mot: MOTS_POSITION[k], sorte: r.sorte, lieux: auLong(r.de, p) });
    else if (r.sorte === 'bougie' || r.sorte === 'poussee') {
      const { haut, bas } = r.sorte === 'bougie' ? bornesDe(g, r.de, r.a) : pousseeDe(g, r.de, r.a);
      const creux = r.sorte === 'bougie' ? ACCOLADE : 0;
      const points = [
        [(x(r.de) + x(r.a)) / 2, 0.5],
        [x(r.a), 1],
        [x(r.de), 0],
      ] as const;
      voeux.push({
        mot: r.mot,
        sorte: r.sorte,
        lieux: [
          ...points.map(([p, part]) => ({ x: p, y: y(bas), part, dy: creux + 2 })),
          ...points.map(([p, part]) => ({ x: p, y: y(haut), part, dy: dessus - creux })),
        ],
      });
    } else if (r.sorte === 'chemin' && r.mot) {
      const lieux = r.points.flatMap(([rang, p]): Lieu[] => [
        { x: x(rang), y: y(p), part: 1, dy: dessus - 4 },
        { x: x(rang), y: y(p), part: 0.5, dy: dessus - 4 },
        { x: x(rang), y: y(p), part: 1, dy: 6 },
        { x: x(rang), y: y(p), part: 0, dy: 6 },
      ]);
      voeux.push({ mot: r.mot, sorte: r.sorte, lieux: lieux.reverse() });
    }
  }

  /** Everything already drawn, in the pixels of a frame. */
  const obstacles = CADRES_GRAPHIQUE.map(({ largeur, hauteur }) => {
    const px = (v: number) => (v / 100) * largeur;
    const py = (v: number) => (v / 100) * hauteur;
    const boites: Boite[] = g.bougies.map((b, i) => {
      const c = px(x(i + 1));
      const d = Math.max(px(demi), 1);
      return [c - d, py(y(b[1])), c + d, py(y(b[2]))];
    });
    const trait = (de: number, p: number) =>
      boites.push([px(x(de)), py(y(p)) - 1, largeur, py(y(p)) + 1]);
    for (const r of g.reperes) {
      if (r.sorte === 'trait') trait(r.de, r.prix);
      if (r.sorte === 'position') for (const p of [r.entree, r.stop, r.sortie]) trait(r.de, p);
      if (r.sorte === 'zone') for (const p of [r.haut, r.bas]) trait(r.de, p);
      if (r.sorte === 'origine') {
        const b = g.bougies[r.rang - 1]!;
        const c = px(x(r.rang));
        const haut =
          r.sens === 'vente'
            ? py(y(b[1])) - FLECHE.ecart - FLECHE.hauteur
            : py(y(b[2])) + FLECHE.ecart;
        boites.push([c - FLECHE.largeur / 2, haut, c + FLECHE.largeur / 2, haut + FLECHE.hauteur]);
      }
      if (r.sorte === 'chemin')
        r.points.slice(1).forEach(([rang, p], k) => {
          const [r0, p0] = r.points[k]!;
          for (let t = 0; t <= 24; t++) {
            const cx = px(x(r0) + ((x(rang) - x(r0)) * t) / 24);
            const cy = py(y(p0) + ((y(p) - y(p0)) * t) / 24);
            boites.push([cx - 3, cy - 3, cx + 3, cy + 3]);
          }
        });
    }
    return boites;
  });

  const places: MotPlace[] = [];
  const cle: Pick<MotPlace, 'mot' | 'sorte'>[] = [];
  const sansPlace: string[] = [];
  /** A sample in the key names its mark only when it is the one mark of its kind. */
  const seul = (sorte: Repere['sorte']) =>
    ['zone', 'trait', 'chemin'].includes(sorte) &&
    g.reperes.filter((r) => r.sorte === sorte).length === 1;
  for (const { mot, sorte, lieux } of voeux) {
    const boiteDans = (l: Lieu, k: number): Boite => {
      const { largeur, hauteur } = CADRES_GRAPHIQUE[k]!;
      const w = mot.length * SIGNE;
      const gauche = (l.x / 100) * largeur - l.part * w;
      const haut = (l.y / 100) * hauteur + l.dy;
      return [gauche, haut, gauche + w, haut + LIGNE];
    };
    const lieu = lieux.find((l) =>
      CADRES_GRAPHIQUE.every(({ largeur, hauteur }, k) => {
        const b = boiteDans(l, k);
        return (
          b[0] >= 0 &&
          b[2] <= largeur &&
          b[1] >= 0 &&
          b[3] <= hauteur &&
          !obstacles[k]!.some((o) => seTouchent(b, o))
        );
      }),
    );
    if (!lieu) {
      if (seul(sorte)) cle.push({ mot, sorte });
      else sansPlace.push(mot);
      continue;
    }
    places.push({ mot, sorte, ...lieu });
    CADRES_GRAPHIQUE.forEach((_, k) => obstacles[k]!.push(boiteDans(lieu, k)));
  }
  return { places, cle, sansPlace };
}

/** The chart of a question as the browser receives it: every word and every candle of it is drawn. */
export interface GraphiqueServi {
  readonly attributs: Readonly<Record<string, string>>;
  readonly texte: string;
}

/** The minutes of a video written in a legend. A question shows none: the minute to watch again comes after the attempt. */
export const MINUTES = /\s*\[\d{6,12} (?:\d{1,2}:)?\d{1,2}:\d{2}\]/gu;

/**
 * The chart a question is read on, as its bank writes it: `{ attributs, lignes }`, the attributes and the lines of a card's
 * block, read by the same reader. The market stops where its last candle stops: what came next is not in the item, so no
 * browser holds it. The name its author gives it (`id`) is replaced: a name can say the answer.
 *
 * `dits`: the words read before the attempt (its legend, then its marks), for the loader to look for the answer in them.
 * One that does not read gives nothing to serve, and says why.
 */
export function lireGraphiqueDeQuestion(bloc: unknown): {
  readonly servi: GraphiqueServi | null;
  readonly dits: readonly string[];
  readonly fautes: readonly string[];
} {
  const { attributs, lignes } = (bloc ?? {}) as { attributs?: unknown; lignes?: unknown };
  const textes = (v: unknown): v is string[] =>
    Array.isArray(v) && v.every((x) => typeof x === 'string');
  if (
    !attributs ||
    typeof attributs !== 'object' ||
    !textes(Object.values(attributs)) ||
    !textes(lignes)
  )
    return { servi: null, dits: [], fautes: ['graphique : attributs, lignes'] };
  const servi = {
    attributs: { ...(attributs as Record<string, string>), id: 'question' },
    texte: lignes.join('\n').replace(MINUTES, ''),
  };
  const { graphique: g, fautes } = lireGraphique(servi.attributs, servi.texte, true);
  if (!g) return { servi: null, dits: [], fautes };
  const { places, cle } = placerMots(g);
  return {
    servi,
    dits: [g.legende, ...[...places, ...cle].map(({ mot }) => mot)].filter(Boolean),
    fautes,
  };
}
