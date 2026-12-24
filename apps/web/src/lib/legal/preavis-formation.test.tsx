import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import AIDisclosurePage from '@/app/legal/ai-disclosure/page';
import PrivacyPolicyPage from '@/app/legal/privacy/page';
import TermsPage from '@/app/legal/terms/page';
import { LegalLayout } from '@/components/legal/legal-layout';
import { PUBLIES } from '@/lib/pedagogie/parcours';
import { revisionsDues } from '@/lib/pedagogie/revisions';

import {
  AI_DISCLOSURE,
  aroundWord,
  DETAIL_DES_TEXTES,
  DETAIL_DES_TEXTES_FIN,
  DETAIL_DES_TEXTES_TITRE,
  PAUSE_BLOCK,
  PRIVACY,
  PRIVACY_BACKUPS,
  PRIVACY_DELETED_ACCOUNT,
  PRIVACY_ERASURE,
  PRIVACY_SECTION_9,
  PRIVACY_SECTION_9_DEROULE,
  PRIVACY_SECTION_9_REPLAY,
  relectureAnnoncee,
  TERMS,
  TESTER_CONSENT,
} from './preavis-formation';

/**
 * The legal texts of the formation: one source for every new text of the three legal pages and of the detail under
 * the consent screen. Closed, each page renders EXACTLY the live page (github/main, frozen in
 * `legal-pages-live.json`), its 14-day promise included; everything else that differs from it
 * shows only once `ouverte_le` has passed, read by `lireTextesLegaux()` (faked here: closed, open, unreadable).
 */
type TextesLegaux = { ouvert: boolean; ouverteLe: Date | null };
const CLOSED = (): Promise<TextesLegaux> => Promise.resolve({ ouvert: false, ouverteLe: null });
const legal = vi.hoisted(() => ({
  calls: [] as string[],
  connectionFails: false,
  read: null as null | (() => Promise<{ ouvert: boolean; ouverteLe: Date | null }>),
}));
vi.mock('next/server', () => ({
  connection: async () => {
    await Promise.resolve();
    legal.calls.push('connection');
    if (legal.connectionFails) throw new Error('connection outside a request');
  },
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  lireTextesLegaux: () => {
    legal.calls.push('lireTextesLegaux');
    return (legal.read ?? CLOSED)();
  },
}));

afterEach(() => {
  legal.calls = [];
  legal.connectionFails = false;
  legal.read = null;
});

/** The formation opened at this instant: 23:30 UTC on the 25th is already the 26th in Paris. */
// allow-absolute-date display-only
function open(iso = '2026-11-25T23:30:00.000Z'): void {
  legal.read = () => Promise.resolve({ ouvert: true, ouverteLe: new Date(iso) });
}

/** Removes every match, again until none is left: two halves left around a removal never form a new one. */
function removeAll(s: string, pattern: RegExp): string {
  for (let before = ''; before !== s; ) {
    before = s;
    s = s.replace(pattern, '');
  }
  return s;
}

/** Visible text of a static render: tags dropped, HTML entities decoded. */
function textOf(html: string): string {
  return removeAll(html, /<[^>]+>/g)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}
const words = (html: string) => textOf(html).replace(/\s+/g, ' ').trim();
const markup = (html: string) => removeAll(html, /<!--[\s\S]*?-->/g);

const PAGES = {
  privacy: async () => renderToStaticMarkup(await PrivacyPolicyPage()),
  terms: async () => renderToStaticMarkup(await TermsPage()),
  ai: async () => renderToStaticMarkup(await AIDisclosurePage()),
} as const;
type Page = keyof typeof PAGES;
const PAGE_NAMES = Object.keys(PAGES) as Page[];

/** The three pages of github/main, rendered once from `git show github/main:<page>`. */
const LIVE = JSON.parse(
  readFileSync(new URL('./legal-pages-live.json', import.meta.url), 'utf8'),
) as Record<Page, string>;

const NEW_TEXTS: Record<Page, string[]> = {
  privacy: [
    ...Object.values(PRIVACY),
    `${PRIVACY.dataItemLabel} : ${PRIVACY.dataItemText}`,
    ...PRIVACY_SECTION_9.flatMap((b) => [
      `${b.lead} ${b.text}`,
      ...(b.items ?? []),
      ...(b.after ? [b.after] : []),
    ]),
  ],
  terms: Object.values(TERMS),
  ai: Object.values(AI_DISCLOSURE),
};
const CORRECTED = [PRIVACY_DELETED_ACCOUNT, PRIVACY_BACKUPS, PRIVACY_ERASURE];

const NO_UNDEFINED = /\bundefined\b|\bnull\b/;

/**
 * The 14-day promise of privacy section 8 and of terms section 10, word for word while the formation is closed: the
 * second notice announces its removal, which takes effect at the opening only, at least 15 days after that notice.
 * Written out here, never read from the pages, so a failure says which one moved.
 */
const LIVE_PROMISE = {
  privacy:
    'Toute évolution matérielle de cette politique est annoncée par email aux membres actifs avec un préavis de 14 jours minimum.',
  terms:
    'Toute modification matérielle des présentes CGU est annoncée par email aux membres actifs avec un préavis de 14 jours minimum.',
} as const;
/** The two approved sentences that replace it once open, written out for the same reason. */
const NEW_NOTICE = {
  privacy:
    'Toute évolution importante de cette politique t’est annoncée par e-mail, raisonnablement à l’avance, avant de s’appliquer.',
  terms:
    'Toute modification importante de ces conditions t’est annoncée par e-mail, raisonnablement à l’avance, avant de s’appliquer.',
} as const;
/** The fragile wording of an earlier draft (no e-mail, no notice time), never shown. */
const FRAGILE_NOTICE = 't’est annoncée avant de s’appliquer';

describe('formation closed: each page is the live page', () => {
  it('renders the text of github/main word for word, and its markup, bold included', async () => {
    for (const page of PAGE_NAMES) {
      const html = await PAGES[page]();
      expect(words(html), page).toBe(words(LIVE[page]));
      expect(markup(html), page).toBe(markup(LIVE[page]));
    }
  });

  it('keeps the live 14-day promise of privacy 8 and terms 10 while closed, the approved notice sentence once open', async () => {
    expect(PRIVACY.s8Notice).toBe(NEW_NOTICE.privacy);
    expect(TERMS.s10Notice).toBe(NEW_NOTICE.terms);
    for (const page of ['privacy', 'terms'] as const) {
      expect(LIVE[page].split(LIVE_PROMISE[page]), page).toHaveLength(2);
    }
    for (const state of ['closed', 'open'] as const) {
      if (state === 'open') open();
      for (const page of ['privacy', 'terms'] as const) {
        const text = words(await PAGES[page]());
        const shown = state === 'closed' ? LIVE_PROMISE[page] : NEW_NOTICE[page];
        const hidden = state === 'closed' ? NEW_NOTICE[page] : LIVE_PROMISE[page];
        expect(text, `${state} ${page}`).toContain(
          `${shown} La date de dernière mise à jour figure en haut`,
        );
        expect(text, `${state} ${page}`).not.toContain(hidden);
        expect(text, `${state} ${page}`).not.toContain(FRAGILE_NOTICE);
      }
    }
  });

  it('privacy: none of the texts of the opening, section 2 opens on the live sentence', async () => {
    const html = await PAGES.privacy();
    expect(html).toContain(
      '<p>Fxmily ne collecte <strong>que</strong> ce qui sert à fonctionner :</p>',
    );
    for (const t of [
      PRIVACY.collects,
      PRIVACY.vimeoNotice,
      PRIVACY.dataItemText,
      PRIVACY.purpose4,
      PRIVACY.vimeo,
    ]) {
      expect(textOf(html), t).not.toContain(t);
    }
    expect(html).not.toContain('Vimeo');
    expect(html).not.toContain('Tes choix');
  });

  it('shows none of the new texts, nor the corrected ones', async () => {
    for (const page of PAGE_NAMES) {
      const text = textOf(await PAGES[page]());
      for (const t of NEW_TEXTS[page]) expect(text, `${page}: ${t}`).not.toContain(t);
      for (const t of CORRECTED) expect(text, `${page}: ${t}`).not.toContain(t);
      expect(text).not.toMatch(NO_UNDEFINED);
    }
  });
});

