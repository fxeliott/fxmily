import { COPY, type CleCopy } from './copy';
import type { ModuleId } from './parcours';
import { adresseCarte, adresseEpreuve, type EtapeVue } from './vue-parcours';

/**
 * The one line of light of the formation home, as data: the stops his finger meets along it, in the order of the module.
 * PURE, and only what the steps already say (`etapesDuModule`): never a state of its own, never a place he has not reached
 * shown as open. While his step is the written course, its cards stand between the steps, the one he is on named.
 */
export type EtatArret = 'faite' | 'ici' | 'fermee';
export type Arret = {
  readonly cle: string;
  readonly etat: EtatArret;
  /** A card: a smaller point than a step. */
  readonly petit: boolean;
  /** Its name on the image: « Carte 2 sur 8 », « La vidéo · 19 min ». */
  readonly nom: string;
  /** What the words say of it: its title, then its state or what opens it. */
  readonly titre: string;
  readonly dit: string;
  /** Where it leads once done ; null otherwise: no dead link. */
  readonly lien: { readonly href: string; readonly mot: string } | null;
};

const remplir = (cle: CleCopy, v: Readonly<Record<string, string | number>>) =>
  Object.entries(v).reduce(
    (t, [k, x]) => t.replace(`{${k}}`, () => String(x)),
    COPY[cle] as string,
  );

/** The title of a card, by the one list of the copy ; its name of file never shows. */
export function titreDeCarte(carte: string): string | null {
  const cle = `carte.titre.${carte}`;
  return cle in COPY ? COPY[cle as CleCopy] : null;
}

/** What a step says of itself: done, open, or the sentence that opens it. */
const ditDe = (e: EtapeVue) =>
  e.etat === 'faite'
    ? `${COPY['etape.faite']}.`
    : e.etat === 'ouverte'
      ? `${COPY['etape.ouverte']}.`
      : (e.ouvreQuand ?? '');

export function arretsDuModule(
  module: ModuleId,
  etapes: readonly EtapeVue[],
  {
    cartes = [],
    carte = null,
  }: {
    /** The served cards, in their order ; empty when they were not read. */
    readonly cartes?: readonly string[];
    /** The card he is on. */
    readonly carte?: string | null;
  } = {},
): readonly Arret[] {
  return etapes.flatMap((e): Arret[] => {
    const etat: EtatArret = e.etat === 'ouverte' ? 'ici' : e.etat;
    const rang = carte === null ? -1 : cartes.indexOf(carte);
    if (e.type === 'carte' && etat === 'ici' && rang >= 0)
      return cartes.map((c, i): Arret => {
        const faite = i < rang;
        return {
          cle: `carte.${c}`,
          etat: faite ? 'faite' : i === rang ? 'ici' : 'fermee',
          petit: true,
          nom: remplir('carte.numero', { n: i + 1, total: cartes.length }),
          titre: titreDeCarte(c) ?? e.libelle,
          dit: '',
          lien: faite ? { href: adresseCarte(module, c), mot: COPY['ligne.relire'] } : null,
        };
      });
    return [
      {
        cle: e.type,
        etat,
        petit: false,
        // The length of a video is the only one a member asks before he opens a step.
        nom: [e.libelle, e.duree].filter(Boolean).join(COPY['meta.separateur']),
        titre: e.libelle,
        dit: ditDe(e),
        lien: null,
      },
    ];
  });
}

/**
 * Every step of a module done, then the point still ahead: the next module, by its number. With `relire`, the exam of this
 * module leads back to its end, where his answers are corrected: nothing else on the home does, once the module is done.
 */
export function arretsDuModuleFait(
  etapes: readonly EtapeVue[],
  prochain: number | null,
  relire: ModuleId | null = null,
): readonly Arret[] {
  const faits = etapes.map(
    (e): Arret => ({
      cle: e.type,
      etat: 'faite',
      petit: false,
      nom: e.libelle,
      titre: e.libelle,
      dit: `${COPY['etape.faite']}.`,
      lien:
        relire !== null && e.type === 'test-de-notion'
          ? { href: adresseEpreuve(relire), mot: COPY['epreuve.corrigees'] }
          : null,
    }),
  );
  if (prochain === null) return faits;
  const nom = remplir('rail.module', { n: prochain });
  return [
    ...faits,
    { cle: 'suivant', etat: 'fermee', petit: false, nom, titre: nom, dit: '', lien: null },
  ];
}

/** Which stop is his: the open one ; before it is open, the first closed ; all done, the one ahead or the last. */
export function arretDuMembre(arrets: readonly Pick<Arret, 'etat'>[]): number {
  const ici = arrets.findIndex((a) => a.etat === 'ici');
  if (ici >= 0) return ici;
  const ferme = arrets.findIndex((a) => a.etat === 'fermee');
  return ferme >= 0 ? ferme : arrets.length - 1;
}

const etale = (n: number, de: number, a: number) =>
  Array.from({ length: n }, (_, i) => (n < 2 ? de : de + ((a - de) * i) / (n - 1)));

/**
 * Where each stop stands along the line, a share of its length, always growing. Steps alone spread evenly ; with cards,
 * the cards take the middle and the steps that follow keep the room their names need on a wide screen.
 */
export function placesDesArrets(
  arrets: readonly Pick<Arret, 'petit' | 'cle'>[],
  large: boolean,
): readonly number[] {
  const n = arrets.length;
  const debut = arrets.findIndex((a) => a.petit);
  if (debut < 0) {
    if (arrets.at(-1)?.cle !== 'suivant') return etale(n, large ? 0.1 : 0.13, large ? 0.9 : 0.87);
    return [...etale(n - 1, 0.1, large ? 0.66 : 0.56), large ? 0.88 : 0.84];
  }
  const cartes = arrets.filter((a) => a.petit).length;
  const apres = n - debut - cartes;
  const finCartes = large ? (apres > 3 ? 0.42 : 0.48) : 0.69;
  const deCartes = debut > 0 ? 0.17 : 0.1;
  return [
    ...etale(debut, 0.07, 0.07),
    ...etale(cartes, deCartes, finCartes),
    ...etale(apres, large ? finCartes + 0.13 : 0.79, large ? 0.92 : 0.95),
  ];
}
