import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/(pedagogie)/formation/actions', () => ({ refuserAdaptationAction: vi.fn() }));

import { ControleDuModule } from '@/components/pedagogie/controle-du-module';
import { COPY } from '@/lib/pedagogie/copy';
import type { EvaluationVue } from '@/lib/pedagogie/fin-du-module';

/** « Ce que tu sais faire » on the end screen, his word beside his answers. Invented texts only. */
const VERDICTS = [
  { id: 'independance-education.un', texte: 'Objectif un', etat: 'acquis' as const },
  { id: 'independance-education.deux', texte: 'Objectif deux', etat: 'pas-encore' as const },
];
/** In another order than the check: each state goes to its objective by its id, never by its rank. */
const EVALUATIONS: readonly EvaluationVue[] = [
  { id: 'independance-education.deux', objectif: 'Objectif deux', etat: 'je-sais-le-faire' },
  { id: 'independance-education.un', objectif: 'Objectif un', etat: 'je-ne-sais-pas' },
];
const rendu = (
  revisionsActives: boolean,
  verdicts: typeof VERDICTS = VERDICTS,
  evaluations: readonly EvaluationVue[] = EVALUATIONS,
) =>
  renderToStaticMarkup(
    <ControleDuModule
      verdicts={verdicts}
      evaluations={evaluations}
      revisionsActives={revisionsActives}
    />,
  );
const texte = (html: string) => html.replace(/<[^>]+>/g, ' ');
/** The words of each line of the list, as they are read. */
const lignes = (html: string) =>
  [...html.matchAll(/<li class="fx-controle-ligne">(.*?)<\/li>/gs)].map((m) =>
    texte(m[1]!).replace(/\s+/g, ' ').trim(),
  );

describe('ControleDuModule', () => {
  it('une ligne par objectif, une seule fois : selon toi puis selon tes reponses, sans aucun chiffre', () => {
    const html = rendu(true);
    expect(lignes(html)).toEqual([
      'Objectif un selon toi Je ne sais pas selon tes réponses Acquis',
      'Objectif deux selon toi Je sais le faire selon tes réponses Pas encore',
    ]);
    expect(texte(html)).not.toMatch(/\d/);
  });

  it('le titre et les deux noms de colonne sont les mots des deux titres existants, coupes a leur virgule', () => {
    const html = rendu(true);
    const titre = /<h2[^>]*>(.*?)<\/h2>/.exec(html)![1];
    const noms = [...html.matchAll(/<dt[^>]*>(.*?)<\/dt>/g)].map((m) => m[1]);
    expect(noms).toHaveLength(4);
    expect(`${titre}, ${noms[0]}`).toBe(COPY['miroir.auto-evaluation']);
    expect(`${titre}, ${noms[1]}`).toBe(COPY['controle.titre']);
  });

  it('un objectif sans auto-evaluation : sa colonne dit l absence, son verdict reste', () => {
    const attendu = [
      `Objectif un selon toi ${COPY['miroir.absent']} selon tes réponses Acquis`,
      'Objectif deux selon toi Je sais le faire selon tes réponses Pas encore',
    ];
    // Asked and never answered, or not in the list at all: the same line.
    const [deux, un] = EVALUATIONS as [EvaluationVue, EvaluationVue];
    expect(lignes(rendu(true, VERDICTS, [deux, { ...un, etat: null }]))).toEqual(attendu);
    expect(lignes(rendu(true, VERDICTS, [deux]))).toEqual(attendu);
  });

  it('le controle non lu : son auto-evaluation reste, seule, sans colonne ni verdict', () => {
    const html = rendu(true, []);
    expect(lignes(html)).toEqual([
      'Objectif deux selon toi Je sais le faire',
      'Objectif un selon toi Je ne sais pas',
    ]);
    expect(html).not.toContain(COPY['controle.acquis']);
  });

  it('revisions actives : la phrase existante, sans bouton', () => {
    const html = rendu(true);
    expect(html).toContain(COPY['choix.revisions.actives']);
    expect(html).not.toContain(COPY['choix.revisions.arretees']);
    expect(html).not.toContain('<button');
  });

  it('revisions arretees : la phrase existante et Les reprendre, jamais la phrase des revisions actives', () => {
    const html = rendu(false);
    expect(html).toContain(COPY['choix.revisions.arretees']);
    expect(html).toContain(COPY['choix.revisions.reprendre']);
    expect(html).not.toContain(COPY['choix.revisions.actives']);
  });

  it('sa propre section, hors du miroir', () => {
    const html = rendu(true);
    expect(html.startsWith('<section class="fx-controle" aria-labelledby="controle-titre">')).toBe(
      true,
    );
    expect(html).not.toContain('fx-miroir');
  });

  it('ni controle ni auto-evaluation : aucune section', () => {
    expect(rendu(true, [], [])).toBe('');
  });
});