describe('formation open (E3)', () => {
  it('privacy: sections 2, 3, 4, 6, 7 changed, the new section 9 in full, the old one gone', async () => {
    open();
    const html = await PAGES.privacy();
    const text = textOf(html);
    for (const t of NEW_TEXTS.privacy) expect(text, t).toContain(t);
    expect(text).toContain(`abonnements push, logs ${PRIVACY.exportItem}.`);
    expect(text.indexOf('8. Modifications')).toBeLessThan(
      text.indexOf(`9. ${PRIVACY.section9Title}`),
    );
    for (const gone of [
      'Trois finalités',
      'tant que tu es membre',
      'formation hors-app',
      'Rectification & opposition',
      'Tu peux refuser à tout moment',
      'signale à Eliott',
      'sept familles',
      "paquets d'accompagnement",
    ]) {
      expect(text, gone).not.toContain(gone);
    }
    expect(text).not.toMatch(NO_UNDEFINED);
  });

  it('privacy: E2, E3, E4 corrected, E5 and E1 as live, « 30 jours » still bold', async () => {
    open();
    const html = await PAGES.privacy();
    const text = words(html);
    expect(text).toContain(`Compte supprimé : ${PRIVACY_DELETED_ACCOUNT}`);
    expect(text).toContain(`Sauvegardes Postgres chiffrées : ${PRIVACY_BACKUPS}`);
    expect(text).toContain(`/account/delete. ${PRIVACY_ERASURE}`);
    expect(html).toContain('quotidien au moins <strong>30 jours</strong> plus tard');
    expect(text).toContain('fxeliott@fxmily.fr, réponse sous 30 jours (article 12 RGPD).');
    for (const curly of [
      'et c’est tout',
      't’accompagner',
      'n’est utilisée',
      'l’entraînement',
      'd’IA tiers',
    ]) {
      expect(text, curly).toContain(curly);
    }
    for (const gone of [
      'oft-delete',
      'via un lien email',
      'cross-région',
      'par email.',
      'prolongeable',
      'ton nom, ta photo et ton mot de passe',
    ]) {
      expect(text, gone).not.toContain(gone);
    }
  });

  it('terms: §1, §2 (« uniquement » still bold), §3, §4 (a line of its own), §5, §7, §10 changed', async () => {
    open();
    const html = await PAGES.terms();
    const text = textOf(html);
    for (const t of NEW_TEXTS.terms) expect(text, t).toContain(t);
    expect(text).toContain(`Mark Douglas. ${TERMS.s1}`);
    expect(html).toContain('Les fiches et le suivi portent <strong>uniquement</strong> sur');
    expect(html).toContain(`</ul><p>${TERMS.s2Paragraph}</p>`);
    expect(html).toContain(`<li>${TERMS.s4Line}</li>`);
    expect(words(html)).toContain(
      `${TERMS.s10Head} ${TERMS.s10Notice} La date de dernière mise à jour figure en haut du document.`,
    );
    for (const gone of [
      'Aucun setup',
      'Les contenus diffusés portent',
      'Soft-delete',
      'Mark Douglas et les marques',
    ]) {
      expect(text, gone).not.toContain(gone);
    }
    expect(text).not.toMatch(NO_UNDEFINED);
  });

  it('AI disclosure: the sentence added to « Filtre de routage de crise »', async () => {
    open();
    const text = textOf(await PAGES.ai());
    expect(text).toContain(`L’IA n’est pas appelée sur ce contenu. ${AI_DISCLOSURE.crisisFilter}`);
    expect(text).not.toMatch(NO_UNDEFINED);
  });
});

describe('formation open: the new texts of the policy, each in its place', () => {
  it('section 2 opens on the new sentence, « que » still bold', async () => {
    open();
    const html = await PAGES.privacy();
    const [before, after] = aroundWord(PRIVACY.collects, 'que');
    expect(html).toContain(`<p>${before}<strong>que</strong>${after}</p>`);
    expect(html).not.toContain('ce qui sert à fonctionner :</p>');
  });

  it('section 2: « À savoir » right after the paragraph on trackers, before section 3', async () => {
    open();
    const html = await PAGES.privacy();
    expect(html).toContain(
      `pied de page de chaque écran.</p><p>${PRIVACY.vimeoNotice}</p><h2>3. Pourquoi ces données</h2>`,
    );
  });

  it('section 5: the Vimeo line ends the list, « Vimeo » in bold like its neighbours', async () => {
    open();
    const html = await PAGES.privacy();
    const rest = PRIVACY.vimeo.slice('Vimeo'.length);
    expect(html).toContain(
      `<li><strong>Vimeo</strong>${rest}</li></ul><h2>6. Tes droits RGPD</h2>`,
    );
    expect(textOf(html)).toContain(PRIVACY.vimeo);
  });

  it('section 9: the line of reading, between the déroulé and the date of each gesture', async () => {
    open();
    const html = await PAGES.privacy();
    const items = PRIVACY_SECTION_9[0]?.items ?? [];
    const reading =
      items[
        items.indexOf(
          'la date et l’heure de chacun de ces gestes, et, si tu as accepté le suivi, si tu étais sur un téléphone ou un ordinateur.',
        ) - 1
      ];
    expect(reading).toMatch(/^la façon dont tu lis et regardes, /);
    expect(html).toContain(
      `<li>${PRIVACY_SECTION_9_DEROULE}</li><li>${reading}</li><li>la date et l’heure de chacun de ces gestes, et, si tu as accepté le suivi, si tu étais sur un téléphone ou un ordinateur.</li>`,
    );
  });

  it('section 9: « Tes choix. » is the last block, after « Combien de temps. »', async () => {
    open();
    const html = await PAGES.privacy();
    const at = (lead: string) => html.indexOf(`<strong>${lead}</strong>`);
    expect(at('Combien de temps.')).toBeGreaterThan(0);
    expect(at('Combien de temps.')).toBeLessThan(at('Tes choix.'));
    for (const b of PRIVACY_SECTION_9) {
      if (b.lead !== 'Tes choix.') expect(at(b.lead), b.lead).toBeLessThan(at('Tes choix.'));
    }
  });
});

/**
 * The approved words, each written out to the byte, never read from a constant: one test per
 * text, so a failure names the text that moved.
 */
