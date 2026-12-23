// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  declarer: vi.fn(),
  tenterTest: vi.fn(),
  expliquer: vi.fn(),
  tenterRevision: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: m.refresh }) }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  declarerVisionnageAction: m.declarer,
  tenterTestAction: m.tenterTest,
  expliquerErreurAction: m.expliquer,
  deposerLettreAction: vi.fn(),
  deposerSiAlorsAction: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/revoir/actions', () => ({
  tenterRevisionAction: m.tenterRevision,
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import type { ItemServi } from '@/lib/pedagogie/banques';
import { COPY } from '@/lib/pedagogie/copy';
import { CERTITUDES, type Certitude } from '@/lib/pedagogie/etats';
import { RAISONS_ERREUR, type RaisonErreur } from '@/lib/pedagogie/evenements';
import { pourquoiRevient, type Pourquoi } from '@/lib/pedagogie/pourquoi-revient';

import { ligneApresCorrection, MOT_CERTITUDE, MOT_RAISON, RaisonDeLErreur } from './certitude';
import { CorrectionsDuTest, TestDeNotion, type CorrectionDuTest } from './fin-du-module';
import { PorteVideo } from './porte-video';
import { Revision } from './revision';

// The French spaces of the app, built here: typed in a source, they would be invisible.
const NB = String.fromCharCode(0xa0);
const NNB = String.fromCharCode(0x202f);
const BRUT = { normalizer: (s: string) => s };
const QUESTION = {
  id: 'q-fictive',
  enonce: 'Une question fictive.',
  // Three options: a two-option question never counts for his reviews, and is promised nothing.
  options: ['Option fictive 0', 'Option fictive 1', 'Option fictive 2'],
};
const CLES = { cleVideo: 'video-fictive', cleEtape: 'etape-fictive' };
const mot = (c: Certitude) => COPY[MOT_CERTITUDE[c]];
const choisirOption = (i: number) => fireEvent.click(screen.getByLabelText(`Option fictive ${i}`));
const toucher = (c: Certitude) => fireEvent.click(screen.getByRole('button', { name: mot(c) }));
const JUSTE = { ok: true, porte: { reussie: true, ancre: null }, etapeFaite: true };
const FAUX = { ok: true, porte: { reussie: false, ancre: null }, etapeFaite: false };

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function ouvrirPorte(revisionsActives?: boolean) {
  render(
    <PorteVideo
      {...CLES}
      questions={[QUESTION]}
      {...(revisionsActives === undefined ? {} : { revisionsActives })}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
}

describe('les mots approuves (LES-MOTS-V2, parties 1 et 2), a la lettre', () => {
  it('la certitude, les lignes apres la correction, le message du test, la raison', () => {
    expect([COPY['certitude.question'], ...CERTITUDES.map(mot)]).toEqual([
      `À quel point en es-tu sûr${NNB}?`,
      'Je devine',
      'Plutôt sûr',
      'Certain',
    ]);
    expect(COPY['certitude.apres.certain-faux']).toBe(
      `Tu étais certain${NB}: c'est justement l'erreur la plus utile à comprendre.`,
    );
    expect(COPY['certitude.apres.devine-retour']).toBe(
      `Tu as vu juste en devinant${NB}: une question sur ce point reviendra plus tard, pour que ce soit sûr.`,
    );
    expect(COPY['certitude.apres.devine']).toBe(
      `Tu as vu juste en devinant${NB}: ce point n'est pas encore sûr.`,
    );
    expect(COPY['test.manquant']).toBe(
      'Pour chaque question, choisis une réponse, puis dis à quel point tu en es sûr.',
    );
    expect(COPY['raison.question']).toBe(
      `Si tu veux${NB}: selon toi, qu'est-ce qui s'est passé${NNB}?`,
    );
    expect(RAISONS_ERREUR.map((r) => COPY[MOT_RAISON[r]])).toEqual([
      'Oublié',
      'Pas repéré',
      'Trop vite',
      "Pas d'accord",
      'Pas compris',
    ]);
  });

  it('« Valider » d une question seule n est plus un texte de l app', () => {
    expect(Object.keys(COPY)).not.toContain('visionnage.valider');
  });
});

describe('question seule apres la video : trois boutons a la place de « Valider »', () => {
  it('aucun bouton « Valider » ; les trois boutons d envoi sous « À quel point en es-tu sûr ? »', () => {
    ouvrirPorte();
    expect(screen.queryByRole('button', { name: 'Valider' })).toBeNull();
    const groupe = document.querySelector('.fx-certitude')!;
    expect(groupe.getAttribute('role')).toBe('group');
    const ligne = document.getElementById(groupe.getAttribute('aria-labelledby')!)!;
    expect(ligne.textContent).toBe(COPY['certitude.question']);
    expect(
      [...groupe.querySelectorAll('button')].map((b) => [
        b.textContent,
        b.getAttribute('type'),
        b.getAttribute('name'),
        b.getAttribute('value'),
      ]),
    ).toEqual(CERTITUDES.map((c) => [mot(c), 'submit', 'certitude', c]));
  });

  it.each(CERTITUDES)('« %s » envoie la reponse et sa certitude, d un seul toucher', async (c) => {
    m.declarer.mockResolvedValue(JUSTE);
    ouvrirPorte();
    choisirOption(1);
    toucher(c);
    await waitFor(() => expect(m.declarer).toHaveBeenCalledTimes(1));
    expect(m.declarer.mock.calls[0]![0].question).toMatchObject({
      itemId: 'q-fictive',
      choix: 1,
      certitude: c,
    });
  });

  it('sans option choisie : inactifs, un toucher n envoie rien et dit le message d aujourd hui', () => {
    ouvrirPorte();
    const boutons = CERTITUDES.map((c) => screen.getByRole('button', { name: mot(c) }));
    expect(boutons.map((b) => b.getAttribute('aria-disabled'))).toEqual(['true', 'true', 'true']);
    toucher('certain');
    expect(m.declarer).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe(COPY['carte.erreur.choix-vide']);
    choisirOption(0);
    expect(boutons.map((b) => b.getAttribute('aria-disabled'))).toEqual([null, null, null]);
  });

  it('Entree sur une option n envoie pas le formulaire par son premier bouton, « Je devine »', () => {
    ouvrirPorte();
    expect(fireEvent.keyDown(screen.getByLabelText('Option fictive 0'), { key: 'Enter' })).toBe(
      false,
    );
  });

  it('juste en devinant : la promesse de retour seulement quand ses revisions sont actives', async () => {
    m.declarer.mockResolvedValue(JUSTE);
    ouvrirPorte(true);
    choisirOption(0);
    toucher('devine');
    expect(await screen.findByText(COPY['certitude.apres.devine-retour'], BRUT)).toBeTruthy();
    cleanup();
    ouvrirPorte(false);
    choisirOption(0);
    toucher('devine');
    expect(await screen.findByText(COPY['certitude.apres.devine'], BRUT)).toBeTruthy();
    expect(document.body.textContent).not.toContain('reviendra');
  });

  it('deux options, juste en devinant, revisions actives : la ligne sans la promesse', async () => {
    m.declarer.mockResolvedValue(JUSTE);
    const DEUX = { ...QUESTION, options: ['Option fictive 0', 'Option fictive 1'] };
    render(<PorteVideo {...CLES} questions={[DEUX]} revisionsActives />);
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    choisirOption(0);
    toucher('devine');
    expect(await screen.findByText(COPY['certitude.apres.devine'], BRUT)).toBeTruthy();
    expect(document.body.textContent).not.toContain('reviendra');
  });

  it('envoi perdu, autre bouton : une seule cle, et la ligne de la certitude gardee', async () => {
    m.declarer.mockResolvedValueOnce({ ok: false, error: 'unknown' });
    m.declarer.mockResolvedValueOnce(JUSTE);
    ouvrirPorte(true);
    choisirOption(0);
    toucher('devine');
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull());
    toucher('certain');
    await waitFor(() => expect(m.declarer).toHaveBeenCalledTimes(2));
    const [a, b] = m.declarer.mock.calls.map((x) => x[0].question);
    expect(b.attemptKey).toBe(a.attemptKey);
    expect([a.certitude, b.certitude]).toEqual(['devine', 'devine']);
    expect(await screen.findByText(COPY['certitude.apres.devine-retour'], BRUT)).toBeTruthy();
  });

  it('faux et « Certain » : la ligne de l erreur certaine ; faux et « Plutôt sûr » : rien de plus', async () => {
    m.declarer.mockResolvedValue(FAUX);
    ouvrirPorte();
    choisirOption(0);
    toucher('certain');
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(
        COPY['certitude.apres.certain-faux'],
      ),
    );
    choisirOption(1);
    toucher('plutot');
    await waitFor(() => expect(m.declarer).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(COPY['visionnage.a-revoir']),
    );
  });
});

