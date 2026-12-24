import 'server-only';

import { carteDeLaNotion } from '../carte-de-la-notion';
import { lireControleDuModule } from '../controle-lecture';
import { COPY, type CleCopy } from '../copy';
import { faitsDuMembre } from '../faits';
import { correctionsDuDernierTest, type CorrectionVue } from '../fin-du-module';
import { cartesServies } from '../lecons';
import { cleBadge } from '../maitrises';
import { gagneLe } from '../maitrises-lecture';
import { OBJECTIFS } from '../objectifs';
import { moduleParcours, type ModuleId } from '../parcours';
import { adresseCarte, lienVideo } from '../vue-parcours';
import { SEANCE, VUES, type Epreuve, type GesteJuge } from './contenu.ts';
import {
  aRevoir,
  epreuveReussie,
  gestesTenus,
  sansChoix,
  type Ecart,
  type Rangement,
} from './regles';
import type { PassageGarde } from './suivi';
import { vueDuMatin, type Ohlc, type VueDuMatin } from './vue';

/**
 * What the exam says once its last act is written, and not before: how each morning went, the names and dates of the markets,
 * his objectives, his questions corrected, what to see again. Built from the kept acts at each reading.
 */
export interface MatinFini {
  readonly nom: string;
  readonly vue: VueDuMatin;
  /** The first way he left his plan ; null, he followed it. */
  readonly ecart: Ecart | null;
  /** Nothing to choose that morning: neither a gap, nor a success. */
  readonly rien: boolean;
  readonly gagne: boolean | null;
  readonly dit: 'suivi' | 'ecart';
}
export interface QuestionVue {
  readonly n: number;
  readonly etat: 'juste' | 'devine' | 'a-revoir';
}
export interface ObjectifVu {
  readonly id: string;
  readonly texte: string;
  readonly acquis: boolean;
  readonly questions: readonly QuestionVue[];
  readonly gestes: readonly { readonly geste: GesteJuge; readonly tenu: boolean }[];
}
export interface RepriseVue {
  /** The card, by its address and its title. */
  readonly href: string;
  readonly carte: string;
  /** The title of its moment, or the number of the question that leads there. */
  readonly quoi: string | number;
  readonly seconde: number | null;
  readonly video: string | null;
}
export interface FinDeLEpreuve {
  readonly reussie: boolean;
  readonly matins: readonly MatinFini[];
  /** The sixteen candles of his last morning: the rays of his badge. */
  readonly rayons: readonly Ohlc[];
  readonly instant: {
    readonly nom: string;
    readonly tenu: boolean;
    readonly range: boolean;
    readonly juste: Rangement;
  };
  readonly objectifs: readonly ObjectifVu[];
  readonly reprises: readonly RepriseVue[];
  readonly corrections: readonly CorrectionVue[];
}

const REPRISES_MAX = 2;

/** The verdicts of the check, the one definition of « acquis », as the end of the module reads them. */
async function verdicts(userId: string, module: ModuleId) {
  const cartes = await cartesServies(module);
  const lus = await lireControleDuModule(
    userId,
    module,
    cartes.map((c) => c.lecon),
  );
  return { cartes, lus };
}

/** The badge kept: a review missed later never takes it back. Not kept yet, what this passage proves. */
export async function epreuveGagnee(
  userId: string,
  module: ModuleId,
  p: PassageGarde,
  lus?: readonly { readonly etat: string }[],
): Promise<boolean> {
  const garde = await gagneLe(userId, cleBadge('decide-seul'));
  if (garde && garde.getTime() >= p.le.getTime()) return true;
  const v = lus ?? (await verdicts(userId, module)).lus;
  return epreuveReussie(
    gestesTenus(p.passage, p.tirage),
    v.filter((x) => x.etat === 'acquis').length,
    v.length,
  );
}

