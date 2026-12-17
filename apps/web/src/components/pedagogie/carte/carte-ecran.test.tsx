import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { lireCarte } from '@/lib/pedagogie/lecon/schema';
import type { ModuleId } from '@/lib/pedagogie/parcours';
import {
  CLE_TEST_DISPARITION,
  cleQuestionLibre,
  lienDemande,
  MOMENT_LIEN,
  productionDeLaCarte,
} from '@/lib/pedagogie/question-libre';
import { CRISIS_RESOURCES_FR } from '@/lib/safety/crisis-detection';

import { BlocQuestionLibre } from './bloc-question-libre';
import { issueDeLEnvoi, ReponseNonEnregistree } from './envoi';

// The screen of a card. Fictitious statements only, no word of a real card.

const refus = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e;
  }
  return null;
};

describe("question libre : l'aide de crise", () => {
  it('une reponse enregistree rend son niveau de crise, none sans niveau', () => {
    expect(issueDeLEnvoi({ ok: true })).toEqual({ niveau: 'none' });
    expect(issueDeLEnvoi({ ok: true, crisisLevel: 'high' })).toEqual({ niveau: 'high' });
    expect(issueDeLEnvoi({ ok: false, error: 'already_answered', crisisLevel: 'medium' })).toEqual({
      niveau: 'medium',
      deja: true,
    });
  });

  it("une ecriture refusee porte quand meme le niveau de crise (C3), l'aide ne depend pas de l'ecriture", () => {
    const e = refus(() => issueDeLEnvoi({ ok: false, error: 'unknown', crisisLevel: 'high' }));
    expect(e).toBeInstanceOf(ReponseNonEnregistree);
    expect((e as ReponseNonEnregistree).niveau).toBe('high');
    const f = refus(() => issueDeLEnvoi({ ok: false, error: 'step_closed' }));
    expect(f).toBeInstanceOf(ReponseNonEnregistree);
    expect((f as ReponseNonEnregistree).niveau).toBe('none');
  });

  it("l'etat aide montre les lignes d'ecoute et franchit la carte", () => {
    expect(CRISIS_RESOURCES_FR.length).toBeGreaterThan(0);
    const html = renderToStaticMarkup(
      <BlocQuestionLibre
        id="question-fictive"
        consigne="Une consigne fictive."
        videoId={null}
        envoyer={async () => ({ niveau: 'none' })}
        etatInitial="aide"
      />,
    );
    expect(html).toContain('data-etat="aide"');
    expect(html).toContain(COPY['carte.aide.titre']);
    expect(html).toContain(COPY['carte.question.franchie']);
    const vide = renderToStaticMarkup(
      <BlocQuestionLibre
        id="question-fictive"
        consigne="Une consigne fictive."
        videoId={null}
        envoyer={async () => ({ niveau: 'none' })}
      />,
    );
    expect(vide).not.toContain(COPY['carte.aide.titre']);
  });
});

/**
 * The crisis help, tested by its name. Its text said « gratuites, confidentielles »
 * for three lines of which one is free and one says « confidentiel » (official pages: 3114.fr,
 * sosamitie.org, suicide-ecoute.fr, sante.fr), and it gave no number for an immediate danger.
 */
