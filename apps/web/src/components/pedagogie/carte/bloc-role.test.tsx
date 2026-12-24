// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { lireCarte, type Noeud, TYPES_BLOC } from '@/lib/pedagogie/lecon/schema';

/**
 * Each block of a card is drawn for its role, never as a bare paragraph by default: a type of the schema with no
 * branch of its own fell to plain text and passed every check.
 * Fictitious words and a fictitious video id of nine digits only, no word of a real card.
 */
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  deposerProductionAction: vi.fn(),
  jouerExerciceAction: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: vi.fn(),
  bougieSuivanteAction: vi.fn(),
  vingtAvenirsAction: vi.fn(),
}));

import { CarteLecon, consigneLue } from './carte-lecon';

afterEach(cleanup);

const V = '900000001';
const QUESTION = '::: question-libre id=production-fictive\nUne consigne fictive.\n:::\n';

const carte = (noeuds: Noeud[], replays: Record<number, string> = {}) => {
  const indice = noeuds.findIndex((n) => n.nature === 'bloc' && n.bloc.type === 'question-libre');
  return (
    <CarteLecon
      numero={2}
      total={9}
      titre="Carte fictive"
      videoId={V}
      noeuds={noeuds}
      faites={[]}
      replays={replays}
      // An image served: without it a capture shows its legend alone, on purpose (carte-apprendre.test.tsx).
      captures={{ 'capture-fictive': { src: '/fictive.png', largeur: 640, hauteur: 360 } }}
      production={{ indice, cle: 'module-fictif.production-fictive' }}
      envoyer={async () => ({ niveau: 'none' as const })}
    />
  );
};
/** Words as read: the card sets a narrow non-breaking space before « ? » (French typography, bloc-texte.tsx). */
const mots = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/gu, ' ');
const corps = (texte: string) => {
  const { container } = render(carte(lireCarte(`${texte}\n${QUESTION}`)));
  return container.querySelector('.fx-carte-corps') as HTMLElement;
};

/**
 * The only types a card may still show as its plain paragraphs, each for a written reason. Any other type of the
 * schema, today's or one added tomorrow, must reach a branch of its own: a test red, never a silent paragraph.
 */
const TEXTE_VOULU: Record<string, string> = {
  // The worked examples of module 1 (2 blocks) and of modules 4 and 5 (3): their answer folds apart (reponseAOuvrir).
  exercice: 'module 1 tel quel',
  // No card of the five modules uses them: a first use must come with its own drawing.
  definition: 'aucune carte',
  'auto-eval': 'aucune carte',
};
const ATTRIBUTS: Record<string, Record<string, string>> = {
  schema: { id: 'dessin-fictif' },
  analogie: { id: 'analogie-fictive' },
  capture: { id: 'capture-fictive' },
  simulateur: { id: 'simulateur-fictif' },
  'lien-replay': { video: V, debut: '01:00', fin: '02:00' },
  'question-libre': { id: 'production-fictive' },
  corrige: { id: 'production-fictive' },
};

/** A card in scene is one screen of its own, never a block among others: `scene-lecon.test.tsx` plays it. */
const EN_SCENE = ['scene', 'moment'];

describe('chaque type de bloc du schema a son rendu', () => {
  it('une scene et ses moments rendent leur ecran, a la place du corps de la carte', () => {
    const moment = (id: string) => `::: moment id=${id}\n# Un titre fictif\n:::\n`;
    const { container } = render(
      carte(
        lireCarte(
          `::: scene acteur=lumieres\nUne image fictive.\n@donnees {"etats":{"un":{},"deux":{}}}\n:::\n${moment('un')}\n${moment('deux')}\n${QUESTION}`,
        ),
      ),
    );
    expect(container.querySelectorAll('.fx-scene-moment')).toHaveLength(2);
    expect(container.querySelector('article.fx-carte')).toBeNull();
  });
  it.each(TYPES_BLOC.filter((t) => !EN_SCENE.includes(t)))('%s', (type) => {
    const bloc: Noeud = {
      nature: 'bloc',
      bloc: { type, attributs: ATTRIBUTS[type] ?? {}, texte: 'Un texte fictif de bloc.' },
    };
    const noeuds: Noeud[] = type === 'question-libre' ? [bloc] : [bloc, ...lireCarte(QUESTION)];
    const { container } = render(carte(noeuds, { 0: '/adresse-fictive' }));
    const premier = container.querySelector('.fx-carte-corps')?.firstElementChild;
    expect(premier, type).not.toBeNull();
    if (type in TEXTE_VOULU) expect(premier?.className).toBe('fx-carte-texte');
    else
      expect(premier?.className, `${type} rendu en simple paragraphe`).not.toBe('fx-carte-texte');
  });
});