describe('une revision : trois boutons, puis la ligne et la raison sous la correction', () => {
  const CORRECTION = {
    itemId: 'q-fictive',
    reussie: false,
    reponse: 'Option fictive 1',
    explication: null,
    ancre: null,
  };

  it.each(CERTITUDES)('« %s » envoie la reponse et sa certitude', async (c) => {
    m.tenterRevision.mockResolvedValue({ ok: true, correction: { ...CORRECTION, reussie: true } });
    render(<Revision question={QUESTION} pourquoi="Une ligne fictive." />);
    expect(screen.queryByRole('button', { name: 'Valider' })).toBeNull();
    choisirOption(1);
    toucher(c);
    await waitFor(() => expect(m.tenterRevision).toHaveBeenCalledTimes(1));
    expect(m.tenterRevision.mock.calls[0]![0]).toMatchObject({
      itemId: 'q-fictive',
      choix: 1,
      certitude: c,
    });
  });

  it('faux et « Certain » : la ligne, puis « Pourquoi je me suis trompé » sur cette tentative', async () => {
    m.tenterRevision.mockResolvedValue({ ok: true, correction: CORRECTION });
    m.expliquer.mockResolvedValue({ ok: true });
    render(<Revision question={QUESTION} pourquoi="Une ligne fictive." />);
    choisirOption(0);
    toucher('certain');
    expect(await screen.findByText(COPY['certitude.apres.certain-faux'], BRUT)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: COPY['raison.oublie'] }));
    await waitFor(() => expect(m.expliquer).toHaveBeenCalledTimes(1));
    expect(m.expliquer.mock.calls[0]![0].evenement.payload.attemptKey).toBe(
      m.tenterRevision.mock.calls[0]![0].attemptKey,
    );
  });

  it('faux, la carte de la correction va jusqu au lien de « Pas compris »', async () => {
    const carte = { href: '/formation/module-fictif/carte-fictive', titre: 'Titre fictif' };
    m.tenterRevision.mockResolvedValue({ ok: true, correction: { ...CORRECTION, carte } });
    m.expliquer.mockResolvedValue({ ok: true });
    render(<Revision question={QUESTION} pourquoi="Une ligne fictive." />);
    choisirOption(0);
    toucher('plutot');
    fireEvent.click(await screen.findByRole('button', { name: COPY['raison.pas-compris'] }));
    expect(document.querySelector('.fx-raison-carte a')!.getAttribute('href')).toBe(carte.href);
  });

  it('juste et « Je devine » : la promesse (la page des revisions n existe que revisions actives), sans raison', async () => {
    m.tenterRevision.mockResolvedValue({ ok: true, correction: { ...CORRECTION, reussie: true } });
    render(<Revision question={QUESTION} pourquoi="Une ligne fictive." />);
    choisirOption(1);
    toucher('devine');
    expect(await screen.findByText(COPY['certitude.apres.devine-retour'], BRUT)).toBeTruthy();
    expect(document.querySelector('.fx-raison')).toBeNull();
  });

  it('envoi perdu, autre bouton : une seule cle, et la ligne de la certitude gardee', async () => {
    m.tenterRevision.mockResolvedValueOnce({ ok: false, error: 'unknown' });
    m.tenterRevision.mockResolvedValueOnce({
      ok: true,
      correction: { ...CORRECTION, reussie: true },
    });
    render(<Revision question={QUESTION} pourquoi="Une ligne fictive." />);
    choisirOption(1);
    toucher('devine');
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull());
    toucher('certain');
    await waitFor(() => expect(m.tenterRevision).toHaveBeenCalledTimes(2));
    const [a, b] = m.tenterRevision.mock.calls.map((x) => x[0]);
    expect(b.attemptKey).toBe(a.attemptKey);
    expect([a.certitude, b.certitude]).toEqual(['devine', 'devine']);
    expect(await screen.findByText(COPY['certitude.apres.devine-retour'], BRUT)).toBeTruthy();
  });

  it('juste et « Certain » : ni ligne ni raison', async () => {
    m.tenterRevision.mockResolvedValue({ ok: true, correction: { ...CORRECTION, reussie: true } });
    render(<Revision question={QUESTION} pourquoi="Une ligne fictive." />);
    choisirOption(1);
    toucher('certain');
    await waitFor(() => expect(m.tenterRevision).toHaveBeenCalledTimes(1));
    await screen.findByRole('button', { name: COPY['etape.continuer'] });
    expect(document.querySelector('.fx-certitude-apres')).toBeNull();
    expect(document.querySelector('.fx-raison')).toBeNull();
  });
});