describe("l'aide de crise", () => {
  const aide = () =>
    renderToStaticMarkup(
      <BlocQuestionLibre
        id="question-fictive"
        consigne="Une consigne fictive."
        videoId={null}
        envoyer={async () => ({ niveau: 'none' })}
        etatInitial="aide"
      />,
    );

  /** The text of a piece of markup as it is read: tags and drawings removed, the escaped apostrophe back. */
  const lu = (html: string) =>
    html
      .replace(/<svg.*?<\/svg>/gsu, '')
      .replace(/<[^>]+>/gu, ' ')
      .replace(/&#x27;/gu, "'")
      .replace(/\s+/gu, ' ')
      .trim();
  /** Each row of the panel: where its press goes, the number it shows, what a screen reader says of it. */
  const rangees = (html: string) =>
    [...html.matchAll(/<a class="fx-aide-appel" href="([^"]+)">(.*?)<\/a>/gsu)].map((m) => ({
      lien: m[1]!,
      numero: lu(
        /<span class="fx-aide-numero">(.*?)<\/span>(?=<span class="fx-aide-detail">)/su
          .exec(m[2]!)?.[1]
          ?.replace(/<span class="sr-only">.*?<\/span>/su, '') ?? '',
      ),
      dit: lu(m[2]!),
    }));

  it("six rangees : les trois lignes d'ecoute puis le danger immediat, chacune affiche le numero que son geste compose", () => {
    const html = aide();
    const r = rangees(html);
    expect(r.map((x) => x.lien)).toEqual([
      ...CRISIS_RESOURCES_FR.map((x) => `tel:${x.phone}`),
      'tel:15',
      'tel:112',
      'sms:114',
    ]);
    // A wrong number shown in a row (the 15 written where the press calls the 112) is a refusal.
    for (const x of r)
      expect(x.numero.replace(/\s/gu, '')).toBe(x.lien.replace(/^(tel|sms):/u, ''));
    // The title of the immediate danger sits between the two groups.
    const titre = html.indexOf(COPY['carte.aide.urgence']);
    expect(titre).toBeGreaterThan(html.indexOf('href="tel:0145394000"'));
    expect(titre).toBeLessThan(html.indexOf('href="tel:15"'));
  });

  it("un lecteur d'ecran entend le geste, le numero et les mots de chaque rangee (aucune etiquette ne les remplace)", () => {
    const html = aide();
    expect(html).not.toMatch(/<a class="fx-aide-appel"[^>]*aria-label/u);
    const r = rangees(html);
    for (const x of r.filter((y) => y.lien.startsWith('tel:')))
      expect(x.dit.startsWith(`${COPY['carte.aide.appeler']} ${x.numero}`)).toBe(true);
    const sms = r.find((y) => y.lien === 'sms:114')!;
    expect(sms.dit).toBe(`${COPY['carte.aide.ecrire']} 114 ${COPY['carte.aide.urgence.114']}`);
    expect(r.find((y) => y.lien === 'tel:15')!.dit).toContain(COPY['carte.aide.urgence.15']);
    expect(r.find((y) => y.lien === 'tel:112')!.dit).toContain(COPY['carte.aide.urgence.112']);
    for (const x of CRISIS_RESOURCES_FR) {
      const dit = r.find((y) => y.lien === `tel:${x.phone}`)!.dit;
      expect(dit).toContain(x.hours);
      // The line keeps its name, unless its name is its number (the 3114).
      if (x.name !== x.phone) expect(dit).toContain(x.name);
    }
  });

  it("dit que ces numeros sont ceux de la France et que le 112 repond dans toute l'Union europeenne", () => {
    expect(COPY['carte.aide.pays']).toMatch(/France/u);
    expect(COPY['carte.aide.pays']).toMatch(/112.*Union européenne/u);
    expect(lu(aide())).toContain(COPY['carte.aide.pays']);
  });

  it('ne promet rien de faux : « gratuit » une seule fois, sur la rangee du 3114 ; ni « confidentielles » ni « anonymes » pour les trois', () => {
    expect(COPY['carte.aide.texte']).not.toMatch(/gratuit|confidenti|anonym/iu);
    // What stays true for the three, on their own pages: they answer day and night.
    expect(COPY['carte.aide.texte']).toMatch(/jour et nuit/u);
    const html = aide();
    const panneau = lu(/<div class="fx-aide"[^>]*>(.*)$/su.exec(html)?.[1] ?? '');
    expect(panneau.match(/gratuit/giu) ?? []).toHaveLength(1);
    expect(
      rangees(html)
        .filter((x) => /gratuit/iu.test(x.dit))
        .map((x) => x.lien),
    ).toEqual(['tel:3114']);
  });

  it("sans detresse detectee, rien de l'aide n'est rendu", () => {
    const vide = renderToStaticMarkup(
      <BlocQuestionLibre
        id="question-fictive"
        consigne="Une consigne fictive."
        videoId={null}
        envoyer={async () => ({ niveau: 'none' })}
      />,
    );
    expect(vide).not.toContain('tel:15');
    expect(vide).not.toContain(COPY['carte.aide.urgence']);
  });
});

