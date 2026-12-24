import { COPY } from '@/lib/pedagogie/copy';
import type { Bande, Bougie, DonneesMarche, EtatMarche } from '@/lib/pedagogie/scene';

import type { Etiquette, FaireActeur, Kit } from '../kit';

/**
 * The market as an actor: the candles of a chart of the card, a camera, what is lit, and two handles. For each moment the
 * card says a state (`EtatMarche`): where the camera looks, which zones, levels and moves are drawn, what the hand can set.
 * Prices are the units of the course: no true price is ever shown. A candle that was never on the market says so.
 */
const VIF = 0.32;
/** The gradients of the stage: from the first shade to the second, their classes in formation-scene.css. */
const DEGRADES: Record<string, readonly (readonly [number, string, number])[]> = {
  hausse: [
    [0, 'fx-scene-hausse-haut', 1],
    [1, 'fx-scene-hausse-bas', 1],
  ],
  baisse: [
    [0, 'fx-scene-baisse-haut', 1],
    [1, 'fx-scene-baisse-bas', 1],
  ],
  zone: [
    [0, 'fx-scene-teinte-bleu', 0.42],
    [1, 'fx-scene-teinte-bleu', 0.08],
  ],
  risque: [
    [0, 'fx-scene-teinte-risque', 0.3],
    [1, 'fx-scene-teinte-risque', 0.05],
  ],
  gain: [
    [0, 'fx-scene-teinte-bleu', 0.05],
    [1, 'fx-scene-teinte-bleu', 0.32],
  ],
  nuit: [
    [0, 'fx-scene-teinte-nuit', 0],
    [0.22, 'fx-scene-teinte-nuit', 0.15],
    [0.7, 'fx-scene-teinte-nuit', 0.13],
    [1, 'fx-scene-teinte-nuit', 0],
  ],
};
const poser = (e: Element, a: Record<string, string | number>) => {
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
};
/** « 0,8 », as the course writes a number. */
const enFrancais = (x: number) => x.toFixed(1).replace('.', ',');
const bande = (l: readonly Bande[], v: number) => l.find((b) => v <= b.a) ?? l.at(-1)!;

interface Chandelle {
  readonly g: SVGGElement;
  readonly meche: SVGPathElement;
  readonly corps: SVGRectElement;
  b: { o: number; h: number; l: number; c: number };
  /** Shown, opened, lit: 0 to 1. */
  o: number;
  e: number;
  l: number;
}