describe('the approved words of the policy and the terms', () => {
  const block = (lead: string) => PRIVACY_SECTION_9.find((b) => b.lead === lead)?.text;
  const items = PRIVACY_SECTION_9[0]?.items ?? [];

  it.each([
    [
      'privacy 2, the first sentence',
      PRIVACY.collects,
      'Fxmily ne collecte que ce qui sert à fonctionner, à t’accompagner et à améliorer la formation :',
    ],
    [
      'privacy 2, the sentence « À savoir »',
      PRIVACY.vimeoNotice,
      'À savoir : les vidéos de la formation passent par le lecteur de Vimeo, un service extérieur, réglé pour ne pas te suivre (détail en section 5).',
    ],
    // The tracking needs his consent.
    [
      'privacy 2, the line of the formation',
      `${PRIVACY.dataItemLabel} : ${PRIVACY.dataItemText}`,
      'Parcours de formation : ce que tu fais dans la formation, détaillé en section 9. Base légale : exécution du contrat ; ton accord pour le suivi de ta lecture, de tes vidéos et de la façon dont tu réponds, que tu peux retirer à tout moment.',
    ],
    [
      'privacy 3, the fourth reason',
      PRIVACY.purpose4,
      '(4) le parcours de formation et l’amélioration du cours, détaillés en section 9',
    ],
    [
      'privacy 5, the Vimeo line',
      PRIVACY.vimeo,
      'Vimeo (États-Unis ; Vimeo indique participer au cadre de protection des données UE-États-Unis, que la Commission européenne a jugé adéquat le 10 juillet 2023) : héberge et lit les vidéos de la formation, et les replays des réunions. Dans la formation, le lecteur est réglé sur « ne pas suivre » : Vimeo n’y pose pas ses cookies de suivi et, selon sa documentation, n’y collecte pas de statistiques sur ta lecture. Restent des cookies de sécurité contre les robots, posés pour Vimeo par Cloudflare, et Vimeo reçoit ton adresse IP pour t’envoyer la vidéo. Son lecteur peut aussi charger des fichiers de Google (pour envoyer la vidéo vers une télévision) : Google ne pose pas de cookie, mais reçoit ton adresse IP.',
    ],
    // The tracking needs his consent.
    [
      'privacy 9, the line of reading',
      items[
        items.indexOf(
          'la date et l’heure de chacun de ces gestes, et, si tu as accepté le suivi, si tu étais sur un téléphone ou un ordinateur.',
        ) - 1
      ],
      'la façon dont tu lis et regardes, si tu l’as accepté (« Tes choix », plus bas) : combien de temps chaque carte reste à l’écran (après 5 minutes sans aucun geste de ta part, l’app arrête de compter), jusqu’où tu la fais défiler et si tu remontes, l’heure de ton dernier geste, et si tu as quitté la page, si tu l’as cachée ou si tu n’as plus rien touché ; la même chose quand tu ouvres un test ou une révision, même si tu pars sans envoyer ; pour chaque vidéo, les passages regardés et le temps que ça t’a pris, tes pauses et la durée de la plus longue, tes sauts en avant et en arrière, l’endroit où tu t’arrêtes, si tu vas jusqu’au bout, et si la page était à l’écran ou cachée (derrière un autre onglet, par exemple) ;',
    ],
    [
      'privacy 9, « Ce que l’app ne garde pas. »',
      block('Ce que l’app ne garde pas.'),
      'Un texte que tu tapes sans l’envoyer reste dans l’onglet de ton navigateur : il n’est jamais envoyé à l’app. L’app ne garde ni les mouvements de ta souris, ni l’endroit où tu cliques ou touches l’écran, ni ce que tu fais dans tes autres onglets. De Vimeo, elle ne reçoit que ce que fait la vidéo dans la page (lecture, pause, saut, fin) : rien d’autre de ce que Vimeo sait de toi.',
    ],
    // The tracking needs his consent.
    [
      'privacy 9, « À quoi ça sert, et qui le voit. »',
      block('À quoi ça sert, et qui le voit.'),
      'Tes réponses (avec ta certitude et le temps de chaque réponse) et tes essais servent à te montrer où tu en es, à te remontrer ce que tu as écrit (ton « avant » à côté de ton « après »), à corriger tes réponses au test, à choisir tes révisions, et à garder ton travail pour que rien ne se perde : tu le retrouves dans ton export. Base légale : l’exécution du contrat, parce que ces données font fonctionner ton parcours. La raison que tu donnes à une erreur, si tu en donnes une, ne change ni tes révisions ni où tu en es : elle est gardée avec ta réponse, tu la retrouves dans ton export, et elle servira au bilan détaillé de ta progression que l’app te montrera plus tard. Base légale : l’exécution du contrat, comme ta réponse. La façon dont tu lis, regardes et réponds sert à reprendre ta vidéo où tu l’as laissée, à voir où tu hésites et où tu bloques pour t’aider, à améliorer le cours, et à préparer le bilan détaillé de ta progression que l’app te montrera plus tard. Base légale : ton accord, demandé avant ta première carte ; tu peux le retirer à tout moment, dans « Tes choix », et ton cours reste le même. Tes réponses te servent d’abord à toi. Eliott, qui gère l’app, peut aussi lire tout cela pour t’accompagner ; aucun autre membre ne le voit. Rien de tout cela ne fait bouger ton score comportemental.',
    ],
    [
      'privacy 9, « Ce que l’app calcule. »',
      block('Ce que l’app calcule.'),
      'Où tu en es sur chaque notion (non travaillée, en cours, acquise, à revoir), la date où elle est devenue acquise, si une révision t’attend, pour chaque vidéo, le total de ce que tu as regardé, et, dans « Tes maîtrises », les paliers, les badges et le niveau que tu as gagnés, avec leur date. C’est une donnée personnelle : tu la retrouves dans ton export, dans une partie à part. Quand tu te trompes à certaines questions de révision, l’app garde aussi l’idée que vise la réponse choisie, pour t’en reposer une proche et repérer si tu la choisis une deuxième fois. L’app calcule aussi les points du cours à reprendre avec Eliott avant un appel : là où tu t’es trompé en étant certain, où tu as choisi deux fois la même idée fausse, où tu as dit ne pas comprendre, ne pas être d’accord, avoir oublié ou être allé trop vite, où tu as vu juste en devinant, où un point ne tient pas encore, et, si tu n’as rien fait dans la formation depuis une semaine, le module, l’étape et la carte où tu t’es arrêté ; et, seulement si tu as accepté le suivi, ce que tu as vu sans le comprendre, ce que tu as passé vite avant de te tromper (le temps passé sur une carte et jusqu’où tu l’as fait défiler, la part vue et les sauts en avant dans une vidéo), le passage d’une vidéo où tu reviens quand tu bloques, et les cartes où tu remontes plusieurs fois. Ils ne sont pas gardés à part : l’app les recalcule quand Eliott ouvre ta page, ce que note une ligne de journal, et quand tu demandes ton export, où tu les retrouves. Ce n’est ni une note ni un classement, et aucun autre membre ne les voit.',
    ],
    [
      'privacy 9, « Combien de temps. »',
      block('Combien de temps.'),
      'Tant que ton compte existe. Quand il est effacé (section 4), ces données le sont avec lui. Pour faire corriger ou effacer une réponse précise, écris à fxeliott@fxmily.fr : tu reçois une réponse au plus tard un mois après (section 6). La façon dont tu lis, regardes et réponds est effacée plus tôt si tu retires ton accord (« Tes choix », plus bas).',
    ],
    [
      'privacy 9, « Le même cours, tes propres révisions. »',
      block('Le même cours, tes propres révisions.'),
      'Le cours est le même pour chaque membre. Ce qui t’est propre, ce sont tes révisions : quand tu t’es trompé sur un point, ou que tu as vu juste en devinant, une question sur ce point revient plus tard, jusqu’à ce que tes dernières réponses y soient justes, sans « Je devine ». Si tu t’es trompé en étant certain, elle revient encore une fois, même après une réponse juste, pour vérifier que c’est bien corrigé. Un point que tu sais revient aussi, de temps en temps, pour vérifier qu’il tient. Un point dont tu as lu la carte, et qu’aucune question à plus de deux choix ne t’a encore demandé, peut aussi revenir, au plus tôt sept jours après. Deux questions au plus par 24 heures, et aucun rappel envoyé : elles t’attendent dans la formation. L’app les choisit avec une règle fixe, la même pour tous, sans IA, et te dit pourquoi chacune revient.',
    ],
    // The tracking needs his consent.
    [
      'privacy 9, « Tes choix. »',
      block('Tes choix.'),
      'Tu peux arrêter tes révisions. Et l’app ne note la façon dont tu lis, regardes et réponds que si tu l’acceptes. Les deux se règlent dans la formation : tu les vois avant de commencer, puis en bas de la page Formation, sous « Tes choix », et tu peux changer d’avis quand tu veux. Si tu retires ton accord, l’app arrête de noter, et efface ce qu’elle avait noté. Dans tous les cas, le cours reste le même. Tes réponses, ta certitude et le temps de chaque réponse restent gardés.',
    ],
  ])('%s, to the byte', (_name, actual, expected) => {
    expect(actual).toBe(expected);
  });

  it('privacy 9: the blocks in their order, the block on distress unchanged in its place, « Tes choix. » last', () => {
    expect(PRIVACY_SECTION_9.map((b) => b.lead)).toEqual([
      'Ce que l’app garde.',
      'Ce que l’app ne garde pas.',
      'À quoi ça sert, et qui le voit.',
      'Si un texte que tu envoies contient des mots de détresse.',
      'Ce que l’app calcule.',
      'Combien de temps.',
      'Le même cours, tes propres révisions.',
      'Tes choix.',
    ]);
  });

  it('the texts this lot leaves as they are stay frozen to the byte: the terms, the AI page, the rest of the policy', () => {
    // Why: the hash of the texts the 14-day notice sent pinned them; it left with that notice, and without these
    // written strings a word changed in a legal text the members already read would fail no test.
    expect(TERMS).toEqual({
      s1: 'Elle contient aussi un parcours de formation, prévu en 7 modules, qui s’ouvrent un par un.',
      s2NoSignal: 'Aucun signal',
      s2Scope: 'Les fiches et le suivi portent uniquement sur',
      s2Paragraph:
        'La formation enseigne une méthode pour analyser le marché et décider seul. Ce sont des connaissances générales, les mêmes pour tous : jamais un signal, ni un conseil adapté à ta situation sur ce que tu dois acheter ou vendre.',
      s3Adults: 'Fxmily est réservé aux personnes majeures (18 ans ou plus).',
      s4Line:
        'ne pas redistribuer publiquement les contenus de la formation (vidéos, cartes, exercices) ;',
      s5Owner: 'les paraphrases Mark Douglas, les contenus de la formation et les marques Fxmily',
      s7Deletion:
        'Tu peux annuler ta suppression pendant au moins 24 h ; ensuite ton compte et ses données sont effacés 30 jours plus tard au moins (politique de confidentialité, section 4).',
      s10Head:
        'Fxmily évolue : des outils et des contenus peuvent s’y ajouter pour mieux t’accompagner.',
      s10Notice:
        'Toute modification importante de ces conditions t’est annoncée par e-mail, raisonnablement à l’avance, avant de s’appliquer.',
    });
    expect(AI_DISCLOSURE).toEqual({
      crisisFilter:
        'Dans la formation, l’app ne marque ni ne signale rien : voir la politique de confidentialité, section 9.',
    });
    expect({
      dataItemLabel: PRIVACY.dataItemLabel,
      purposesCount: PRIVACY.purposesCount,
      retention: PRIVACY.retention,
      exportItem: PRIVACY.exportItem,
      rightsTitle: PRIVACY.rightsTitle,
      noCard: PRIVACY.noCard,
      section9Title: PRIVACY.section9Title,
    }).toEqual({
      dataItemLabel: 'Parcours de formation',
      purposesCount: 'Quatre finalités',
      retention: 'tant que ton compte existe',
      exportItem: 'et ton parcours de formation (section 9)',
      rightsTitle: 'Rectification, effacement d’une réponse précise & opposition',
      noCard: 'Aucune carte bancaire n’est stockée par Fxmily : l’app ne prend aucun paiement.',
      section9Title: 'Le parcours de formation',
    });
    expect(PRIVACY_SECTION_9[0]).toEqual({
      lead: 'Ce que l’app garde.',
      text: 'Quand tu suis la formation, l’app garde ce que tu y fais :',
      items: [
        'où tu en es : les étapes que tu as franchies, et la vidéo que tu déclares avoir déjà vue ;',
        'ce que tu écris : tes réponses aux cartes et aux questions ouvertes (par exemple ton « avant » et ton « après », ta phrase « si... alors », ta lettre, ton retour de séance), et le lien de ton graphique si tu en donnes un ;',
        'tes réponses aux questions : ton choix aux questions posées à l’ouverture du module, avant la vidéo, et, pour chaque question du test, de la vidéo et de tes révisions, la réponse que tu as choisie, si elle était juste, et le temps que tu as mis à répondre ;',
        'à chaque question du test, de la vidéo et de tes révisions, à quel point tu étais sûr de ta réponse (« Je devine », « Plutôt sûr » ou « Certain ») ; et, après une erreur, la raison que tu en donnes, si tu en donnes une ;',
        'tes auto-évaluations ;',
        'tes essais dans les exercices : par exemple ce que tu règles, ce que tu prédis avant de voir le résultat, et où tu ranges les exemples ;',
        'la façon dont tu réponds, si tu l’as accepté (« Tes choix », plus bas), à chaque réponse écrite et à chaque question : par exemple le temps que tu prends, tes pauses, combien de fois tu effaces, colles ou changes de choix, et si tu quittes la page avant d’envoyer ; jamais les mots que tu effaces, ni le choix que tu abandonnes ;',
        // The tracking needs his consent.
        'la façon dont tu lis et regardes, si tu l’as accepté (« Tes choix », plus bas) : combien de temps chaque carte reste à l’écran (après 5 minutes sans aucun geste de ta part, l’app arrête de compter), jusqu’où tu la fais défiler et si tu remontes, l’heure de ton dernier geste, et si tu as quitté la page, si tu l’as cachée ou si tu n’as plus rien touché ; la même chose quand tu ouvres un test ou une révision, même si tu pars sans envoyer ; pour chaque vidéo, les passages regardés et le temps que ça t’a pris, tes pauses et la durée de la plus longue, tes sauts en avant et en arrière, l’endroit où tu t’arrêtes, si tu vas jusqu’au bout, et si la page était à l’écran ou cachée (derrière un autre onglet, par exemple) ;',
        'la date et l’heure de chacun de ces gestes, et, si tu as accepté le suivi, si tu étais sur un téléphone ou un ordinateur.',
      ],
      after:
        'Pour franchir certaines étapes, il faut écrire une réponse ; ce que tu y écris, c’est toi qui le choisis.',
    });
    expect(PRIVACY_SECTION_9[3]).toEqual({
      lead: 'Si un texte que tu envoies contient des mots de détresse.',
      text: 'L’app t’affiche aussitôt des numéros d’aide. Pour reconnaître ces mots, un filtre automatique lit le texte au moment où tu l’envoies, et relit tes textes quand tu rouvres la page où tu les as écrits, ou quand l’app te les remontre. Il ne sert qu’à te protéger : t’afficher ces numéros et, à ce moment-là, ne pas t’inviter à trader seul. Il ne garde rien. Base légale : la protection de ton intérêt vital (article 6 du RGPD). L’app ne signale rien à personne et n’alerte personne quand tu écris : si tu ne vas pas bien, appelle un de ces numéros. Ton texte, lui, est gardé comme tes autres réponses, et tu peux demander à Eliott de l’effacer (section 6).',
    });
  });

  it('section 9 says, word for word, the three things the app already does that the approved v4 added', () => {
    // Why: without them the pages at the opening would no longer say what the notice announced (points read coming back,
    // the wrong idea kept with a review answer, the owner's view before a call). Each was checked against the code twice.
    const bloc = (lead: string) => PRIVACY_SECTION_9.find((b) => b.lead === lead)?.text ?? '';
    expect(bloc('Le même cours, tes propres révisions.')).toContain(
      'Un point que tu sais revient aussi, de temps en temps, pour vérifier qu’il tient. Un point dont tu as lu la carte, et qu’aucune question à plus de deux choix ne t’a encore demandé, peut aussi revenir, au plus tôt sept jours après. Deux questions au plus',
    );
    const calcule = bloc('Ce que l’app calcule.');
    expect(calcule).toContain(
      'dans une partie à part. Quand tu te trompes à certaines questions de révision, l’app garde aussi l’idée que vise la réponse choisie, pour t’en reposer une proche et repérer si tu la choisis une deuxième fois. L’app calcule aussi les points du cours à reprendre avec Eliott avant un appel :',
    );
    expect(calcule).toMatch(
      /Ils ne sont pas gardés à part : l’app les recalcule quand Eliott ouvre ta page, ce que note une ligne de journal, et quand tu demandes ton export, où tu les retrouves\. Ce n’est ni une note ni un classement, et aucun autre membre ne les voit\.$/,
    );
    expect(calcule).not.toContain('gardés nulle part');
  });

  it('the detail names each section of the policy by its heading or its bold label on the page, word for word', () => {
    // Why: « Sous-traitants » for the heading « Sous-traitants (article 28 RGPD) » sends the member looking for a
    // title the page does not have; the other titles of the detail quote theirs whole.
    const policy = DETAIL_DES_TEXTES.find((p) => p.title === 'Politique de confidentialité');
    const titled = (policy?.sections ?? []).flatMap((s) => {
      const found = /^Section (\d+), « (.+) »$/.exec(s.title);
      return found ? [{ n: found[1], name: found[2] }] : [];
    });
    // The « Section 8 » line says the removal of the 14-day promise, approved word for word with the second notice.
    expect(titled.map((t) => t.n)).toEqual(['2', '3', '4', '5', '6', '4', '4', '6', '7', '8']);
    for (const { n, name } of titled) {
      const heading = LIVE.privacy.includes(`<h2>${n}. ${name}</h2>`);
      const label = LIVE.privacy.includes(`<strong>${name}</strong>`);
      expect(heading || label, `Section ${n}, « ${name} »`).toBe(true);
    }
  });
});

