import { describe, expect, it, vi } from 'vitest';

/**
 * MANDAT-D5, CODE-B (CARTE-D5 §2): the two readers of one card grammar agree. The loader of the app
 * (`lireLecon`: `lireFront`, then `LeconSchema`) and the coverage measure (`refusFront` of
 * scripts/pedagogie/couverture-cours.mjs) give, for every front-matter of this table, the same reason
 * of refusal, or both read it. Fictive cards only: invented text, the video read in parcours.ts.
 */

vi.mock('@/lib/db', () => ({ db: { formationContenu: { findMany: vi.fn() } } }));

const { CarteRefusee, lireLecon } = await import('./lecons');
const { OBJECTIFS } = await import('./objectifs');
const { CARTE_NOM_MAX } = await import('./lecon/schema');
const { moduleParcours } = await import('./parcours');
const mesureur = await import('../../../../../scripts/pedagogie/couverture-cours.mjs');

const M = 'independance-education';
/** The video of module 1, read in parcours.ts (never typed here: formation-module.test.ts). */
const VIDEO = moduleParcours(M).videos[0]!.vimeoId;
/** Objectives read in OBJECTIFS, never typed here. */
const objectif = OBJECTIFS.find((o) => o.module === M)!.id;
const objectifAutre = OBJECTIFS.find((o) => o.module !== M)!.id;

const BASE: Readonly<Record<string, string>> = {
  module: M,
  carte: 'carte-fictive',
  videoId: VIDEO,
  premiereDuModule: 'false',
  notions: `[${M}.notion-fictive]`,
  objectif,
  chapitre: '1',
};

/** The body of a card the app serves (the fictive card of lecons.test.ts). */
const CORPS = [
  'Le jardinier arrose les tomates avant que le soleil ne monte.',
  '',
  '::: exercice-court',
  'Combien de rangs ?',
  ':::',
  '',
  '::: question-libre id=p-fictive',
  'Production inventée de la carte ?',
  ':::',
  '',
  '::: question-libre id=q-fictive moment=apres',
  'Question inventée de la carte ?',
  ':::',
].join('\n');

type Cas = {
  readonly cas: string;
  readonly champs: Record<string, string>;
  readonly lignes: string[] | null;
};

function cas(nom: string, change: Record<string, string | null> = {}, extra: string[] = []): Cas {
  const champs: Record<string, string> = { ...BASE };
  for (const [k, v] of Object.entries(change)) {
    if (v === null) delete champs[k];
    else champs[k] = v;
  }
  return {
    cas: nom,
    champs,
    lignes: [...Object.entries(champs).map(([k, v]) => `${k}: ${v}`), ...extra],
  };
}

const TABLE: readonly Cas[] = [
  cas('valide'),
  cas('videoId null', { videoId: 'null' }),
  cas('cle inconnue', {}, ['debut: 00:00:00']),
  cas('cle statut', {}, ['statut: brouillon']),
  cas('ligne de titre', {}, ['# un titre']),
  cas('cle repetee', {}, ['chapitre: 2']),
  cas('ligne vide', {}, ['']),
  cas('notions nues', { notions: `${M}.notion-fictive` }),
  cas('notions vides', { notions: '[]' }),
  cas('notion sans point', { notions: '[notion-fictive]' }),
  cas('objectif inconnu', { objectif: `${M}.objectif-absent` }),
  cas('objectif d un autre module', { objectif: objectifAutre }),
  cas('objectif absent', { objectif: null }),
  cas('chapitre null', { chapitre: 'null' }),
  cas('chapitre 0', { chapitre: '0' }),
  cas('premiere oui', { premiereDuModule: 'oui' }),
  cas('videoId lettres', { videoId: 'abc' }),
  cas('videoId entre guillemets', { videoId: `"${VIDEO}"` }),
  cas(`nom de ${CARTE_NOM_MAX} signes`, { carte: 'n'.repeat(CARTE_NOM_MAX) }),
  cas(`nom de ${CARTE_NOM_MAX + 1} signes`, { carte: 'n'.repeat(CARTE_NOM_MAX + 1) }),
  cas('nom en majuscules', { carte: 'Carte-fictive' }),
  cas('module inconnu', { module: 'module-absent' }),
  { cas: 'sans front-matter', champs: { ...BASE }, lignes: null },
];

const texteDe = (c: Cas) =>
  c.lignes === null ? CORPS : ['---', ...c.lignes, '---', CORPS].join('\n');

function raisonApp(c: Cas): string | null {
  const moduleId = c.champs['module'] ?? '';
  try {
    lireLecon({
      contentKey: `${moduleId}/${c.champs['carte'] ?? ''}`,
      moduleId,
      body: { texte: texteDe(c) },
    });
    return null;
  } catch (e) {
    if (e instanceof CarteRefusee) return e.raison;
    throw e;
  }
}

describe('les deux lecteurs du front-matter, le chargeur et le mesureur', () => {
  it.each(TABLE)('$cas : la meme raison des deux cotes', (c) => {
    expect(mesureur.refusFront(texteDe(c))).toBe(raisonApp(c));
  });

  it('la table porte des cartes lues et chaque famille de refus, avec la raison attendue', () => {
    const app = new Map(TABLE.map((c) => [c.cas, raisonApp(c)]));
    expect(app.get('valide')).toBeNull();
    expect(app.get('videoId null')).toBeNull();
    expect(app.get('cle inconnue')).toBe('front-matter-unknown-key');
    expect(app.get('ligne de titre')).toBe('front-matter-malformed');
    expect(app.get('notions nues')).toBe('front-matter-malformed');
    expect(app.get('objectif inconnu')).toBe('schema');
    expect(app.get('objectif d un autre module')).toBe('schema');
    expect(app.get('objectif absent')).toBe('front-matter-incomplete');
    expect(app.get('cle repetee')).toBe('front-matter-duplicate-key');
    expect(app.get('sans front-matter')).toBe('front-matter-missing');
    expect(app.get(`nom de ${CARTE_NOM_MAX + 1} signes`)).toBe('schema');
  });

  it('la largeur d un nom de carte est la meme des deux cotes', () => {
    expect(mesureur.CARTE_NOM_MAX).toBe(CARTE_NOM_MAX);
  });
});