export const acteur: FaireActeur = (kit: Kit) => {
  const { svg, el, vit, aise, droit, large, cadre, etiquette } = kit;
  const d = kit.donnees as unknown as DonneesMarche;
  const marche = kit.graphique(d.graphique);
  const B: Bougie[] = (marche?.bougies ?? []).map(([o, h, l, c]) => ({ o, h, l, c }));
  const N = B.length;
  const futurs = d.futurs ?? {};
  const F = Math.max(0, ...Object.values(futurs).map((f) => f.length));
  const toutes = B.concat(...Object.values(futurs));
  const [H, L] = [Math.max(...toutes.map((b) => b.h)), Math.min(...toutes.map((b) => b.l))];
  const air = (H - L) * 0.08;
  const vues = { tout: { x0: -1, x1: N + 3, y0: L - air, y1: H + air }, ...d.vues };
  const P = d.position;
  const sens = P?.sens ?? -1;
  const gardee = (k: string) => (typeof kit.reponses[k] === 'number' ? kit.reponses[k] : null);
  const S = {
    ...vues.tout,
    foyer: [N * 0.8, (H + L) / 2] as readonly [number, number],
    stop: gardee('prix-stop') ?? P?.stop.depart ?? 0,
    but: gardee('prix-but') ?? P?.but?.depart ?? 0,
    trajet: 0,
    main: null as 'stop' | 'but' | null,
    futur: null as string | null,
    points: null as readonly (readonly [number, number])[] | null,
    petite: false,
    passe: false,
  };
  /** What is shown, by name, 0 to 1. */
  const V: Record<string, number> = {};
  const vu = (k: string) => V[k] ?? 0;

  const X = (i: number) => {
    const c = cadre();
    return c.g + ((i - S.x0) / (S.x1 - S.x0)) * (c.d - c.g);
  };
  const Y = (p: number) => {
    const c = cadre();
    return c.b - ((p - S.y0) / (S.y1 - S.y0)) * (c.b - c.h);
  };
  const prixDe = (y: number) => {
    const c = cadre();
    return S.y0 + ((c.b - y) / (c.b - c.h)) * (S.y1 - S.y0);
  };

  const defs = el('defs', {}, svg);
  for (const [nom, arrets] of Object.entries(DEGRADES))
    for (const [id, tour] of [
      [`fx-scene-${nom}`, false],
      [`fx-scene-${nom}-envers`, true],
    ] as const) {
      const g = el(
        'linearGradient',
        { id, x1: 0, y1: tour ? 1 : 0, x2: 0, y2: tour ? 0 : 1 },
        defs,
      );
      for (const [ou, classe, a] of arrets)
        el('stop', { offset: ou, class: classe, 'stop-opacity': a }, g);
    }
  const fond = el('g', {}, svg);
  const nuit = el('rect', { fill: 'url(#fx-scene-nuit)', opacity: 0 }, fond);
  const risque = el('rect', { opacity: 0 }, fond);
  const gain = el('rect', { opacity: 0 }, fond);
  const teinte = (nom: string, envers: boolean) =>
    `url(#fx-scene-${nom}${envers ? '-envers' : ''})`;
  const zones = Object.entries(d.zones ?? {}).map(([k, z]) => ({
    k,
    z,
    aire: el('rect', { fill: teinte('zone', z.sens === 1), rx: 3 }, fond),
    bord: el('path', { class: 'fx-scene-trait', 'data-trait': 'zone' }, fond),
    nom: etiquette(z.nom, 'bleu'),
  }));
  const corps = el('g', {}, svg);
  const dessus = el('g', {}, svg);
  const chandelle = (b: Bougie, o: number): Chandelle => {
    const g = el('g', {}, corps);
    return {
      g,
      meche: el('path', { class: 'fx-scene-meche' }, g),
      corps: el('rect', {}, g),
      b: { ...b },
      o,
      e: 1,
      l: 1,
    };
  };
  const BS = B.map((b) => chandelle(b, 1));
  const FS = Array.from({ length: F }, () => chandelle(B[N - 1]!, 0));
  const trait = (nom: string, plus: Record<string, string | number> = {}) =>
    el('path', { class: 'fx-scene-trait', 'data-trait': nom, opacity: 0, ...plus }, dessus);
  const niveaux = Object.entries(d.niveaux ?? {}).map(([k, n]) => ({
    k,
    n,
    ligne: trait('niveau'),
    nom: etiquette(n.nom, 'gris'),
  }));
  const mouvements = Object.entries(d.mouvements ?? {}).map(([k, n]) => ({
    k,
    n,
    ligne: trait(n.bleu ? 'mouvement-bleu' : 'mouvement', { pathLength: 1, 'stroke-dasharray': 1 }),
    nom: etiquette(n.nom),
  }));
  const lEntree = trait('entree');
  const lStop = trait('stop');
  const lBut = trait('but');
  const sienStop = trait('lui');
  const sienBut = trait('lui');
  const route = trait('chemin');
  const tete = el('circle', { r: 5, class: 'fx-scene-tete', opacity: 0 }, dessus);
  const nomMarche: Etiquette = etiquette('', 'gris');
  const nomNuit = etiquette(COPY['scene.marche.nuit'], 'gris');
  const nomLui = etiquette(COPY['scene.marche.lui']);

  /** What he aims at, for 1 risked. */
  const rr = () =>
    P && S.stop !== P.entree
      ? Math.max(0, ((S.but - P.entree) * sens) / ((P.entree - S.stop) * sens))
      : 0;
  /** What his hand is worth now, said and kept for the words of the next moments. */
  const relis = () => {
    if (!P) return;
    const stop = bande(P.stop.bandes, S.stop);
    const but = P.but ? bande(P.but.bandes, S.but) : null;
    if (S.main === 'stop') kit.dit(stop.dit);
    if (S.main === 'but' && but) {
      kit.mesure(enFrancais(rr()), 'R');
      kit.dit(but.dit);
    }
    kit.garde('prix-stop', Math.round(S.stop));
    kit.garde('stop-bon', stop.bon ? 1 : 0);
    if (!but) return;
    kit.garde('prix-but', Math.round(S.but));
    kit.garde('but-bon', but.bon ? 1 : 0);
    kit.garde('rr', enFrancais(rr()));
  };
  const prise = (cle: 'stop' | 'but', texte: string) => {
    const r = P?.[cle];
    if (!r) return null;
    return kit.poignee(texte, cle, {
      min: r.min,
      max: r.max,
      pas: (r.max - r.min) / 40,
      lire: () => S[cle],
      valeurA: (_x, y) => prixDe(y),
      ecrire: (v) => {
        S[cle] = v;
        // Moved, the stop is to be tried again.
        if (cle === 'stop') {
          S.passe = false;
          kit.suite(null);
        }
        relis();
      },
    });
  };
  const prises = {
    stop: prise('stop', COPY['scene.marche.stop']),
    but: prise('but', COPY['scene.marche.sortie']),
  };

  const montre = (k: string, v: number, ms = 450, retard = 0) => {
    let de: number | null = null;
    vit(
      ms,
      (x) => {
        de ??= vu(k);
        V[k] = de + (v - de) * x;
      },
      { cle: `vu-${k}`, retard },
    );
  };
  const camera = (
    vue: { x0: number; x1: number; y0: number; y1: number },
    foyer: readonly [number, number],
  ) => {
    const de = { x0: S.x0, x1: S.x1, y0: S.y0, y1: S.y1, foyer: S.foyer };
    vit(
      1200,
      (x) => {
        const entre = (a: number, b: number) => a + (b - a) * x;
        for (const k of ['x0', 'x1', 'y0', 'y1'] as const) S[k] = entre(de[k], vue[k]);
        S.foyer = [entre(de.foyer[0], foyer[0]), entre(de.foyer[1], foyer[1])];
      },
      { ease: aise, cle: 'camera' },
    );
  };
  const eclaire = (v: EtatMarche['vif']) =>
    BS.forEach((k, i) => {
      const de = k.l;
      const a = !v || (i >= v[0] && i <= v[1]) ? 1 : (v[2] ?? VIF);
      if (de !== a) vit(600, (x) => (k.l = de + (a - de) * x), { cle: `lit-${i}` });
    });
  const venir = (nom: string | null) => {
    const f = nom === null ? [] : (futurs[nom] ?? []);
    S.futur = nom;
    FS.forEach((k, j) => {
      const b = f[j];
      const cle = `futur-${j}`;
      if (!b) return vit(1, () => (k.o = 0), { cle });
      k.o = 0;
      vit(
        620,
        (x) => {
          k.o = Math.min(1, x * 2);
          for (const p of ['o', 'h', 'l', 'c'] as const) k.b[p] = b.o + (b[p] - b.o) * x;
        },
        { retard: j * 560, cle },
      );
    });
  };
  const suivre = (nom: string, ms: number, fin?: () => void) => {
    S.points = d.chemins?.[nom] ?? null;
    S.trajet = 0;
    montre('chemin', 1, 150);
    montre('tete', 1, 150);
    vit(ms, (x) => (S.trajet = x), { ease: droit, cle: 'chemin', ...(fin ? { fin } : {}) });
  };
  const aller = (e: EtatMarche) => {
    if (e.vue) camera(vues[e.vue as 'tout'] ?? vues.tout, e.foyer ?? S.foyer);
    eclaire(e.vif);
    const table = (
      noms: readonly string[],
      dits: readonly string[] = [],
      ms: number,
      debut: number,
      pas: number, // prettier-ignore
    ) =>
      noms.forEach((n) => {
        const i = dits.indexOf(n);
        montre(n, i < 0 ? 0 : 1, i < 0 ? 250 : ms, i < 0 ? 0 : debut + i * pas);
      });
    table(Object.keys(d.zones ?? {}).map((k) => `zone-${k}`), e.zones?.map((k) => `zone-${k}`), 700, 450, 200); // prettier-ignore
    table(Object.keys(d.niveaux ?? {}).map((k) => `niveau-${k}`), e.niveaux?.map((k) => `niveau-${k}`), 700, 450, 200); // prettier-ignore
    table(Object.keys(d.mouvements ?? {}).map((k) => `mouvement-${k}`), e.mouvements?.map((k) => `mouvement-${k}`), 900, 700, 950); // prettier-ignore
    if ((e.futur ?? null) !== S.futur) venir(e.futur ?? null);
    const p = e.position ?? [];
    // The name of a zone gives way to what is being done.
    montre('noms', e.mouvements?.length || e.nuit || p.length > 1 ? 0 : 1, 250);
    montre('nuit', e.nuit ? 1 : 0, 600, e.nuit ? 400 : 0);
    montre('entree', p.includes('entree') ? 0.9 : 0);
    montre('risque', p.includes('stop') ? 1 : 0, 450, 350);
    montre('gain', p.includes('but') ? 1 : 0, 450, 250);
    montre('lui', e.lui ? 1 : 0, 700, e.lui ? 500 : 0);
    if (e.chemin) suivre(e.chemin, 2800);
    else {
      montre('chemin', 0, 200);
      montre('tete', 0, 200);
    }
    S.main = e.main ?? null;
    if (S.main) relis();
  };

  return {
    etat(nom, { entree, avant, choix }) {
      const e = d.etats[nom];
      if (!e) return;
      if (!entree) {
        const s = choix === undefined ? undefined : e.choix?.[choix];
        if (s) aller({ ...e, ...s });
        return;
      }
      S.passe = false;
      if (e.dessine && avant === null)
        BS.forEach((k, i) => {
          k.o = 0;
          k.e = 0.2;
          vit(620, (x) => ((k.o = x), (k.e = 0.2 + 0.8 * x)), {
            retard: 120 + i * (2000 / N),
            cle: `ne-${i}`,
          });
        });
      // Back on a moment already answered: the stage shows his answer, not the question.
      const v = kit.reponses[nom];
      const s = typeof v === 'number' ? e.choix?.[v] : undefined;
      aller({ ...e, ...s });
    },
    avantSuite(nom) {
      const q = d.epreuve;
      if (!q || !P || q.moment !== nom || S.passe) return false;
      const touche = (S.stop - q.seuil) * sens > 0;
      kit.pret(false);
      S.petite = true;
      suivre(touche ? q.touche : q.passe, touche ? 1500 : 2900, () => {
        S.petite = false;
        S.passe = !touche;
        kit.dit(touche ? q.ditTouche : q.ditPasse);
        kit.suite(touche ? q.rejouer : COPY['scene.continuer']);
        kit.pret(true);
        if (touche)
          vit(
            900,
            (x) => lStop.style.setProperty('stroke-width', `${2 + 5 * Math.sin(x * Math.PI)}`),
            {
              ease: droit,
            },
          );
      });
      return true;
    },
    peins() {
      const c = cadre();
      const fin = kit.largeur();
      const w = Math.max(2, (X(1) - X(0)) * 0.62);
      [...BS, ...FS].forEach((k, i) => {
        k.g.setAttribute('opacity', String(k.o * k.l));
        if (!k.o) return;
        const { o, h, l, c: f } = k.b;
        const x = X(i);
        const monte = f >= o;
        const milieu = (o + f) / 2;
        const y = (p: number) => Y(milieu + (p - milieu) * k.e);
        const haut = y(Math.max(o, f));
        poser(k.meche, { d: `M${x} ${y(h)}V${y(l)}`, 'data-sens': monte ? 'hausse' : 'baisse' });
        poser(k.corps, {
          x: x - w / 2,
          y: haut,
          width: w,
          height: Math.max(1.6, y(Math.min(o, f)) - haut),
          rx: Math.min(2.4, w / 5),
          fill: teinte(monte ? 'hausse' : 'baisse', false),
        });
      });
      for (const { k, z, aire, bord, nom } of zones) {
        const o = vu(`zone-${k}`);
        const x = X(z.de);
        const u = Math.max(0, (fin - x) * o);
        const [y1, y2] = [Y(z.haut), Y(z.bas)];
        const yT = z.sens === 1 ? y2 : y1;
        poser(aire, { x, y: y1, width: u, height: y2 - y1, opacity: Math.min(1, o * 2) });
        poser(bord, { d: `M${x} ${yT}h${u}`, opacity: Math.min(1, o * 2) });
        const ou = Math.max(c.g + (large() ? 6 : 0), x + 6);
        nom.place(
          ou,
          yT + (z.sens === 1 ? 14 : -13),
          (o > 0.9 ? (o - 0.9) * 10 : 0) * vu('noms'),
          'g',
        );
      }
      for (const { k, n, ligne, nom } of niveaux) {
        const o = vu(`niveau-${k}`);
        poser(ligne, { d: `M${X(n.de) + 2} ${Y(n.prix)}H${fin}`, opacity: o });
        nom.dit(large() ? n.nom : (n.court ?? n.nom));
        nom.place(X(n.de) - 8, Y(n.prix), o, 'd');
      }
      for (const { k, n, ligne, nom } of mouvements) {
        const o = vu(`mouvement-${k}`);
        poser(ligne, {
          d: `M${X(n.de[0])} ${Y(n.de[1])}L${X(n.a[0])} ${Y(n.a[1])}`,
          'stroke-dashoffset': 1 - o,
          opacity: o ? 1 : 0,
        });
        nom.place(X(n.ou[0]), Y(n.ou[1]), o > 0.8 ? (o - 0.8) * 5 : 0);
      }
      const nx = X(N + F - 0.3);
      const ax = X(N + 0.1);
      const al = Math.max(0, fin - ax);
      poser(nuit, { x: nx, y: c.h - 40, width: Math.max(0, fin - nx), height: c.b - c.h + 80, opacity: vu('nuit') }); // prettier-ignore
      nomNuit.place(nx + 12, c.h + (large() ? -10 : 8), vu('nuit'), 'g');
      nomLui.place(ax + 8, P?.lui ? Y(P.lui.stop) + (sens < 0 ? -13 : 13) : 0, P?.lui ? vu('lui') : 0, 'g'); // prettier-ignore
      if (P) {
        const [r, g] = [vu('risque'), vu('gain')];
        const [yE, yS, yB] = [Y(P.entree), Y(S.stop), Y(P.but ? S.but : P.entree)];
        poser(risque, { x: ax, width: al, y: Math.min(yE, yS), height: Math.abs(yE - yS), fill: teinte('risque', sens > 0), opacity: r }); // prettier-ignore
        poser(gain, { x: ax, width: al, y: Math.min(yE, yB), height: Math.abs(yE - yB), fill: teinte('gain', sens > 0), opacity: g }); // prettier-ignore
        const plat = (e: Element, y: number, o: number) =>
          poser(e, { d: `M${ax} ${y}H${fin}`, opacity: o });
        plat(lEntree, yE, vu('entree'));
        plat(lStop, yS, r);
        plat(lBut, yB, g);
        if (P.lui) {
          plat(sienStop, Y(P.lui.stop), vu('lui'));
          plat(sienBut, Y(P.lui.but), vu('lui'));
        }
        const bord = fin - (large() ? 34 : 14);
        prises.stop?.petite(S.petite && !large());
        prises.stop?.place(bord, yS, S.main === 'stop' ? r : 0);
        prises.but?.place(bord, yB, S.main === 'but' ? g : 0);
      }
      if (S.points) {
        const p = S.points.map(([i, v]) => [X(i), Y(v)] as const);
        const trace = p
          .slice(1)
          .map((b, i) => {
            const a = p[i]!;
            const m = (a[0] + b[0]) / 2;
            return `C${m} ${a[1]} ${m} ${b[1]} ${b[0]} ${b[1]}`;
          })
          .join('');
        route.setAttribute('d', `M${p[0]!.join(' ')}${trace}`);
        const u = route.getTotalLength();
        const ici = route.getPointAtLength(u * S.trajet);
        poser(route, { 'stroke-dasharray': u, 'stroke-dashoffset': u * (1 - S.trajet), opacity: vu('chemin') }); // prettier-ignore
        poser(tete, { cx: ici.x, cy: ici.y, opacity: vu('tete') });
      }
      // What it is, always said: a past market, and candles that were never on it.
      const dit = [marche?.unite, COPY['scene.marche.passe'], S.futur ? COPY['scene.marche.invente'] : null]; // prettier-ignore
      nomMarche.dit(
        `${marche?.paire ? `**${marche.paire}** ` : ''}${dit.filter(Boolean).join(', ')}`,
      );
      nomMarche.place(large() ? c.d : c.g, c.h - 26, 1, large() ? 'd' : 'g');
    },
    foyer: () => [X(S.foyer[0]), Y(S.foyer[1])],
  };
};