describe('dates at the top of the pages', () => {
  const pill = (html: string) => /Dernière mise à jour[^<]*/.exec(html)?.[0];
  const expected = (iso: string) =>
    pill(
      renderToStaticMarkup(
        <LegalLayout title="t" eyebrow="e" lastUpdatedIso={iso}>
          x
        </LegalLayout>,
      ),
    );

  it('shows each page its live date while closed, the Paris day of ouverte_le once open', async () => {
    expect(pill(await PAGES.privacy())).toBe(expected('2026-06-11'));
    expect(pill(await PAGES.terms())).toBe(expected('2026-05-08'));
    expect(pill(await PAGES.ai())).toBe(expected('2026-06-11'));
    open('2026-11-25T23:30:00.000Z'); // allow-absolute-date display-only
    for (const render of Object.values(PAGES))
      expect(pill(await render())).toBe(expected('2026-11-26')); // allow-absolute-date display-only
    expect(expected('2026-11-26')).not.toBe(expected('2026-11-25')); // allow-absolute-date display-only
  });
});

describe('the pages read the opening, and never guess it', () => {
  it('await connection() first, then read the opening', async () => {
    for (const page of PAGE_NAMES) {
      legal.calls = [];
      await PAGES[page]();
      expect(legal.calls, page).toEqual(['connection', 'lireTextesLegaux']);
    }
  });

  it('fail when connection() fails, before any read', async () => {
    legal.connectionFails = true;
    for (const page of PAGE_NAMES) {
      legal.calls = [];
      await expect(PAGES[page](), page).rejects.toThrow('connection outside a request');
      expect(legal.calls, page).toEqual(['connection']);
    }
  });

  it('fail when the opening cannot be read: no text is guessed', async () => {
    legal.read = () => Promise.reject(new Error('base unreadable'));
    for (const page of PAGE_NAMES) {
      await expect(PAGES[page](), page).rejects.toThrow('base unreadable');
    }
  });

  it('fail when open without its date: no date is guessed', async () => {
    legal.read = () => Promise.resolve({ ouvert: true, ouverteLe: null });
    for (const page of PAGE_NAMES) {
      await expect(PAGES[page](), page).rejects.toThrow();
    }
  });
});