describe('le test du module : la ligne et ses pastilles sous chaque question', () => {
  const ITEMS = [
    { id: 't-fictif-1', enonce: 'Premiere question fictive.', options: ['Choix A', 'Choix B'] },
    { id: 't-fictif-2', enonce: 'Seconde question fictive.', options: ['Choix C', 'Choix D'] },
  ] as unknown as readonly ItemServi[];
  const question = (i: number) => document.querySelectorAll('fieldset.fx-porte-question')[i]!;
  const pastille = (i: number, c: Certitude) =>
    question(i).querySelector<HTMLInputElement>(`input[value="${c}"]`)!;

  it('les pastilles viennent une fois une option choisie, dans la question, apres ses options', () => {
    render(<TestDeNotion items={ITEMS} cleEtape="etape-fictive" />);
    expect(question(0).querySelector('.fx-certitude')).toBeNull();
    fireEvent.click(screen.getByLabelText('Choix A'));
    const groupe = question(0).querySelector('[role="group"].fx-certitude')!;
    // Named by its line, never a `legend` (Safari would keep it at the top of its box).
    expect(document.getElementById(groupe.getAttribute('aria-labelledby')!)!.textContent).toBe(
      COPY['certitude.question'],
    );
    expect([...groupe.querySelectorAll('input')].map((i) => [i.type, i.value])).toEqual(
      CERTITUDES.map((c) => ['radio', c]),
    );
    const enonce = question(0).querySelector('.fx-question-libelle')!;
    const derniereOption = question(0).querySelectorAll('.fx-porte-options input')[1]!;
    const suit = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & 4);
    expect([suit(enonce, derniereOption), suit(derniereOption, groupe)]).toEqual([true, true]);
    expect(question(1).querySelector('.fx-certitude')).toBeNull();
  });

  it('l envoi ne part pas tant qu une question n a pas sa certitude ; il part quand toutes l ont', async () => {
    m.tenterTest.mockResolvedValue({ ok: true, resultats: [] });
    render(<TestDeNotion items={ITEMS} cleEtape="etape-fictive" />);
    fireEvent.click(screen.getByLabelText('Choix A'));
    fireEvent.click(pastille(0, 'certain'));
    fireEvent.click(screen.getByLabelText('Choix D'));
    // All his answers first: the one screen the test is sent from.
    fireEvent.click(document.querySelector('button.fx-scene-ou')!);
    const envoyer = screen.getByRole('button', { name: COPY['test.valider'] });
    fireEvent.click(envoyer);
    expect(m.tenterTest).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe(COPY['test.manquant']);
    fireEvent.click(pastille(1, 'devine'));
    fireEvent.click(envoyer);
    await waitFor(() => expect(m.tenterTest).toHaveBeenCalledTimes(1));
    const reponses = m.tenterTest.mock.calls[0]![0].reponses as {
      itemId: string;
      certitude?: string;
    }[];
    expect(reponses.map((r) => [r.itemId, r.certitude])).toEqual([
      ['t-fictif-1', 'certain'],
      ['t-fictif-2', 'devine'],
    ]);
  });
});

