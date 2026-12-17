import { describe, expect, it } from 'vitest';

import { carteDeLaNotion } from './carte-de-la-notion';
import { COPY } from './copy';
import { cleCarte } from './evenements';
import type { Lecon } from './lecon/schema';

/**
 * The card « Pas compris » leads to. Fictive notions, fictive video ids (never ten digits) and fictive minutes ; the
 * card keys are
 * keys of module 1 that copy.ts titles (a key without a title gives no link), their titles read in COPY, never typed.
 */
const M = 'independance-education';
const NOTION = `${M}.notion-fictive`;
const VIDEO = 'video-fictive-1';
const AUTRE = 'video-fictive-2';
const [A, B, C, X] = [
  'pour-l-argent-tu-vas-perdre',
  'ou-tu-en-es-reellement',
  'l-independance',
  'le-revenu-passif-existe',
];
const servie = (
  carte: string,
  videoId: string | null,
  debutMs: number | null,
  notions = [NOTION],
) => ({
  lecon: { carte, videoId, notions } as unknown as Lecon,
  debutMs,
});
const lien = (carte: string) => ({
  href: `/formation/${M}/${carte}`,
  titre: COPY[`carte.titre.${carte}` as keyof typeof COPY],
});
const ancre = (debutMs: number, videoId = VIDEO) => ({ videoId, debutMs });
/** Every card of these tests crossed, unless a test says otherwise. */
const faites = (...cartes: string[]) => new Set(cartes.map((c) => cleCarte(M, c)));
const TOUTES = faites(A, B, C, X, 'carte-fictive-sans-titre');
const choisir = (
  servies: ReturnType<typeof servie>[],
  a: ReturnType<typeof ancre> | null,
  f = TOUTES,
) => carteDeLaNotion(M, servies, NOTION, a, f);

describe('carteDeLaNotion : la carte qui enseigne la notion de la question', () => {
  it('aucune carte ne porte la notion : pas de lien', () => {
    expect(choisir([servie(A, VIDEO, 0, [`${M}.autre-notion-fictive`])], ancre(5000))).toBeNull();
    expect(choisir([], ancre(5000))).toBeNull();
  });

  it('une seule carte : elle, son adresse et son titre ecrit', () => {
    expect(choisir([servie(A, VIDEO, 0)], ancre(5000))).toEqual(lien(A));
    // Even anchored elsewhere, or without anchor: the only card that teaches it.
    expect(choisir([servie(A, AUTRE, 0)], ancre(5000))).toEqual(lien(A));
    expect(choisir([servie(A, VIDEO, 0)], null)).toEqual(lien(A));
  });

  it('deux cartes de la meme video : celle dont le chapitre contient la minute de la question', () => {
    const deux = [servie(A, VIDEO, 0), servie(B, VIDEO, 60_000)];
    expect(choisir(deux, ancre(75_000))).toEqual(lien(B));
    expect(choisir(deux, ancre(59_999))).toEqual(lien(A));
    // A chapter that starts exactly at the minute holds it.
    expect(choisir(deux, ancre(60_000))).toEqual(lien(B));
  });

  it('l ordre de la liste ne compte pas : le debut le plus tard avant la minute gagne', () => {
    // The first card before the minute would win ; here it is the oldest chapter, never the right one.
    const desordre = [servie(A, VIDEO, 0), servie(C, VIDEO, 120_000), servie(B, VIDEO, 60_000)];
    expect(choisir(desordre, ancre(90_000))).toEqual(lien(B));
  });

  it('une minute avant tous les chapitres : la premiere carte de CETTE video, pas la premiere servie', () => {
    // An other video's card comes first in the list ; the fallback keeps to the video.
    const trois = [servie(X, AUTRE, 0), servie(A, VIDEO, 30_000), servie(B, VIDEO, 60_000)];
    expect(choisir(trois, ancre(10_000))).toEqual(lien(A));
  });

  it('une carte d une autre video ne gagne jamais, meme avec un debut plus proche de la minute', () => {
    // Without the filter by video, the other video's chapter (92 s) would win over 90 s.
    const melange = [servie(A, null, null), servie(B, AUTRE, 92_000), servie(C, VIDEO, 90_000)];
    expect(choisir(melange, ancre(95_000))).toEqual(lien(C));
  });

  it('aucune carte de la video de la question, ou pas de minute : la premiere servie', () => {
    const deux = [servie(A, AUTRE, 0), servie(B, null, null)];
    expect(choisir(deux, ancre(5000))).toEqual(lien(A));
    expect(choisir([servie(B, VIDEO, 0), servie(A, VIDEO, 60_000)], null)).toEqual(lien(B));
  });

  it('une carte sans debut connu ne gagne jamais sur une minute', () => {
    // `null <= minute` is true in JavaScript ; only the guard keeps the null card out.
    const deux = [servie(B, VIDEO, 60_000), servie(A, VIDEO, null)];
    expect(choisir(deux, ancre(30_000))).toEqual(lien(B));
  });

  it('une carte dont copy.ts n ecrit pas le titre : pas de lien, jamais une cle brute a l ecran', () => {
    expect(choisir([servie('carte-fictive-sans-titre', VIDEO, 0)], ancre(5000))).toBeNull();
  });

  it('la carte de la notion pas encore franchie : pas de lien, jamais « Relire » une carte non lue', () => {
    expect(choisir([servie(A, VIDEO, 0)], ancre(5000), faites())).toBeNull();
  });

  it('franchie, mais une carte avant elle reste a franchir : pas de lien (la page enverrait ailleurs)', () => {
    const deux = [servie(X, VIDEO, 0, [`${M}.autre-notion-fictive`]), servie(A, VIDEO, 60_000)];
    expect(choisir(deux, ancre(75_000), faites(A))).toBeNull();
    expect(choisir(deux, ancre(75_000), faites(X, A))).toEqual(lien(A));
  });

  it('la carte de la minute pas encore lue : celle qu il a lue et qui enseigne la notion', () => {
    const deux = [servie(A, VIDEO, 0), servie(B, VIDEO, 60_000)];
    expect(choisir(deux, ancre(75_000), faites(A))).toEqual(lien(A));
  });
});