describe('exercice court : il fait d abord, la reponse se decouvre ensuite', () => {
  const EXO = `::: exercice-court\nUne situation fictive ?\n- Une option fictive [${V} 01:02].\n- Une autre option fictive.\n- Je ne sais pas encore.\n:::\n\nRéponse : un verdict fictif.\n`;
  it('son nom, sa question, ses options en vraie liste, sans case ni marqueur brut', () => {
    const bloc = corps(EXO).querySelector('.fx-bloc-exercice') as HTMLElement;
    expect(bloc).not.toBeNull();
    expect(bloc.querySelector('.fx-bloc-nom')?.textContent).toBe(COPY['carte.bloc.exercice-court']);
    expect(mots(bloc.querySelector('p:not(.fx-bloc-nom)'))).toBe('Une situation fictive ?');
    const options = [...bloc.querySelectorAll('ul > li')].map((li) => li.textContent ?? '');
    expect(options).toHaveLength(3);
    expect(options[1]).toBe('Une autre option fictive.');
    expect(options.join(' ')).not.toMatch(/^- |\[900000001/);
    expect(bloc.querySelector('input')).toBeNull();
  });
  it('sa reponse reste sous un repli natif ferme, apres lui', () => {
    const c = corps(EXO);
    const repli = c.querySelector('.fx-bloc-exercice + details.fx-carte-reponse');
    expect(repli).not.toBeNull();
    expect(repli?.hasAttribute('open')).toBe(false);
    expect(repli?.textContent).toContain('un verdict fictif');
  });
  it('des lignes numerotees font une liste ordonnee ; sans option, aucune liste', () => {
    const num = corps(
      '::: exercice-court\nClasse chaque ligne fictive.\n1. Ligne fictive un.\n2. Ligne fictive deux.\n:::\n',
    );
    expect(
      [...num.querySelectorAll('.fx-bloc-exercice ol > li')].map((l) => l.textContent),
    ).toEqual(['Ligne fictive un.', 'Ligne fictive deux.']);
    const seul = corps('::: exercice-court\nUn calcul fictif ?\n:::\n');
    expect(seul.querySelector('.fx-bloc-exercice :is(ul, ol)')).toBeNull();
    expect(mots(seul.querySelector('.fx-bloc-exercice p:not(.fx-bloc-nom)'))).toBe(
      'Un calcul fictif ?',
    );
  });
});

describe('corrige : ce qu il compare a sa reponse', () => {
  it('une reponse, puis ses trois points en vraie liste, sans marque brute ni verdict', () => {
    const bloc = corps(
      '::: corrige id=q\nUne reponse fictive.\nSa suite fictive.\n- Un point.\n- Deux points.\n- Trois points.\n:::\n',
    ).querySelector('.fx-bloc-corrige') as HTMLElement;
    expect([...bloc.children].map((e) => e.textContent)).toEqual([
      COPY['carte.bloc.corrige'],
      'Une reponse fictive.',
      'Sa suite fictive.',
      COPY['carte.bloc.corrige.points'],
      'Un point.Deux points.Trois points.',
    ]);
    expect([...bloc.querySelectorAll('ul > li')].map((l) => l.textContent)).toEqual([
      'Un point.',
      'Deux points.',
      'Trois points.',
    ]);
    expect(bloc.querySelector('input, [role="status"]')).toBeNull();
  });
});

describe('piege, liste et hors perimetre', () => {
  it('le piege se nomme d abord, puis dit l erreur et ce qu on fait a la place, dans l ordre ecrit', () => {
    const bloc = corps(
      '::: piege\nUne erreur fictive.\nCe qu on fait a la place, fictif.\n:::\n',
    ).querySelector('.fx-bloc-piege');
    expect(bloc?.querySelector('.fx-bloc-nom')?.textContent).toBe(COPY['carte.bloc.piege']);
    expect(
      [...(bloc?.querySelectorAll('p:not(.fx-bloc-nom)') ?? [])].map((p) => p.textContent),
    ).toEqual(['Une erreur fictive.', 'Ce qu on fait a la place, fictif.']);
  });
  it('la liste est une vraie liste, une ligne un point, avec ou sans tiret, sans case a cocher', () => {
    const c = corps('::: checklist\n- Un geste fictif.\nUn autre geste fictif.\n:::\n');
    const items = [...c.querySelectorAll('ul.fx-bloc-liste > li')].map((li) => li.textContent);
    expect(items).toEqual(['Un geste fictif.', 'Un autre geste fictif.']);
    expect(c.querySelector('input')).toBeNull();
  });
  it('le hors perimetre est une ligne calme, son nom puis ce que la carte ne traite pas', () => {
    const bloc = corps(
      '::: hors-perimetre\nDes mots fictifs hors de la carte.\n:::\n',
    ).querySelector('.fx-bloc-hors');
    expect(bloc?.querySelector('.fx-bloc-nom')?.textContent).toBe(
      COPY['carte.bloc.hors-perimetre'],
    );
    expect(bloc?.textContent).toContain('Des mots fictifs hors de la carte.');
  });
  it('sans script, la page servie porte tout : options, liste, piege, et la reponse sous un repli', () => {
    const html = renderToStaticMarkup(
      carte(
        lireCarte(
          '::: exercice-court\nUne situation fictive ?\n- Une option fictive.\n:::\n\nRéponse : un verdict fictif.\n\n' +
            '::: piege\nUne erreur fictive.\n:::\n\n::: checklist\n- Un geste fictif.\n:::\n' +
            QUESTION,
        ),
      ),
    );
    expect(html).toContain('<li>Une option fictive.</li>');
    expect(html).toContain('<li>Un geste fictif.</li>');
    expect(html).toMatch(/<details[^>]*>[\s\S]*un verdict fictif/);
    expect(html).toContain('Une erreur fictive.');
  });
});

describe('leur feuille : neuve, a cote de formation.css, sans decor', () => {
  const dossier = join(process.cwd(), 'src', 'app', '(pedagogie)');
  const lire = (f: string) => readFileSync(join(dossier, f), 'utf8');
  it('importee juste apres formation.css', () => {
    expect(lire('layout.tsx')).toMatch(
      /import '\.\/formation\.css';\r?\nimport '\.\/formation-blocs\.css';/,
    );
  });
  it('ses jetons en sombre et en clair, les couleurs forcees ; ses regles ne lisent que des jetons', () => {
    const css = lire('formation-blocs.css');
    expect(css).toMatch(/^\[data-formation\] \{[^}]*--fx-bloc-/m);
    expect(css).toMatch(/^\.light \[data-formation\] \{[^}]*--fx-bloc-/m);
    expect(css).toContain('@media (forced-colors: active)');
    // Its comments are words, not rules ; its two token blocks hold its colours.
    const regles = css
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^(?:\.light )?\[data-formation\] \{[^}]*\}/gm, '');
    expect(regles).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|\bred\b/i);
  });
  it('ni bordure a gauche, ni coin arrondi, ni fond de carte ; un mouvement aurait sa version reduite', () => {
    const css = lire('formation-blocs.css');
    expect(css).not.toMatch(/border-left|border-radius|background(?:-color)?\s*:/);
    if (/transition|animation/.test(css)) expect(css).toContain('prefers-reduced-motion: reduce');
  });
  it('une liste garde ses puces et une liste numerotee ses numeros : formation.css les efface, une reponse les cite', () => {
    // Seen on a phone: « Réponse : 1 simulé ; 2 et 3 réels » under four lines without their numbers. A list
    // without its markers also loses its role for VoiceOver in Safari.
    const css = lire('formation-blocs.css');
    expect(css).toMatch(/:is\(ul\.fx-bloc-liste, ul\.fx-bloc-options\) \{\s*list-style: disc/);
    expect(css).toMatch(/:is\(ol\.fx-bloc-liste, ol\.fx-bloc-options\) \{\s*list-style: decimal/);
  });
});