export async function finDeLEpreuve(
  userId: string,
  module: ModuleId,
  epreuve: Epreuve,
  p: PassageGarde,
): Promise<FinDeLEpreuve> {
  const [{ cartes, lus }, serie, faits] = await Promise.all([
    verdicts(userId, module),
    correctionsDuDernierTest(userId, module),
    faitsDuMembre(userId),
  ]);
  const tenus = gestesTenus(p.passage, p.tirage);
  const etat = (c: CorrectionVue): QuestionVue['etat'] =>
    !c.reussie ? 'a-revoir' : c.certitude === 'devine' ? 'devine' : 'juste';
  const objectifs = lus.map((v): ObjectifVu => {
    const notions: readonly string[] = OBJECTIFS.find((o) => o.id === v.id)?.notions ?? [];
    return {
      id: v.id,
      texte: v.texte,
      acquis: v.etat === 'acquis',
      questions: serie.flatMap((c, i) =>
        c.notionId && notions.includes(c.notionId) ? [{ n: i + 1, etat: etat(c) }] : [],
      ),
      gestes: (epreuve.objectifs[v.id] ?? []).map((geste) => ({ geste, tenu: tenus[geste] })),
    };
  });
  const video = moduleParcours(module).videos.find((v) => v.role === 'principale')?.vimeoId;
  const duGeste = aRevoir(p.passage, p.tirage).flatMap((g): RepriseVue[] => {
    const r = epreuve.revoir[g];
    const cle = `carte.titre.${r?.carte}`;
    if (!r || !(cle in COPY)) return [];
    const ancre = video ? { videoId: video, debutMs: r.seconde * 1000 } : null;
    return [
      {
        href: adresseCarte(module, r.carte),
        carte: COPY[cle as CleCopy],
        quoi: r.titre,
        seconde: r.seconde,
        video: lienVideo(module, ancre),
      },
    ];
  });
  const desQuestions = serie.flatMap((c, i): RepriseVue[] => {
    if (etat(c) === 'juste' || !c.notionId) return [];
    const lien = carteDeLaNotion(module, cartes, c.notionId, c.ancre, faits.sousUnites);
    return lien
      ? [
          {
            href: lien.href,
            carte: lien.titre,
            quoi: i + 1,
            seconde: c.ancre ? Math.floor(c.ancre.debutMs / 1000) : null,
            video: lienVideo(module, c.ancre),
          },
        ]
      : [];
  });
  const reprises = [...duGeste, ...desQuestions].filter(
    (r, i, tous) => tous.findIndex((x) => x.href === r.href) === i,
  );
  const dernier = p.tirage.matins[p.passage.matins.length - 1]!;
  return {
    reussie: await epreuveGagnee(userId, module, p, lus),
    matins: p.passage.matins.map((m, n): MatinFini => {
      const t = p.tirage.matins[n]!;
      const tour = m.seance.tours[0];
      return {
        nom: t.nom,
        vue: vueDuMatin(t.bougies, n, m.plan, m.seance),
        ecart: m.seance.ecarts[0] ?? null,
        rien: sansChoix(m.seance),
        gagne: tour ? (tour.sortie.prix - tour.entree) * tour.sens > 0 : null,
        dit: m.dit ?? 'suivi',
      };
    }),
    rayons: dernier.bougies.slice(VUES, VUES + SEANCE).map(([o, h, l, c]) => [o, h, l, c]),
    instant: {
      nom: p.tirage.instant.nom,
      tenu: tenus.instant,
      range: tenus.case,
      juste: p.tirage.instant.planSuivi ? 'bonne-plan' : 'mauvaise-plan',
    },
    objectifs,
    reprises: reprises.slice(0, REPRISES_MAX),
    corrections: serie.map(({ notionId, ...c }) => ({
      ...c,
      video: lienVideo(module, c.ancre),
      ...(c.reussie || !notionId
        ? {}
        : { carte: carteDeLaNotion(module, cartes, notionId, c.ancre, faits.sousUnites) }),
    })),
  };
}
