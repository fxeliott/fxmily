import { createHash } from 'node:crypto';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import {
  PREAVIS2_DETAIL_INTRO,
  preavis2Body,
  preavis2DetailText,
  sectionLine,
} from '@/lib/email/preavis-2-texts';
import {
  DETAIL_DES_TEXTES,
  DETAIL_DES_TEXTES_FIN,
  DETAIL_DES_TEXTES_TITRE,
  PRIVACY_SECTION_9,
} from '@/lib/legal/preavis-formation';

import {
  FORMATION_NOTICE_SUBJECT,
  FormationNoticeEmail,
  formationNoticeText,
} from './preavis-2-email';

const DATE = '22 décembre 2026'; // allow-absolute-date display-only
const decode = (html: string) =>
  html
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/<!-- -->/g, '');

describe('the second notice of the formation', () => {
  it('its subject and its greeting, word for word', () => {
    expect(FORMATION_NOTICE_SUBJECT).toBe('La formation arrive, et ce qui change depuis novembre');
    expect(formationNoticeText({ firstName: 'Prénom', dateAuPlusTot: DATE })).toMatch(
      /^Salut Prénom,\n/,
    );
    expect(formationNoticeText({ firstName: null, dateAuPlusTot: DATE })).toMatch(/^Salut,\n/);
  });

  it('writes the date where the body has a hole, and no hole is left', () => {
    const text = formationNoticeText({ firstName: null, dateAuPlusTot: DATE });
    expect(text).toContain(
      `Le module 1 ouvrira au plus tôt le ${DATE}, les 6 autres ensuite, un par un.`,
    );
    expect(preavis2Body(DATE)).toHaveLength(10);
    expect(text).not.toMatch(/\{|\}|\bundefined\b|\bnull\b/);
  });

  it('makes its detail from the one source, every page and every section, the removal of the 14-day promise in it', () => {
    const text = formationNoticeText({ firstName: null, dateAuPlusTot: DATE });
    expect(text).toContain(`${DETAIL_DES_TEXTES_TITRE}\n\n${PREAVIS2_DETAIL_INTRO}`);
    for (const page of DETAIL_DES_TEXTES) {
      expect(text).toContain(`\n${page.title}\n`);
      for (const s of page.sections) expect(text, s.title).toContain(sectionLine(s));
    }
    for (const b of PRIVACY_SECTION_9)
      for (const item of b.items ?? []) expect(text).toContain(`- ${item}`);
    expect(text.endsWith(DETAIL_DES_TEXTES_FIN)).toBe(true);
    expect(text).toContain(preavis2DetailText());
    expect(text).toContain('Section 8, « Modifications » : « Toute évolution matérielle');
    expect(text).toContain(
      "Une dernière chose change : la façon dont je te préviens. Jusqu'ici, mes pages promettaient un e-mail 14 jours avant tout changement important.",
    );
    expect(text).not.toContain('t’est annoncée avant de s’appliquer');
    expect(text).toContain(
      'dans « Tes maîtrises », les paliers, les badges et le niveau que tu as gagnés',
    );
  });

  it('its words are the approved ones, to the byte: the new paragraph in full, and a fingerprint of every word sent', () => {
    // Why: the body is copied from the text the owner approved word for word; a word dropped from the middle of a
    // paragraph (« par e-mail ») passed every other test.
    expect(preavis2Body(DATE)[6]).toBe(
      "Une dernière chose change : la façon dont je te préviens. Jusqu'ici, mes pages promettaient un e-mail 14 jours avant tout changement important. À partir de l'ouverture de la formation, je te préviendrai toujours par e-mail, raisonnablement à l'avance, avant qu'un changement important s'applique. Tu seras toujours prévenu avant ; je retire seulement le délai fixe, pour pouvoir ajouter plus vite ce qui t'aide.",
    );
    // The detail follows the privacy page: its words on the kind of device, on what the distress filter
    // reads again, on his last gesture and how he left (a card, a test, a review) and on his longest pause are
    // newer than the notice already sent.
    const all = [FORMATION_NOTICE_SUBJECT, ...preavis2Body('{date}'), preavis2DetailText()].join(
      '\n',
    );
    expect(createHash('sha256').update(all, 'utf8').digest('hex')).toBe(
      'f46743e9a743a0cb61782c7c30efc1a57353d3f1bcc57f219786c9cc2b458ecc',
    );
  });

  it('the html carries the same words as the text', () => {
    const html = decode(
      renderToStaticMarkup(<FormationNoticeEmail firstName="Prénom" dateAuPlusTot={DATE} />),
    );
    for (const p of preavis2Body(DATE)) expect(html, p.slice(0, 40)).toContain(p);
    for (const page of DETAIL_DES_TEXTES)
      for (const s of page.sections) expect(html, s.title).toContain(s.text ?? s.title);
    expect(html).toContain(PREAVIS2_DETAIL_INTRO);
    expect(html).not.toMatch(/\bundefined\b/);
  });

  it('refuses the variant of an arrival, whose words are not approved yet', () => {
    expect(() =>
      formationNoticeText({ firstName: null, dateAuPlusTot: DATE, arriveApres: true }),
    ).toThrow('arrival');
    expect(() =>
      renderToStaticMarkup(
        <FormationNoticeEmail firstName={null} dateAuPlusTot={DATE} arriveApres />,
      ),
    ).toThrow('arrival');
  });
});