describe('apres la correction du test : une ligne dans deux cas seulement', () => {
  const corr = (reussie: boolean, certitude?: Certitude): CorrectionDuTest => ({
    itemId: `c-${String(reussie)}-${certitude ?? 'aucune'}`,
    reussie,
    reponse: 'Choix B',
    explication: null,
    ancre: null,
    enonce: 'Enonce fictif.',
    compte: true,
    attemptKey: '00000000-0000-4000-8000-000000000001',
    ...(certitude ? { certitude } : {}),
  });
  const lignes = () =>
    [...document.querySelectorAll('.fx-certitude-apres')].map((p) => p.textContent);

  it('faux et « Certain », juste en devinant : la promesse seulement si les revisions sont actives', () => {
    const { unmount } = render(
      <CorrectionsDuTest
        corrections={[corr(false, 'certain'), corr(true, 'devine')]}
        revisionsActives
      />,
    );
    expect(lignes()).toEqual([
      COPY['certitude.apres.certain-faux'],
      COPY['certitude.apres.devine-retour'],
    ]);
    unmount();
    render(<CorrectionsDuTest corrections={[corr(true, 'devine')]} />);
    expect(lignes()).toEqual([COPY['certitude.apres.devine']]);
  });

  it.each<[boolean, Certitude | undefined]>([
    [false, 'devine'],
    [false, 'plutot'],
    [true, 'plutot'],
    [true, 'certain'],
    [false, undefined],
    [true, undefined],
  ])('juste=%s et %s : aucune ligne', (reussie, certitude) => {
    render(<CorrectionsDuTest corrections={[corr(reussie, certitude)]} revisionsActives />);
    expect(lignes()).toEqual([]);
  });

  it('deux options, juste en devinant, revisions actives : la ligne sans la promesse', () => {
    const deux: CorrectionDuTest = { ...corr(true, 'devine'), compte: false };
    render(<CorrectionsDuTest corrections={[deux]} revisionsActives />);
    expect(lignes()).toEqual([COPY['certitude.apres.devine']]);
  });

  it('« Pourquoi je me suis trompé » sous une correction fausse seulement', () => {
    render(<CorrectionsDuTest corrections={[corr(false, 'plutot'), corr(true, 'certain')]} />);
    expect(document.querySelectorAll('.fx-raison')).toHaveLength(1);
    expect(document.querySelector('li[data-reussie="non"] .fx-raison')).not.toBeNull();
  });
});

