// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const envoi = vi.hoisted(() => ({
  reponse: { ok: true } as Record<string, unknown>,
  suite: [] as Record<string, unknown>[],
  panne: false,
  recus: [] as unknown[],
}));
vi.mock('@/app/(pedagogie)/formation/avant-test-actions', () => ({
  deposerAvantTestAction: vi.fn(async (x: unknown) => {
    envoi.recus.push(x);
    if (envoi.panne) throw new Error('network down');
    return envoi.suite.shift() ?? envoi.reponse;
  }),
}));

import { COPY } from '@/lib/pedagogie/copy';
import { ordreMontre } from '@/lib/pedagogie/melange-options';

import { AvantApres, AvantTest } from './avant-test';

const M = 'independance-education' as const;
const question = (n: number) => ({
  item: {
    id: `t-${n}`,
    enonce: `Enonce fictif ${n}`,
    options: [`Option ${n}a`, `Option ${n}b`, `Option ${n}c`],
  },
  enonceVu: String(n).repeat(64),
  n,
});

beforeEach(() => {
  envoi.reponse = { ok: true };
  envoi.suite.length = 0;
  envoi.panne = false;
  envoi.recus.length = 0;
});
afterEach(cleanup);

const toucher = async (texte: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: texte }));
  });
};

describe('AvantTest', () => {
  it('one question at a time, its number among all, the words of the block and the way past', () => {
    render(
      <AvantTest
        module={M}
        avantTest={{ total: 4, questions: [question(2), question(3), question(4)] }}
      />,
    );
    expect(screen.getByText(COPY['avant-test.surtitre'])).toBeTruthy();
    expect(screen.getByText(COPY['avant-test.titre'])).toBeTruthy();
    // The default matcher folds every white space of the page, the no-break space before « : » included ; fold the
    // words the same way, or the text on screen is never found.
    expect(screen.getByText(COPY['avant-test.texte'].replace(/\s+/g, ' '))).toBeTruthy();
    expect(screen.getByText('Question 2 sur 4')).toBeTruthy();
    expect(screen.getByText('Enonce fictif 2')).toBeTruthy();
    expect(screen.queryByText('Enonce fictif 3')).toBeNull();
    expect(screen.getByRole('button', { name: COPY['avant-test.passer'] })).toBeTruthy();
  });

  it('a touch sends the rank of the option in the bank, then the next ; after the last, the closing sentence', async () => {
    render(
      <AvantTest module={M} avantTest={{ total: 4, questions: [question(3), question(4)] }} />,
    );
    await toucher('Option 3c');
    expect(envoi.recus).toEqual([{ module: M, itemId: 't-3', enonceVu: '3'.repeat(64), choix: 2 }]);
    expect(screen.getByText('Question 4 sur 4')).toBeTruthy();
    await toucher('Option 4a');
    expect(envoi.recus[1]).toEqual({
      module: M,
      itemId: 't-4',
      enonceVu: '4'.repeat(64),
      choix: 0,
    });
    expect(screen.getByText(COPY['avant-test.fin'])).toBeTruthy();
    expect(screen.queryByText('Enonce fictif 4')).toBeNull();
    expect(screen.queryByRole('button', { name: COPY['avant-test.passer'] })).toBeNull();
  });

  it('options shown in another order than the bank: the touch sends the rank in the bank, never the place on screen', async () => {
    const base = question(5);
    const tirage = (essai: number) => ({ graine: 'graine-fictive', essai });
    const essai = [0, 1, 2, 3, 4, 5, 6, 7].find((e) =>
      ordreMontre(base.item.options, tirage(e)).some((rang, place) => rang !== place),
    );
    // The witness: one draw at least shows the options in another order than the bank.
    expect(essai).toBeDefined();
    const melange = tirage(essai!);
    const montre = ordreMontre(base.item.options, melange);
    const place = montre.findIndex((rang, k) => rang !== k);
    render(
      <AvantTest
        module={M}
        avantTest={{ total: 5, questions: [{ ...base, item: { ...base.item, melange } }] }}
      />,
    );
    const boutons = screen
      .getAllByRole('button')
      .filter((b) => b.textContent?.startsWith('Option 5'));
    expect(boutons.map((b) => b.textContent)).toEqual(montre.map((r) => base.item.options[r]));
    await toucher(base.item.options[montre[place]!]!);
    expect(envoi.recus).toEqual([
      { module: M, itemId: 't-5', enonceVu: '5'.repeat(64), choix: montre[place] },
    ]);
  });

  it('the page revalidated after each choice hands a shorter list: every question follows, none skipped', async () => {
    const liste = (...ns: number[]) => ({ total: 4, questions: ns.map(question) });
    const { rerender } = render(<AvantTest module={M} avantTest={liste(1, 2, 3, 4)} />);
    expect(screen.getByText('Question 1 sur 4')).toBeTruthy();
    await toucher('Option 1a');
    rerender(<AvantTest module={M} avantTest={liste(2, 3, 4)} />);
    expect(screen.getByText('Question 2 sur 4')).toBeTruthy();
    await toucher('Option 2a');
    rerender(<AvantTest module={M} avantTest={liste(3, 4)} />);
    expect(screen.getByText('Question 3 sur 4')).toBeTruthy();
    await toucher('Option 3a');
    rerender(<AvantTest module={M} avantTest={liste(4)} />);
    expect(screen.getByText('Question 4 sur 4')).toBeTruthy();
    await toucher('Option 4a');
    expect(envoi.recus.map((r) => (r as { itemId: string }).itemId)).toEqual([
      't-1',
      't-2',
      't-3',
      't-4',
    ]);
    expect(screen.getByText(COPY['avant-test.fin'])).toBeTruthy();
  });

  it('a second choice refused moves on, with no error on screen', async () => {
    envoi.reponse = { ok: false, error: 'already_answered' };
    render(
      <AvantTest module={M} avantTest={{ total: 4, questions: [question(1), question(2)] }} />,
    );
    await toucher('Option 1b');
    expect(screen.getByText('Question 2 sur 4')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('every answer refused by the server: the block closes, never saying anything was noted', async () => {
    envoi.reponse = { ok: false, error: 'step_closed' };
    render(
      <AvantTest module={M} avantTest={{ total: 4, questions: [question(3), question(4)] }} />,
    );
    await toucher('Option 3a');
    await toucher('Option 4b');
    expect(screen.queryByText(COPY['avant-test.fin'])).toBeNull();
    expect(screen.queryByText(COPY['avant-test.titre'])).toBeNull();
    expect(envoi.recus).toHaveLength(2);
  });

  it('every send failing (no network): the block closes, never saying anything was noted', async () => {
    envoi.panne = true;
    render(<AvantTest module={M} avantTest={{ total: 4, questions: [question(4)] }} />);
    await toucher('Option 4c');
    expect(screen.queryByText(COPY['avant-test.fin'])).toBeNull();
    expect(screen.queryByText(COPY['avant-test.titre'])).toBeNull();
  });

  it('one answer kept among refused ones: the closing sentence says it is noted', async () => {
    envoi.suite.push({ ok: false, error: 'already_answered' }, { ok: true });
    render(
      <AvantTest module={M} avantTest={{ total: 4, questions: [question(3), question(4)] }} />,
    );
    await toucher('Option 3a');
    await toucher('Option 4a');
    expect(screen.getByText(COPY['avant-test.fin'])).toBeTruthy();
  });

  it('« Passer » leaves the block, nothing sent', async () => {
    render(<AvantTest module={M} avantTest={{ total: 4, questions: [question(1)] }} />);
    await toucher(COPY['avant-test.passer']);
    expect(screen.queryByText(COPY['avant-test.titre'])).toBeNull();
    expect(envoi.recus).toEqual([]);
  });

  it('the way past starts no video, so its words never promise one', () => {
    expect(COPY['avant-test.passer']).not.toMatch(/vid[eé]o/i);
    expect(COPY['avant-test.passer']).toBe('Passer');
  });
});

// The sheet and the screens it is compared with, read as the language tests of the sheet read it.
const lire = (fichier: string) => readFileSync(path.join(import.meta.dirname, fichier), 'utf8');
const FEUILLE = lire('../../app/(pedagogie)/formation.css');
const regle = (selecteur: string) => FEUILLE.includes(`[data-formation] ${selecteur} {`);

describe('AvantTest, drawn as the screens beside it', () => {
  it('each answer is a choice of the end test, « Passer » the calm button of the opening', () => {
    // Two classes no sheet defined drew four lines of centred text and a bare word.
    expect(lire('test-de-notion.tsx')).toContain('className="fx-porte-options"');
    expect(lire('question-en-salle.tsx')).toContain('className="fx-porte-option"');
    expect(lire('ouverture-module.tsx')).toContain('className="fx-btn fx-btn-calme"');
    for (const s of ['.fx-porte-options', '.fx-porte-option', '.fx-btn', '.fx-btn.fx-btn-calme'])
      expect(regle(s), s).toBe(true);
    render(<AvantTest module={M} avantTest={{ total: 4, questions: [question(1)] }} />);
    for (const t of ['Option 1a', 'Option 1b', 'Option 1c']) {
      const b = screen.getByRole('button', { name: t });
      expect(b.className, t).toBe('fx-porte-option');
      expect(b.parentElement!.className, t).toBe('fx-porte-options');
    }
    expect(screen.getByRole('button', { name: COPY['avant-test.passer'] }).className).toBe(
      'fx-btn fx-btn-calme',
    );
  });

  it('in normal colours every answer shows its frame, the thin line of the choices of the self-evaluation', () => {
    // A button has no radio: the end test's choices say « touch me » by their system radio, these answers by a frame.
    // Long sentences break on two or three lines: the radius of the choice cards (12px), not the pill of one-line choices.
    const debut = '[data-formation] .fx-avant-test .fx-porte-option {';
    const i = FEUILLE.indexOf(debut);
    expect(i).toBeGreaterThan(-1);
    const corps = FEUILLE.slice(i + debut.length, FEUILLE.indexOf('}', i));
    expect(corps).toMatch(/box-shadow:\s*inset 0 0 0 1px var\(--fx-t3\)/);
    expect(corps).toMatch(/border-radius:\s*12px/);
    expect(corps).toMatch(/padding:\s*12px 16px/);
    // Every value comes from rules already in the sheet: the frame of the self-evaluation, the radius of a choice card.
    // The new rule counts once: the value must also live in at least one older rule.
    expect(
      FEUILLE.split('box-shadow: inset 0 0 0 1px var(--fx-t3);').length - 1,
    ).toBeGreaterThanOrEqual(2);
    expect(FEUILLE).toMatch(
      /\.fx-auto-eval \.fx-porte-option \{\s*padding: 0 12px;\s*border-radius: 12px;/,
    );
  });

  it('forced colours: every answer and « Passer » keep the border of the buttons of the formation', () => {
    // The selectors of the forced-colours blocks that draw `border: 1px solid CanvasText`, the rule of the buttons.
    const debut = '@media (forced-colors: active) {';
    const selecteurs: string[] = [];
    for (let i = FEUILLE.indexOf(debut); i !== -1; i = FEUILLE.indexOf(debut, i + 1)) {
      let j = i + debut.length;
      for (let p = 1; j < FEUILLE.length && p > 0; j++)
        p += FEUILLE[j] === '{' ? 1 : FEUILLE[j] === '}' ? -1 : 0;
      const bloc = FEUILLE.slice(i + debut.length, j - 1).replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of bloc.matchAll(/([^{}]+)\{([^{}]*)\}/g))
        if (/border:\s*1px solid CanvasText/.test(m[2]!)) selecteurs.push(m[1]!.trim());
    }
    const couvert = (el: Element) =>
      selecteurs.some((s) => {
        try {
          return el.matches(s);
        } catch {
          return false;
        }
      });
    render(
      <div data-formation="">
        <AvantTest module={M} avantTest={{ total: 4, questions: [question(1)] }} />
      </div>,
    );
    // The witness: the calm button of the opening is covered by the rule it follows.
    expect(couvert(screen.getByRole('button', { name: COPY['avant-test.passer'] }))).toBe(true);
    for (const t of ['Option 1a', 'Option 1b', 'Option 1c'])
      expect(couvert(screen.getByRole('button', { name: t })), t).toBe(true);
  });
});

describe('AvantApres', () => {
  it('each line: the statement, his choice before and at the test, each marked', () => {
    render(
      <AvantApres
        lignes={[
          {
            itemId: 't-1',
            enonce: 'Enonce fictif 1',
            avant: 'Option 1a',
            avantJuste: false,
            apres: 'Option 1b',
            apresJuste: true,
          },
          {
            itemId: 't-3',
            enonce: 'Enonce fictif 3',
            avant: 'Option 3b',
            avantJuste: false,
            apres: 'Option 3a',
            apresJuste: false,
          },
        ]}
      />,
    );
    expect(screen.getByText(COPY['avant-apres.titre'])).toBeTruthy();
    expect(screen.getByText('Enonce fictif 1')).toBeTruthy();
    expect(screen.getByText('Option 3b')).toBeTruthy();
    expect(screen.getAllByText(COPY['avant-apres.avant'])).toHaveLength(2);
    expect(screen.getAllByText(COPY['avant-apres.apres'])).toHaveLength(2);
    expect(screen.getAllByText(COPY['avant-apres.juste'])).toHaveLength(1);
    expect(screen.getAllByText(COPY['avant-apres.pas-encore'])).toHaveLength(3);
  });

  it('no line: nothing drawn', () => {
    const { container } = render(<AvantApres lignes={[]} />);
    expect(container.innerHTML).toBe('');
  });

  it('« Juste » and « Pas encore », written as the corrections write « Juste »', () => {
    expect(COPY['avant-apres.juste']).toBe('Juste');
    expect(COPY['avant-apres.pas-encore']).toBe('Pas encore');
    expect(COPY['avant-apres.juste']).toBe(COPY['carte.test.juste']);
  });
});

describe('AvantApres, drawn as the corrections and the mirror beside it', () => {
  // It was a bare definition list, « juste » and « pas encore » in one grey, a wall of small text.
  const LIGNE = {
    itemId: 't-1',
    enonce: 'Enonce fictif 1',
    avant: 'Option 1a',
    avantJuste: false,
    apres: 'Option 1b',
    apresJuste: true,
  };
  const dessiner = () =>
    render(
      <div data-formation="">
        <AvantApres lignes={[LIGNE]} />
      </div>,
    ).container;
  // The selectors of every rule of the sheet whose body matches, split at the top level (never inside :is()).
  const selecteursDe = (corps: RegExp) =>
    [...FEUILLE.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((m) => corps.test(m[2]!))
      .flatMap((m) => m[1]!.split(/,(?![^()]*\))/).map((s) => s.trim().replace(/::before$/, '')));
  const touche = (el: Element, selecteurs: string[]) =>
    selecteurs.some((s) => {
      try {
        return el.matches(s);
      } catch {
        return false;
      }
    });

  it('his « avant » beside his « après », each answer under its mark, as the two sides of the mirror', () => {
    const c = dessiner();
    const cotes = [...c.querySelectorAll('.fx-avant-apres-paires > [data-cote]')];
    expect(cotes.map((p) => p.getAttribute('data-cote'))).toEqual(['avant', 'apres']);
    const [avant, apres] = cotes;
    expect(avant!.querySelector('dt')!.textContent).toBe(COPY['avant-apres.avant']);
    expect(apres!.querySelector('dt')!.textContent).toBe(COPY['avant-apres.apres']);
    expect(avant!.querySelector('dd')!.getAttribute('data-reussie')).toBe('non');
    expect(apres!.querySelector('dd')!.getAttribute('data-reussie')).toBe('oui');
    expect(avant!.querySelector('dd > .fx-test-verdict')!.textContent).toBe(
      COPY['avant-apres.pas-encore'],
    );
    expect(apres!.querySelector('dd > .fx-test-verdict')!.textContent).toBe(
      COPY['avant-apres.juste'],
    );
    // The « après » side under the blue line of the mirror's « après » side, the same value in both rules.
    const bleu = /border-top:\s*2px solid var\(--fx-bleu\)/;
    expect(touche(apres!, selecteursDe(bleu))).toBe(true);
    expect(touche(avant!, selecteursDe(bleu))).toBe(false);
    expect(regle(".fx-miroir-cote[data-cote='apres']")).toBe(true);
    // Each question a line of the corrections: its hairline above, the size of the body.
    const li = c.querySelector('.fx-avant-apres-liste > li')!;
    expect(touche(li, selecteursDe(/border-top:\s*1px solid var\(--fx-encre-fine\)/))).toBe(true);
    expect(touche(li, selecteursDe(/font-size:\s*17px/))).toBe(true);
  });

  it('its marks are the corrections own: a check for a right one, a ring otherwise, kept in forced colours', () => {
    const c = dessiner();
    const juste = c.querySelector("dd[data-reussie='oui'] > .fx-test-verdict")!;
    const pas = c.querySelector("dd[data-reussie='non'] > .fx-test-verdict")!;
    const coche = selecteursDe(/rotate\(-45deg\)/);
    expect(touche(juste, coche)).toBe(true);
    expect(touche(pas, coche)).toBe(false);
    // The ring every verdict draws, the right ones' check in the system's highlight.
    expect(touche(pas, selecteursDe(/border:\s*2px solid var\(--fx-t1\)/))).toBe(true);
    expect(touche(juste, selecteursDe(/border-color:\s*Highlight/))).toBe(true);
  });
});
