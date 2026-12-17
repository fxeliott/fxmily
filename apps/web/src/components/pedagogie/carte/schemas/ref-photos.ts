/**
 * The photos of the references. Free files only (public domain or CC0): a landmark
 * one recognises at first sight, set above the drawing, which stays and shows the mechanism. Each is retouched in the
 * light of the app: cropped (3:2 for a place, 3:4 for a face) and toned into the ramp of two existing neutral tokens
 * (from --fx-matiere of the dark theme to --fx-sol of the light one), so no colour enters the formation and no red nor
 * green leaves a market candle. Served whole from `public/photos-references/`: a free photo has nothing to hide, and
 * the media route serves only the indexed illustrations of the private content. Each file's licence, source and
 * fingerprint are in the register of the lot (LICENCES-PHOTOS.md). The single-seater in the rain has no photo (his
 * answer, « Les photos, sans monoplace »): its drawing stays alone under the real mark of Formula One.
 * No licence here asks for a title, a link to its deed or a share-alike: a photo under such a licence would need them
 * back in its credit.
 */
export type PhotoRef = {
  /** The files are `/photos-references/<nom>-<largeur>.webp`, one per width. */
  nom: string;
  format: 'paysage' | 'portrait';
  largeurs: readonly number[];
  /** The intrinsic size of the widest file: the box is laid out before its bytes. */
  largeur: number;
  hauteur: number;
  alt: string;
  /** What the photo shows: the place and the date. */
  legende: string;
  credit: {
    auteur: string;
    licence: 'domaine public' | 'CC0';
    /** The page of the original. */
    source: string;
    retouche: string;
  };
};

export const DOSSIER_PHOTOS = '/photos-references';

const PAYSAGE = { format: 'paysage', largeurs: [640, 1280], largeur: 1280, hauteur: 853 } as const;
const PORTRAIT = { format: 'portrait', largeurs: [480], largeur: 480, hauteur: 640 } as const;
const COMMONS = 'https://commons.wikimedia.org/wiki/File:';

export const PHOTOS = {
  'ref-madoff-courbe': {
    nom: 'madoff',
    ...PORTRAIT,
    alt: 'Bernard Madoff de face, cheveux blancs, chemise rayée, sur un fond uni.',
    legende: "Bernard Madoff, photo d'identité judiciaire diffusée en mars 2009.",
    credit: {
      auteur: 'département de la Justice des États-Unis',
      licence: 'domaine public',
      source: `${COMMONS}BernardMadoff_(headshot).jpg`,
      retouche: 'Recadrée et passée en noir et blanc.',
    },
  },
  'ref-bns-2015': {
    nom: 'bns-berne',
    ...PAYSAGE,
    alt: 'La façade du siège de la Banque nationale suisse\u00a0: un palais à colonnes au fronton arrondi, entre deux arbres.',
    legende:
      'Berne, place Fédérale\u00a0: le siège de la Banque nationale suisse, photographié en 2024.',
    credit: {
      auteur: 'Conceptuel',
      licence: 'CC0',
      source: `${COMMONS}Schweizerische_Nationalbank_Swiss_National_Bank_in_Bern_by_Robbie_Conceptuel.png`,
      retouche: 'Recadrée et passée en noir et blanc.',
    },
  },
  'ref-reminiscences': {
    nom: 'livermore',
    ...PORTRAIT,
    alt: 'Jesse Livermore de profil, cheveux plaqués, col blanc et costume sombre.',
    legende: 'Jesse Livermore vers 1923, dans la revue Financial World du 3 novembre 1923.',
    credit: {
      auteur: 'auteur inconnu',
      licence: 'domaine public',
      source: `${COMMONS}Jesse_Livermore_(c._1923)_(cropped).jpg`,
      retouche: 'Contraste et tons ajustés.',
    },
  },
  'ref-krach-1987': {
    nom: 'krach-1987-amsterdam',
    ...PAYSAGE,
    alt: "Vue plongeante sur la grande salle de la Bourse d'Amsterdam\u00a0: sous la verrière, le tableau des cours et les agents autour des corbeilles, une statue de Mercure au premier plan.",
    legende:
      "Bourse d'Amsterdam, 21 octobre 1987\u00a0: la grande salle deux jours après le lundi noir du 19 octobre.",
    credit: {
      auteur: 'Bart Molendijk, Anefo (Nationaal Archief)',
      licence: 'CC0',
      source: `${COMMONS}Effectenbeurs_Amsterdam_na_koersval_overzicht,_Bestanddeelnr_934-1095.jpg`,
      retouche: 'Contraste et tons ajustés.',
    },
  },
  'ref-boeing-299': {
    nom: 'boeing-299',
    ...PAYSAGE,
    alt: "Un quadrimoteur argenté écrasé dans l'herbe, une aile arrachée, une épaisse fumée noire au-dessus de l'épave.",
    legende:
      'Wright Field (Ohio), 30 octobre 1935\u00a0: le Boeing Model 299 en feu après son accident au décollage.',
    credit: {
      auteur: 'U.S. Air Force',
      licence: 'domaine public',
      source: `${COMMONS}Boeing_Model_299_crash_fire_(060710-F-1234S-001).jpg`,
      retouche: 'Recadrée, contraste et tons ajustés.',
    },
  },
} as const satisfies Record<string, PhotoRef>;