describe('le test de la disparition', () => {
  it('la cle de la carte 8 se derive par la fonction de production, depuis le module et l id de sa question', () => {
    // Derived, never compared to itself. The module (typed: a renamed module fails the types) and the id of
    // the question of card 8 ; the link to the card's own file comes with the loader of the cards.
    const idModule: ModuleId = 'independance-education';
    const noeuds = lireCarte(
      '::: question-libre id=le-test-de-la-disparition\nUne consigne fictive.\n:::\n',
    );
    const production = productionDeLaCarte(idModule, noeuds);
    expect(production?.questionKey).toBe(CLE_TEST_DISPARITION);
    // Witness: another id derives another key, so the comparison can fail.
    const autre = lireCarte(
      '::: question-libre id=une-autre-question\nUne consigne fictive.\n:::\n',
    );
    expect(productionDeLaCarte(idModule, autre)?.questionKey).not.toBe(CLE_TEST_DISPARITION);
  });

  it('seule la question de la carte 8 demande le lien de son graphique, rangé au moment lien (fige)', () => {
    expect(lienDemande(CLE_TEST_DISPARITION)).toBe(true);
    expect(lienDemande('independance-education.une-autre-question')).toBe(false);
    expect(lienDemande('parametres-tradingview.le-test-de-la-disparition')).toBe(false);
    // Frozen: a moved moment would orphan every link already kept.
    expect(MOMENT_LIEN).toBe('lien');
  });
});

describe('la production de la carte, servie par la page', () => {
  const idModule: ModuleId = 'independance-education';
  const bloc = (attributs: string, texte: string) =>
    `::: question-libre ${attributs}\n${texte}\n:::\n`;

  it('pre, carte et apres : seule la production, avec sa cle, son enonce et son rang', () => {
    const noeuds = lireCarte(
      bloc('id=prediction-fictive moment=pre', 'Une prediction fictive ?\nOui\nNon') +
        bloc('id=production-fictive', 'Une consigne fictive de production.') +
        bloc('id=miroir-fictif moment=apres', 'Un miroir fictif.'),
    );
    const p = productionDeLaCarte(idModule, noeuds);
    expect(p).toMatchObject({
      questionKey: `${idModule}.production-fictive`,
      enonce: 'Une consigne fictive de production.',
    });
    const n = noeuds[p!.indice];
    expect(n?.nature === 'bloc' ? n.bloc.attributs['id'] : null).toBe('production-fictive');
    expect(cleQuestionLibre(idModule, { id: 'x', moment: 'pre' })?.moment).toBe('pre');
  });

  it('aucune, deux, sans id : aucune production, la page refuse la carte', () => {
    expect(
      productionDeLaCarte(idModule, lireCarte(bloc('id=miroir-fictif moment=apres', 'Un miroir.'))),
    ).toBeNull();
    expect(
      productionDeLaCarte(idModule, lireCarte(bloc('id=une', 'Une.') + bloc('id=deux', 'Deux.'))),
    ).toBeNull();
    expect(productionDeLaCarte(idModule, lireCarte(bloc('etayage=aucun', 'Sans id.')))).toBeNull();
  });
});

describe('les textes du simulateur', () => {
  it("aucun signe euro ni « d'affilee », dans aucune phrase du simulateur", () => {
    const textes = Object.entries(COPY).filter(([k]) => k.startsWith('simulateur.'));
    expect(textes.length).toBeGreaterThan(50);
    for (const [k, v] of textes) {
      expect(v, k).not.toContain('€');
      expect(v, k).not.toMatch(/d['’]\s*affil[eé]e/iu);
    }
  });
});