describe('the words sent and shown (C1)', () => {
  // The pin of the words « sent » by the 14-day notice left when the admin removed the notice, so a word
  // changed no longer calls for a new one. Each approved text is pinned to the byte above, one test per text.

  it('the line of the déroulé stands once, in « Ce que l’app garde », then the line of reading, then the date of each gesture', () => {
    const items = PRIVACY_SECTION_9[0]!.items!;
    expect(items.filter((i) => i === PRIVACY_SECTION_9_DEROULE)).toHaveLength(1);
    // TEST-CORRIGE: the approved line of reading now stands between the déroulé and the date of each gesture.
    const at = items.indexOf(PRIVACY_SECTION_9_DEROULE);
    expect(items[at + 1]).toMatch(/^la façon dont tu lis et regardes, /);
    expect(items[at + 2]).toBe(
      'la date et l’heure de chacun de ces gestes, et, si tu as accepté le suivi, si tu étais sur un téléphone ou un ordinateur.',
    );
    // Its words, pinned: the owner accepted them word for word ; a changed word is a new question to him.
    expect(PRIVACY_SECTION_9_DEROULE).toBe(
      'la façon dont tu réponds, si tu l’as accepté (« Tes choix », plus bas), à chaque réponse écrite et à chaque question : par exemple le temps que tu prends, tes pauses, combien de fois tu effaces, colles ou changes de choix, et si tu quittes la page avant d’envoyer ; jamais les mots que tu effaces, ni le choix que tu abandonnes ;',
    );
  });
});

/**
 * A and B: the two corrected passages approved word for word, pinned here as a script copied them from the approved
 * document (kept outside this repository), never retyped and never imported from the constants; the old texts are
 * the live page (`legal-pages-live.json`).
 * C: the backups sentence, approved word for word too, copied the same way from its own frozen file (one line,
 * its final line feed left out); its label is built on the section 4 one.
 */
const APPROVED = {
  title: 'Sections 4 et 6 : des passages corrigés',
  intro:
    'Ces passages disaient mal ce que l’app fait déjà : ils sont corrigés pour dire exactement ce qu’elle fait, et rien ne change dans la façon dont tes données sont gardées ou effacées.',
  label4: 'Section 4, « Compte supprimé »',
  old4: 'soft-delete immédiat (PII scrubbée, login bloqué), puis purge définitive sous 30 jours. Tu peux annuler ta suppression dans les 24h via un lien email.',
  new4: 'tu peux annuler ta suppression depuis ta page Compte pendant au moins 24 h. Ensuite, au prochain nettoyage quotidien, ton e-mail, ton nom et ton mot de passe sont effacés de ton compte et la connexion est bloquée. Puis ton compte et ses données, ta photo comprise, sont effacés au premier nettoyage quotidien au moins 30 jours plus tard, sauf les logs d’audit, détachés de ton compte, qui suivent leur propre durée (ci-dessous).',
  label6: 'Section 6, « Effacement »',
  old6: 'Soft-delete immédiat, hard-delete sous 30 jours, fenêtre d’annulation 24h par email.',
  new6: 'Tu peux annuler ta suppression pendant au moins 24 h depuis ta page Compte. Ensuite, au prochain nettoyage quotidien, ton e-mail, ton nom et ton mot de passe sont effacés de ton compte. Puis ton compte et ses données, ta photo comprise, sont effacés au premier nettoyage quotidien au moins 30 jours plus tard (les logs d’audit, détachés de ton compte, suivent leur propre durée).',
  labelBackups: 'Section 4, « Sauvegardes Postgres chiffrées »',
  oldBackups:
    '30 jours en R2 cross-région. Une demande d’effacement RGPD purge les sauvegardes au prochain cycle (≤ 30 jours).',
  newBackups:
    'gardées 8 à 9 jours sur le serveur, et seulement pour reprendre après un incident ; une copie chiffrée part chaque jour vers un stockage distant, qui l’efface au bout de 30 jours. Une donnée effacée de la base disparaît donc des sauvegardes quand la dernière copie qui la contient est effacée, 30 jours plus tard.',
} as const;