describe('ligneApresCorrection : les huit cas', () => {
  it.each<[boolean, Certitude, boolean, string | null]>([
    [false, 'certain', true, 'certitude.apres.certain-faux'],
    [false, 'certain', false, 'certitude.apres.certain-faux'],
    [true, 'devine', true, 'certitude.apres.devine-retour'],
    [true, 'devine', false, 'certitude.apres.devine'],
    [false, 'devine', true, null],
    [false, 'plutot', true, null],
    [true, 'plutot', true, null],
    [true, 'certain', true, null],
  ])('juste=%s, %s, revisions actives=%s : %s', (reussie, c, actives, voulu) => {
    expect(ligneApresCorrection(reussie, c, actives, true)).toBe(voulu);
  });

  it('deux options : jamais la promesse ; la ligne de l erreur certaine reste', () => {
    expect(ligneApresCorrection(true, 'devine', true, false)).toBe('certitude.apres.devine');
    expect(ligneApresCorrection(false, 'certain', true, false)).toBe(
      'certitude.apres.certain-faux',
    );
  });
});

describe('« Pourquoi je me suis trompé » : un toucher, qui ne se change pas', () => {
  const CLE = '00000000-0000-4000-8000-000000000002';
  const bouton = (r: RaisonErreur) =>
    screen.getByRole<HTMLButtonElement>('button', { name: COPY[MOT_RAISON[r]] });
  const etat = () => document.querySelector('.fx-raison-etat')!.textContent;

  it('la phrase qui l invite et les quatre choix, dans l ordre', () => {
    render(<RaisonDeLErreur attemptKey={CLE} />);
    expect(document.querySelector('.fx-raison-ligne')!.textContent).toBe(COPY['raison.question']);
    expect([...document.querySelectorAll('.fx-raison-bouton')].map((b) => b.textContent)).toEqual(
      RAISONS_ERREUR.map((r) => COPY[MOT_RAISON[r]]),
    );
    expect(m.expliquer).not.toHaveBeenCalled();
  });

  it('un toucher envoie la raison de cette tentative ; il reste marque, les autres s eteignent', async () => {
    m.expliquer.mockResolvedValue({ ok: true });
    render(<RaisonDeLErreur attemptKey={CLE} />);
    fireEvent.click(bouton('trop-vite'));
    await waitFor(() => expect(etat()).toBe(COPY['carte.auto-eval.enregistree']));
    const { evenement } = m.expliquer.mock.calls[0]![0];
    expect(evenement).toMatchObject({
      kind: 'erreur_expliquee',
      payload: { attemptKey: CLE, raison: 'trop-vite', version: 1 },
    });
    expect(evenement.eventKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(
      RAISONS_ERREUR.map((r) => [bouton(r).getAttribute('aria-pressed'), bouton(r).disabled]),
    ).toEqual(RAISONS_ERREUR.map((r) => [String(r === 'trop-vite'), r !== 'trop-vite']));
    fireEvent.click(bouton('trop-vite'));
    expect(m.expliquer).toHaveBeenCalledTimes(1);
  });

  it('deux touchers avant le rendu suivant : seule la premiere raison part', async () => {
    m.expliquer.mockResolvedValue({ ok: true });
    render(<RaisonDeLErreur attemptKey={CLE} />);
    act(() => {
      bouton('oublie').click();
      bouton('pas-d-accord').click();
    });
    await waitFor(() => expect(etat()).toBe(COPY['carte.auto-eval.enregistree']));
    expect(m.expliquer.mock.calls.map((c) => c[0].evenement.payload.raison)).toEqual(['oublie']);
  });

  // « Pas compris » leads to the card of the notion.
  const CARTE = { href: '/formation/module-fictif/carte-fictive', titre: 'Titre fictif' };
  const lienCarte = () => document.querySelector<HTMLAnchorElement>('.fx-raison-carte a');

  it('ses mots, a la lettre (« Relire la carte », la meme forme que « Relire ta seance »)', () => {
    expect(COPY['raison.relire-carte']).toBe(`Relire la carte${NB}: {titre}`);
  });

  it('« Pas compris » touche, le lien vers la carte sous la ligne de l etat ; aucun avant', async () => {
    m.expliquer.mockResolvedValue({ ok: true });
    render(<RaisonDeLErreur attemptKey={CLE} carte={CARTE} />);
    expect(lienCarte()).toBeNull();
    fireEvent.click(bouton('pas-compris'));
    expect(lienCarte()!.getAttribute('href')).toBe(CARTE.href);
    expect(lienCarte()!.textContent).toBe(`Relire la carte${NB}: Titre fictif`);
    await waitFor(() => expect(etat()).toBe(COPY['carte.auto-eval.enregistree']));
    // Under « C'est noté. »: the line of the state comes first, the link right after it.
    expect(document.querySelector('.fx-raison-etat')!.nextElementSibling).toBe(
      lienCarte()!.parentElement,
    );
  });

  it('une autre raison ne montre aucun lien', async () => {
    m.expliquer.mockResolvedValue({ ok: true });
    render(<RaisonDeLErreur attemptKey={CLE} carte={CARTE} />);
    fireEvent.click(bouton('oublie'));
    await waitFor(() => expect(etat()).toBe(COPY['carte.auto-eval.enregistree']));
    expect(lienCarte()).toBeNull();
  });

  it('sans carte, « Pas compris » ne montre aucun lien', async () => {
    m.expliquer.mockResolvedValue({ ok: true });
    render(<RaisonDeLErreur attemptKey={CLE} carte={null} />);
    fireEvent.click(bouton('pas-compris'));
    await waitFor(() => expect(etat()).toBe(COPY['carte.auto-eval.enregistree']));
    expect(lienCarte()).toBeNull();
  });

  it('un envoi perdu ne cache pas l aide', async () => {
    m.expliquer.mockResolvedValue({ ok: false, error: 'unknown' });
    render(<RaisonDeLErreur attemptKey={CLE} carte={CARTE} />);
    fireEvent.click(bouton('pas-compris'));
    await waitFor(() => expect(etat()).toBe(COPY['carte.erreur.inconnue']));
    expect(lienCarte()!.getAttribute('href')).toBe(CARTE.href);
  });

  it('un envoi perdu dit le message ; le meme choix retouche repart, comme le meme evenement', async () => {
    m.expliquer
      .mockResolvedValueOnce({ ok: false, error: 'unknown' })
      .mockResolvedValueOnce({ ok: true });
    render(<RaisonDeLErreur attemptKey={CLE} />);
    fireEvent.click(bouton('oublie'));
    await waitFor(() => expect(etat()).toBe(COPY['carte.erreur.inconnue']));
    expect(bouton('pas-repere').disabled).toBe(true);
    fireEvent.click(bouton('oublie'));
    await waitFor(() => expect(etat()).toBe(COPY['carte.auto-eval.enregistree']));
    const [a, b] = m.expliquer.mock.calls.map((c) => c[0].evenement);
    expect([b.eventKey, b.payload.raison]).toEqual([a.eventKey, 'oublie']);
  });
});

describe('pourquoiRevient : les lignes neuves de la certitude (LES-MOTS-V2, partie 1)', () => {
  const BASE: Pourquoi = {
    genre: 'faible',
    lieu: 'test',
    date: '12 janvier',
    numeroModule: 1,
    choix: ['Option fictive B'],
    question: 'Enonce fictif',
    memeQuestion: false,
  };
  const debut =
    'Le 12 janvier, au test du module 1, tu as choisi « Option fictive B » à la question « Enonce fictif »';

  it('juste en devinant : « on y revient pour que ce soit sûr »', () => {
    expect(pourquoiRevient({ ...BASE, reussie: true, certitude: 'devine' })).toBe(
      `${debut}. Tu as vu juste en devinant${NB}: on y revient pour que ce soit sûr.`,
    );
  });

  it('faux et certain : sa ligne gagne « en étant certain »', () => {
    expect(pourquoiRevient({ ...BASE, reussie: false, certitude: 'certain' })).toBe(
      `${debut}, en étant certain. Ce n'était pas encore ça${NB}: on y revient.`,
    );
  });

  it('la verification d une erreur certaine : « Depuis, tu as répondu juste »', () => {
    expect(
      pourquoiRevient({ ...BASE, genre: 'verification', reussie: false, certitude: 'certain' }),
    ).toBe(
      `${debut}, en étant certain. Depuis, tu as répondu juste${NB}: on vérifie que ça tient.`,
    );
  });

  it('les trois secours, sans sa reponse d alors', () => {
    const sans = { ...BASE, choix: null };
    expect([
      pourquoiRevient({ ...sans, reussie: true, certitude: 'devine' }),
      pourquoiRevient({ ...sans, reussie: false, certitude: 'certain' }),
      pourquoiRevient({ ...sans, genre: 'verification', reussie: false, certitude: 'certain' }),
    ]).toEqual([
      `Le 12 janvier, sur ce point, tu as vu juste en devinant${NB}: on y revient pour que ce soit sûr.`,
      `Le 12 janvier, sur ce point, tu étais certain d'une réponse pas encore juste${NB}: on y revient.`,
      `Le 12 janvier, sur ce point, tu étais certain d'une réponse pas encore juste. Depuis, tu as répondu juste${NB}: on vérifie que ça tient.`,
    ]);
  });

  it('la video et une revision gardent leur endroit', () => {
    expect(
      pourquoiRevient({ ...BASE, lieu: 'video', reussie: true, certitude: 'devine' }),
    ).toContain('pendant la vidéo du module 1');
    expect(
      pourquoiRevient({ ...BASE, lieu: 'revision', genre: 'verification', certitude: 'certain' }),
    ).toMatch(/^Le 12 janvier, à une révision, .*Depuis, tu as répondu juste/);
  });

  it('faux et plutot sur, ou une ligne d avant la certitude : la ligne d hier, inchangee', () => {
    expect(pourquoiRevient({ ...BASE, reussie: false, certitude: 'plutot' })).toBe(
      pourquoiRevient(BASE),
    );
    expect(pourquoiRevient(BASE)).toBe(`${debut}. Ce n'était pas encore ça${NB}: on y revient.`);
  });
});