describe('la question du debut : une option se touche, et la reponse au bas de la carte la rappelle', () => {
  const DEBUT = `::: exercice-court\nAvant de lire. Une situation fictive ?\n- Une option fictive.\n- Une autre option fictive.\n- Je ne sais pas encore.\n:::\n\nUn paragraphe fictif du cours.\n\nRéponse à la question du début : un verdict fictif.\n`;
  const noeuds = () => lireCarte(`${DEBUT}\n${QUESTION}`);
  const rappel = (option: string) =>
    COPY['carte.exercice.ton-choix'].replace('{choix}', () => option).replace(/\s+/gu, ' ');

  it('un choix a la fois, nomme par la question ; rappele au-dessus de sa reponse, jamais avant', () => {
    const { container, getByRole, getByLabelText } = render(carte(noeuds()));
    expect(
      mots(document.getElementById(getByRole('radiogroup').getAttribute('aria-labelledby')!)),
    ).toBe('Avant de lire. Une situation fictive ?');
    const rondes = [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(rondes).toHaveLength(3);
    expect(rondes.filter((r) => r.checked)).toHaveLength(0);
    expect(container.querySelector('.fx-carte-ton-choix')).toBeNull();
    const blocs = container.querySelector('.fx-carte-corps')!.children.length;
    fireEvent.click(getByLabelText('Une option fictive.'));
    fireEvent.click(getByLabelText('Une autre option fictive.'));
    expect(rondes.map((r) => r.checked)).toEqual([false, true, false]);
    const dit = container.querySelector('.fx-carte-ton-choix')!;
    expect(mots(dit)).toBe(rappel('Une autre option fictive.'));
    expect(mots(dit.nextElementSibling)).toContain(
      'Réponse à la question du début : un verdict fictif.',
    );
    expect(dit.previousElementSibling).toBeNull();
    expect(mots(dit.parentElement!.previousElementSibling)).toBe('Un paragraphe fictif du cours.');
    // The ranks of the blocks (`data-bloc`) never move: his reading is kept by them.
    expect(container.querySelector('.fx-carte-corps')!.children).toHaveLength(blocs);
  });

  it('sa reponse dessinee avec la lecture d un replay rappelle aussi son choix', () => {
    const [exercice, suite] = DEBUT.split('Un paragraphe fictif du cours.');
    const lus = lireCarte(
      `${exercice}\n${QUESTION}\n::: lien-replay video=900000001 debut=01:00 fin=02:00\nCompare avec ta lecture.\n:::\n\nUn paragraphe fictif du cours.${suite}`,
    );
    const { container, getByLabelText } = render(carte(lus));
    fireEvent.click(getByLabelText('Une option fictive.'));
    const dits = [...container.querySelectorAll('.fx-carte-lecture .fx-carte-ton-choix')];
    expect(dits.map(mots)).toEqual([rappel('Une option fictive.')]);
    expect(mots(dits[0]!.nextElementSibling)).toContain('Réponse à la question du début');
  });

  it('rien ne part au serveur : ni geste d exercice, ni envoi, ni champ dans un formulaire', () => {
    const requete = vi.fn();
    vi.stubGlobal('fetch', requete);
    const { container, getByLabelText } = render(carte(noeuds()));
    fireEvent.click(getByLabelText('Une option fictive.'));
    expect(requete).not.toHaveBeenCalled();
    expect(container.querySelector('form input[type="radio"]')).toBeNull();
    vi.unstubAllGlobals();
  });

  it('sans JavaScript (le HTML du serveur) : la liste d aujourd hui, sans rond', () => {
    const html = renderToStaticMarkup(carte(noeuds()));
    expect(html).not.toContain('type="radio"');
    expect(html).toContain('<ul class="fx-bloc-options"><li>Une option fictive.</li>');
  });

  it('une reponse juste sous l exercice a deja son bouton : la liste reste une liste', () => {
    const c = corps(
      DEBUT.replace('Un paragraphe fictif du cours.\n\nRéponse à la question du début', 'Réponse'),
    );
    expect(c.querySelectorAll('input[type="radio"]')).toHaveLength(0);
    expect(c.querySelector('details.fx-carte-reponse')).not.toBeNull();
  });
});

describe('la consigne : sa premiere phrase a part, la voie sans outil repliee, les mots de la carte', () => {
  it.each([
    [
      'la question est le titre du repli, sans montant reste a la consigne',
      'Ouvre un graphique fictif. Écris ce que tu y lis. Pas encore de compte, ou ton compte ne le permet pas ? Fais-le sur le schéma. Sans montant.',
      'Ouvre un graphique fictif.\nÉcris ce que tu y lis. Sans montant.',
      {
        titre: 'Pas encore de compte, ou ton compte ne le permet pas ?',
        texte: 'Fais-le sur le schéma.',
      },
    ],
    [
      'une phrase qui commence par « Sans replay, » se coupe a sa virgule',
      'Rejoue un trade fictif. Écris-le. Sans replay, un graphique passé suffit.',
      'Rejoue un trade fictif.\nÉcris-le.',
      { titre: 'Sans replay', texte: 'Un graphique passé suffit.' },
    ],
    [
      'une phrase d exigence qui suit sans montant n est jamais repliee',
      'Lis une page fictive. Sans challenge ? Prends une autre page. Sans montant : seulement des %.',
      'Lis une page fictive.\nSans montant : seulement des %.',
      { titre: 'Sans challenge ?', texte: 'Prends une autre page.' },
    ],
    [
      'des mots voisins ne se replient pas, et rien ne se perd',
      'Sans plan fictif, pas de bonne décision. Sans le nommer, écris-le. Aucune ? Écris celle qui te guette.',
      'Sans plan fictif, pas de bonne décision.\nSans le nommer, écris-le. Aucune ? Écris celle qui te guette.',
      null,
    ],
    [
      'une consigne en lignes garde ses lignes',
      'Réponds.\n1. Pas de compte : écris « aucun ».',
      'Réponds.\n1. Pas de compte : écris « aucun ».',
      null,
    ],
  ])('%s', (_nom, texte, consigne, cas) => {
    expect(consigneLue(texte)).toEqual({ consigne, cas });
  });

  it('a l ecran : le repli natif ferme, sous la question, dans le meme bloc ; le champ garde sa consigne', () => {
    const c = corps('Un texte fictif.\n').parentElement!;
    expect(c.querySelector('.fx-question-cas')).toBeNull();
    cleanup();
    const { container } = render(
      carte(
        lireCarte(
          '::: question-libre id=production-fictive\nOuvre un graphique fictif. Écris ce que tu y lis. Pas de replay ? Prends le schéma. Sans montant.\n:::\n\nUne lecture fictive.\n',
        ),
      ),
    );
    const blocs = [...container.querySelector('.fx-carte-corps')!.children];
    expect(blocs).toHaveLength(2);
    const [question, repli] = blocs[0]!.children;
    expect(question!.className).toBe('fx-question');
    expect([...question!.querySelectorAll('.fx-question-consigne p')].map(mots)).toEqual([
      'Ouvre un graphique fictif.',
      'Écris ce que tu y lis.',
    ]);
    expect(question!.textContent).toContain(COPY['carte.question.sans-montant']);
    expect([repli!.tagName, repli!.hasAttribute('open')]).toEqual(['DETAILS', false]);
    expect(mots(repli!.querySelector('summary'))).toBe('Pas de replay ?');
    expect(mots(repli!.querySelector('.fx-carte-repli-corps'))).toBe('Prends le schéma.');
  });
});

describe('la feuille du premier regard (section ECRANS)', () => {
  const css = readFileSync(
    join(process.cwd(), 'src', 'app', '(pedagogie)', 'formation.css'),
    'utf8',
  );
  /** The last declaration wins at an equal weight: read as the browser does, whatever the width. */
  const dernier = (selecteur: string, propriete: string) =>
    css
      .split(`${selecteur} {`)
      .slice(1)
      .flatMap((r) => r.split('}')[0]!.split(`  ${propriete}: `).slice(1))
      .at(-1)!
      .split(';')[0]!;

  it('une citation est plus petite et plus legere que le titre de la carte, a toute largeur', () => {
    const plafond = parseFloat(dernier('.fx-citation-texte', 'font-size').split(', ').at(-1)!);
    expect(plafond).toBeLessThan(32); // the smallest title of a card (320 px wide)
    expect(plafond).toBeLessThanOrEqual(24);
    expect(Number(dernier('.fx-citation-texte', 'font-weight'))).toBeLessThan(600);
  });
});