describe('the approved corrected passages (A, B, C)', () => {
  it('sections 4 and 6 carry the approved words, « 30 jours » once in each for the bold of the page', () => {
    expect(PRIVACY_DELETED_ACCOUNT).toBe(APPROVED.new4);
    expect(PRIVACY_ERASURE).toBe(APPROVED.new6);
    for (const t of [PRIVACY_DELETED_ACCOUNT, PRIVACY_ERASURE]) {
      expect(t.split('30 jours'), t).toHaveLength(2);
      expect(() => aroundWord(t, '30 jours'), t).not.toThrow();
    }
  });

  it('section 4, the approved backups sentence, byte for byte (C)', () => {
    expect(PRIVACY_BACKUPS).toBe(APPROVED.newBackups);
    // The frozen file is this sentence and one line feed: its fingerprint, copied from its `.sha256` neighbour.
    const sha = createHash('sha256').update(`${PRIVACY_BACKUPS}\n`, 'utf8').digest('hex');
    expect(sha).toBe('af21d9c83297c7435206d8ba4543d60ba8c5cabbab6afb5713567fe00198e72f');
  });

  it('the old texts the detail quotes are the live page, word for word, each in its place', () => {
    const live = words(LIVE.privacy);
    expect(live).toContain(`Compte supprimé : ${APPROVED.old4}`);
    expect(live).toContain(`/account/delete. ${APPROVED.old6}`);
    expect(live).toContain(`Sauvegardes Postgres chiffrées : ${APPROVED.oldBackups}`);
  });
});

describe('the line of the replay report', () => {
  it('waits for module 4: the notice sent to the members did not carry it', async () => {
    open();
    const page = words(renderToStaticMarkup(await PrivacyPolicyPage()));
    expect(page.includes(words(PRIVACY_SECTION_9_REPLAY))).toBe(
      PUBLIES.includes('comprehension-de-marche'),
    );
  });
});

describe('the page and the notice of December 7th', () => {
  // The words added to the section after its first version, listed one by one so that none enters unseen.
  const DEPUIS = [
    ', et, si tu as accepté le suivi, si tu étais sur un téléphone ou un ordinateur',
    ', l’heure de ton dernier geste, et si tu as quitté la page, si tu l’as cachée ou si tu n’as plus rien touché ; la même chose quand tu ouvres un test ou une révision, même si tu pars sans envoyer',
    ' et la durée de la plus longue',
  ] as const;
  // The one sentence that changed, and what it said before.
  const RELECTURE = [
    'et relit tes textes quand tu rouvres la page où tu les as écrits, ou quand l’app te les remontre.',
    'et relit ta phrase « si... alors » quand l’app te la remontre.',
  ] as const;

  it('section 9 says what the notice said, and nothing more than the words named here', () => {
    const servie = JSON.stringify(
      PRIVACY_SECTION_9.map((b) =>
        b.items ? { ...b, items: b.items.filter((i) => i !== PRIVACY_SECTION_9_REPLAY) } : b,
      ),
    );
    const envoyee = DEPUIS.reduce(
      (texte, mots) => {
        expect(texte.split(mots), mots).toHaveLength(2);
        return texte.replace(mots, '');
      },
      servie.replace(RELECTURE[0], RELECTURE[1]),
    );
    expect(servie.split(RELECTURE[0])).toHaveLength(2);
    // The section as the commit of that day held it (9f182f27).
    expect(createHash('sha256').update(envoyee, 'utf8').digest('hex')).toBe(
      '961aec9e56a52c15c4d7d434466e4b13b633438099e510075d229aefaa944056',
    );
  });

  it('knows whether it says all the distress filter reads again', () => {
    const avec = (text: string) => [{ lead: 'L', text }];
    expect(
      relectureAnnoncee(avec('et relit ta phrase « si... alors » quand l’app te la remontre.')),
    ).toBe(false);
    // Neither reworded nor taken out: only the wider sentence itself counts.
    expect(relectureAnnoncee(avec('et relit ta phrase quand l’app te la remontre.'))).toBe(false);
    expect(relectureAnnoncee(avec('Un filtre automatique lit le texte.'))).toBe(false);
    expect(relectureAnnoncee(avec('et relit tes textes quand l’app te les remontre.'))).toBe(true);
    // The served section says it: the opening to all is no longer held by it.
    expect(relectureAnnoncee()).toBe(true);
  });
});

describe('the promise on the number of reviews', () => {
  it('never more reviews in 24 hours than the served page says, the number read in its text', async () => {
    open();
    const page = words(renderToStaticMarkup(await PrivacyPolicyPage()));
    const [, said = ''] = /(\S+) questions au plus par 24 heures/u.exec(page) ?? [];
    const promised = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq'].indexOf(said.toLowerCase());
    expect(promised, `« ${said} »`).toBeGreaterThan(0);
    // Twelve missed points wait, on a day without a review yet: what the rule serves, not a constant.
    const now = new Date('2026-01-20T12:00:00Z');
    const questions = Array.from({ length: 12 }, (_, i) => ({
      id: `q-${i}`,
      notionId: `independance-education.point-${i}`,
      enonce: 'Enonce fictif',
      options: ['Option 0', 'Option 1', 'Option 2'],
      reponse: 0,
      explication: null,
      ancre: null,
    }));
    const missed = questions.map((q, ordre) => ({
      itemId: q.id,
      notionId: q.notionId,
      seriesId: 'test',
      reussie: false,
      binaire: false,
      contexteNeuf: true,
      le: new Date(now.getTime() - 100 * 3_600_000),
      ordre,
      choix: null,
    }));
    const due = revisionsDues({ lignes: missed, questions, maintenant: now, refus: false });
    expect(due.length).toBeGreaterThan(0);
    expect(due.length).toBeLessThanOrEqual(promised);
  });
});

describe('the tester consent screen', () => {
  it('holds the approved words in one constant, the title and the two buttons unchanged', () => {
    // TEST-CORRIGE: the owner approved the new text, which no longer sends the tester to the notice e-mail.
    expect(TESTER_CONSENT).toEqual({
      title: 'Tu testes la formation en avant-première',
      body: 'Merci de m’aider à la rendre parfaite. Tu entres avant les autres membres. Dès maintenant, l’app garde ce que tu fais dans la formation ; juste avant ta première carte, elle te demandera si elle peut aussi noter comment tu lis, regardes les vidéos et réponds ; et tu retrouves tout dans ton export. Le détail exact est juste en dessous. Si tu préfères attendre, choisis « Pas maintenant » : tu pourras revenir ici quand tu veux. Si tu ne reviens pas, tu entreras avec tous les membres, à l’ouverture.',
      accept: 'D’accord, j’entre',
      later: 'Pas maintenant',
    });
  });
});

describe('the block of a paused member', () => {
  it('holds its title and its reason in one constant, to the byte', () => {
    // TEST-CORRIGE: the two waiting blocks left with the 14-day notice; the block of a pause stays, its words unchanged.
    expect(PAUSE_BLOCK).toEqual({
      title: 'La formation est en pause.',
      reason:
        'Tout ce que tu as fait est gardé. Tu reprendras exactement où tu t’es arrêté dès qu’elle rouvre.',
    });
  });
});

/**
 * The 14-day notice left, with its two e-mails and its waiting blocks. This module keeps the legal texts and
 * the detail of the consent screen only; what it exports is read here, at run time and in its source (types too).
 */
describe('the module of the legal texts, without the notice', () => {
  const source = readFileSync(new URL('./preavis-formation.ts', import.meta.url), 'utf8');
  const declared = [
    ...source.matchAll(/^export\s+(?:const|function|interface|type)\s+(\w+)/gm),
  ].map((m) => m[1]!);

  it('exports no name of the notice, of its e-mails or of its waiting blocks, at run time nor in its source', async () => {
    const runtime = Object.keys(await import('./preavis-formation'));
    // The two reads see the exports: a name that stays is found in both, a type in the source only.
    expect(runtime).toEqual(
      expect.arrayContaining(['DETAIL_DES_TEXTES', 'PAUSE_BLOCK', 'PRIVACY_SECTION_9_DEROULE']),
    );
    expect(declared).toEqual(
      expect.arrayContaining([
        'DETAIL_DES_TEXTES',
        'PAUSE_BLOCK',
        'BlocDuTexte',
        'PageDuDetail',
        'SectionDuDetail',
      ]),
    );
    expect(source).not.toMatch(/^export\s*(?:\{|\*|default)/m);
    for (const names of [runtime, declared]) {
      expect(names.filter((n) => /notice|waiting/i.test(n))).toEqual([]);
    }
  });

  it('only the approved notice sentences and their two detail lines speak of the 14-day promise or replace it', async () => {
    const texts: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === 'string') texts.push(v);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v !== null && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk(Object.values(await import('./preavis-formation')));
    // The walk reaches the strings of the objects and of the lists.
    expect(texts).toContain(PRIVACY.collects);
    expect(texts).toContain(PRIVACY_SECTION_9_DEROULE);
    expect(texts).toContain(PAUSE_BLOCK.reason);
    // The live promise is quoted, and replaced, in these four texts only: the two sentences shown once open and the
    // two lines of the detail the second notice carries (approved word for word with it).
    const s8Line = DETAIL_DES_TEXTES.flatMap((p) => p.sections).find(
      (s) => s.title === 'Section 8, « Modifications »',
    )?.text;
    const s10Line = DETAIL_DES_TEXTES.flatMap((p) => p.sections).find(
      (s) => s.title === '§10 Modifications',
    )?.text;
    expect(
      texts.filter((x) => x.includes('14 jours') || x.includes('avant de s’appliquer')).sort(),
    ).toEqual([PRIVACY.s8Notice, TERMS.s10Notice, s8Line, s10Line].sort());
  });
});

/**
 * The frame of the detail under the consent screen, frozen: since the fingerprint of the e-mail left, nothing pinned
 * it. Its title and its end to the byte, then each page and section, the constants it quotes written as holes
 * (`{PRIVACY.vimeo}`): each constant is pinned to the byte by its own test above.
 */
const FRAME = [
  {
    title: 'Politique de confidentialité',
    sections: [
      {
        title: 'Section 2, « Quelles données on collecte »',
        text: '« Fxmily ne collecte que ce qui sert à fonctionner : » devient « {PRIVACY.collects} ». La liste gagne : « {PRIVACY.dataItemLabel} : {PRIVACY.dataItemText} » Une phrase ajoutée : « {PRIVACY.vimeoNotice} »',
      },
      {
        title: 'Section 3, « Pourquoi ces données »',
        text: '« Trois finalités » devient « {PRIVACY.purposesCount} », et la liste gagne : « {PRIVACY.purpose4} ».',
      },
      {
        title: 'Section 4, « Combien de temps on les garde »',
        text: '« tant que tu es membre » devient « {PRIVACY.retention} ».',
      },
      {
        title: 'Section 5, « Sous-traitants (article 28 RGPD) »',
        text: 'La liste gagne : « {PRIVACY.vimeo} »',
      },
      {
        title: 'Section 6, « Tes droits RGPD »',
        text: 'La liste de ce que contient ton export gagne : « {PRIVACY.exportItem} ». « Rectification & opposition » devient « {PRIVACY.rightsTitle} ».',
      },
      {
        title: 'Sections 4 et 6 : des passages corrigés',
        text: 'Ces passages disaient mal ce que l’app fait déjà : ils sont corrigés pour dire exactement ce qu’elle fait, et rien ne change dans la façon dont tes données sont gardées ou effacées.',
      },
      {
        title: 'Section 4, « Compte supprimé »',
        text: '« soft-delete immédiat (PII scrubbée, login bloqué), puis purge définitive sous 30 jours. Tu peux annuler ta suppression dans les 24h via un lien email. » devient « {PRIVACY_DELETED_ACCOUNT} »',
      },
      {
        title: 'Section 4, « Sauvegardes Postgres chiffrées »',
        text: '« 30 jours en R2 cross-région. Une demande d’effacement RGPD purge les sauvegardes au prochain cycle (≤ 30 jours). » devient « {PRIVACY_BACKUPS} »',
      },
      {
        title: 'Section 6, « Effacement »',
        text: '« Soft-delete immédiat, hard-delete sous 30 jours, fenêtre d’annulation 24h par email. » devient « {PRIVACY_ERASURE} »',
      },
      {
        title: 'Section 7, « Sécurité »',
        text: '« Aucune carte bancaire n’est stockée par Fxmily V1 (formation hors-app). » devient « {PRIVACY.noCard} »',
      },
      {
        title: 'Section 8, « Modifications »',
        text: '« Toute évolution matérielle de cette politique est annoncée par email aux membres actifs avec un préavis de 14 jours minimum. » devient « {PRIVACY.s8Notice} »',
      },
      {
        title: 'Section 9, nouvelle : « {PRIVACY.section9Title} »',
        blocks: 'PRIVACY_SECTION_9',
      },
    ],
  },
  {
    title: 'Transparence IA',
    sections: [
      {
        title: '« Filtre de routage de crise »',
        text: 'Une phrase ajoutée : « {AI_DISCLOSURE.crisisFilter} »',
      },
    ],
  },
  {
    title: 'Conditions d’utilisation',
    sections: [
      {
        title: '§1 Objet',
        text: 'Une phrase ajoutée : « {TERMS.s1} »',
      },
      {
        title: '§2 Posture éducative',
        text: '« Aucun setup » devient « {TERMS.s2NoSignal} ». « Les contenus diffusés portent uniquement sur » devient « {TERMS.s2Scope} ». Un paragraphe s’ajoute après la liste : « {TERMS.s2Paragraph} »',
      },
      {
        title: '§3 Accès',
        text: 'Une phrase ajoutée : « {TERMS.s3Adults} »',
      },
      {
        title: '§4 Tes engagements',
        text: 'Une ligne ajoutée : « {TERMS.s4Line} ».',
      },
      {
        title: '§5 Propriété intellectuelle',
        text: '« les paraphrases Mark Douglas et les marques Fxmily » devient « {TERMS.s5Owner} ».',
      },
      {
        title: '§7 Suspension & résiliation',
        text: '« Soft-delete immédiat, hard-delete sous 30 jours. » devient « {TERMS.s7Deletion} »',
      },
      {
        title: '§10 Modifications',
        text: 'Une phrase ajoutée en tête : « {TERMS.s10Head} » Puis « Toute modification matérielle des présentes CGU est annoncée par email aux membres actifs avec un préavis de 14 jours minimum. » devient « {TERMS.s10Notice} »',
      },
    ],
  },
];

describe('the frame of the detail under the consent screen', () => {
  const HOLES = (
    [
      ...Object.entries(PRIVACY).map(([k, v]) => [`PRIVACY.${k}`, v]),
      ...Object.entries(TERMS).map(([k, v]) => [`TERMS.${k}`, v]),
      ...Object.entries(AI_DISCLOSURE).map(([k, v]) => [`AI_DISCLOSURE.${k}`, v]),
      ['PRIVACY_DELETED_ACCOUNT', PRIVACY_DELETED_ACCOUNT],
      ['PRIVACY_BACKUPS', PRIVACY_BACKUPS],
      ['PRIVACY_ERASURE', PRIVACY_ERASURE],
    ] as [string, string][]
  ).sort((a, b) => b[1].length - a[1].length);
  /** The longest constant first, so a short one never cuts into a longer one that contains it. */
  const holes = (text: string) =>
    HOLES.reduce((acc, [name, value]) => acc.split(value).join(`{${name}}`), text);

  it('its title and its end, to the byte', () => {
    expect(DETAIL_DES_TEXTES_TITRE).toBe('Le détail exact de ce qui change');
    expect(DETAIL_DES_TEXTES_FIN).toBe(
      'La date en haut des pages modifiées sera celle du jour de l’ouverture.',
    );
  });

  it('each page and each section, its words to the byte, the constants it quotes as holes', () => {
    const frame = DETAIL_DES_TEXTES.map((page) => ({
      title: holes(page.title),
      sections: page.sections.map((s) => ({
        title: holes(s.title),
        ...(s.text === undefined ? {} : { text: holes(s.text) }),
        ...(s.blocks === undefined
          ? {}
          : { blocks: s.blocks === PRIVACY_SECTION_9 ? 'PRIVACY_SECTION_9' : 'another list' }),
      })),
    }));
    expect(frame).toEqual(FRAME);
  });

  it('every hole is quoted by the detail, and a hole stands for its constant only', () => {
    const all = DETAIL_DES_TEXTES.flatMap((p) => [
      p.title,
      ...p.sections.flatMap((s) => [s.title, s.text ?? '']),
    ]).join('\n');
    for (const [name, value] of HOLES) expect(all, name).toContain(value);
    expect(holes(`« ${PRIVACY.collects} » et « ${TERMS.s1} »`)).toBe(
      '« {PRIVACY.collects} » et « {TERMS.s1} »',
    );
  });
});

/**
 * The tracking of his reading is off until he accepts it, so the
 * four sentences of the policy that called it a legitimate interest he could refuse now say it is his consent, which
 * he may withdraw. Each « Après » is pinned as approved, and each « Avant » must be gone from the whole policy.
 */
describe('the tracking needs his consent', () => {
  const policy = JSON.stringify({ PRIVACY, PRIVACY_SECTION_9 });
  const lead = (l: string) => PRIVACY_SECTION_9.find((b) => b.lead === l)?.text ?? '';

  it.each<[string, () => string, string, string]>([
    [
      'privacy 2, the line of the formation',
      () => PRIVACY.dataItemText,
      'Base légale : exécution du contrat ; ton accord pour le suivi de ta lecture, de tes vidéos et de la façon dont tu réponds, que tu peux retirer à tout moment.',
      'intérêt légitime pour le suivi de ta lecture et de tes vidéos, que tu peux refuser.',
    ],
    [
      'privacy 9, the line of reading',
      () => PRIVACY_SECTION_9[0]?.items?.find((i) => i.startsWith('la façon dont tu lis')) ?? '',
      'la façon dont tu lis et regardes, si tu l’as accepté (« Tes choix », plus bas) :',
      'sauf si tu l’as refusé (« Tes choix », plus bas)',
    ],
    [
      'privacy 9, « À quoi ça sert, et qui le voit. »',
      () => lead('À quoi ça sert, et qui le voit.'),
      'Base légale : ton accord, demandé avant ta première carte ; tu peux le retirer à tout moment, dans « Tes choix », et ton cours reste le même.',
      'Base légale : l’intérêt légitime (mieux t’accompagner et améliorer le cours) ; tu peux le refuser à tout moment',
    ],
    [
      'privacy 9, « Tes choix. »',
      () => lead('Tes choix.'),
      'Tu peux arrêter tes révisions. Et l’app ne note la façon dont tu lis, regardes et réponds que si tu l’acceptes. Les deux se règlent dans la formation : tu les vois avant de commencer, puis en bas de la page Formation, sous « Tes choix », et tu peux changer d’avis quand tu veux. Si tu retires ton accord, l’app arrête de noter, et efface ce qu’elle avait noté.',
      'tu peux refuser que l’app note la façon dont tu lis et regardes',
    ],
  ])('%s: the approved « Après », and no « Avant » left', (_name, actual, apres, avant) => {
    expect(actual()).toContain(apres);
    expect(policy).not.toContain(avant);
  });

  it('the policy names no legitimate interest and no right to object for the tracking', () => {
    expect(policy).not.toMatch(/intérêt légitime|droit d’opposition|sauf si tu l’as refusé/);
  });
});

/**
 * How he answers (where he hesitates, what he erases) is under
 * the same consent as his reading, and the time of each answer is kept for all. Each « Après » is pinned as
 * approved, and each « Avant » must be gone from the whole policy.
 */
describe('the way he answers needs his consent too', () => {
  const policy = JSON.stringify({ PRIVACY, PRIVACY_SECTION_9 });
  const lead = (l: string) => PRIVACY_SECTION_9.find((b) => b.lead === l)?.text ?? '';
  const items = () => PRIVACY_SECTION_9[0]?.items ?? [];

  it('privacy 9, the line of the way he answers says it needs his consent', () => {
    const ligne = items().find((i) => i.startsWith('la façon dont tu réponds')) ?? '';
    expect(ligne.startsWith('la façon dont tu réponds, si tu l’as accepté (')).toBe(true);
  });

  it('privacy 2 and 9, the approved « Après » of the way he answers', () => {
    expect(PRIVACY.dataItemText).toContain(
      'ton accord pour le suivi de ta lecture, de tes vidéos et de la façon dont tu réponds, que tu peux retirer à tout moment.',
    );
    expect(
      items().some((i) => i.includes('si elle était juste, et le temps que tu as mis à répondre')),
    ).toBe(true);
    const sert = lead('À quoi ça sert, et qui le voit.');
    expect(sert).toContain(
      'Tes réponses (avec ta certitude et le temps de chaque réponse) et tes essais servent à',
    );
    expect(sert).toContain(
      'La façon dont tu lis, regardes et réponds sert à reprendre ta vidéo où tu l’as laissée, à voir où tu hésites et où tu bloques pour t’aider, à améliorer le cours',
    );
    expect(lead('Combien de temps.')).toContain(
      'La façon dont tu lis, regardes et réponds est effacée plus tôt si tu retires ton accord',
    );
    const choix = lead('Tes choix.');
    expect(choix).toContain(
      'Et l’app ne note la façon dont tu lis, regardes et réponds que si tu l’acceptes.',
    );
    expect(choix).toContain(
      'Tes réponses, ta certitude et le temps de chaque réponse restent gardés.',
    );
  });

  it('no « Avant » of the way he answers is left in the policy', () => {
    for (const avant of [
      'avec la façon dont tu y réponds',
      'tes essais et la façon dont tu réponds servent',
      'si tu refuses ce suivi',
      'La façon dont tu lis et regardes sert',
      'La façon dont tu lis et regardes est effacée',
      'ne note la façon dont tu lis et regardes que',
      'suivi de ta lecture et de tes vidéos, que',
    ])
      expect(policy).not.toContain(avant);
  });
});
