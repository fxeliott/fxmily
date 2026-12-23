'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { db } from '@/lib/db';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { finDeLEpreuve, type FinDeLEpreuve } from '@/lib/pedagogie/epreuve/fin';
import { etapeFaite, ligneDeLActe, lireEtatDeLEpreuve } from '@/lib/pedagogie/epreuve/questions';
import {
  ActeSchema,
  jouer,
  passageNeuf,
  rejouer,
  type Chemin,
} from '@/lib/pedagogie/epreuve/regles';
import { vueDuPassage, type VueDuPassage } from '@/lib/pedagogie/epreuve/vue';
import { rangerGains } from '@/lib/pedagogie/maitrises-ecriture';
import { MODULES } from '@/lib/pedagogie/parcours';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

const ActeInput = z.strictObject({
  module: z.enum(MODULES),
  passage: z.number().int().min(0).max(999),
  /** How many acts his screen has seen: this one is written under that rank, or not at all. */
  rang: z.number().int().min(0).max(999),
  acte: ActeSchema,
});

export type ReponseDeLEpreuve =
  | {
      readonly ok: true;
      readonly vue: VueDuPassage;
      /** What the last candle went through ; empty when this request wrote nothing. */
      readonly chemin: Chemin;
      /** With the last act, and never before it. */
      readonly fin: FinDeLEpreuve | null;
    }
  | { readonly ok: false; readonly error: 'invalid_input' | 'step_closed' | 'unknown' };

/**
 * One act of the exam: written, then what it changes comes back, one candle at most. The acts are the state: the server plays
 * them again, judges whether this one may follow, and keeps it under a key made of its rank. An act of a page left behind (a
 * reload, a second tab, the button of the browser that goes back, a request sent again) finds its rank taken: nothing is
 * written, and the answer is the state as it is. Nothing on screen is read again by the page: nothing is revalidated before
 * the last act.
 *
 * No cap: the acts of a passage are bounded by its sixteen candles, each act making the price go on.
 */
export async function jouerEpreuveAction(input: unknown): Promise<ReponseDeLEpreuve> {
  const { userId } = await accesFormation();
  const p = ActeInput.safeParse(input);
  if (!p.success) return { ok: false, error: 'invalid_input' };
  const { module, passage, rang, acte } = p.data;
  try {
    const etat = await lireEtatDeLEpreuve(userId, module);
    if (!etat || etat.statut === 'questions') return { ok: false, error: 'step_closed' };
    const actes = etat.garde?.actes ?? [];
    if (etat.n === passage && actes.length === rang && etat.statut === 'en-cours') {
      const joue = rejouer(actes, etat.tirage)?.passage ?? passageNeuf();
      if (!jouer(joue, acte, etat.tirage)) return { ok: false, error: 'invalid_input' };
      // The last act and the step it does go together, in one write. Who had done the step before the exam existed keeps his.
      const derniere = joue.etape === 'fini' && joue.serie !== null;
      await db.learningEvent.createMany({
        data: [
          ligneDeLActe(etat, userId, module, rang, acte),
          ...(derniere ? [etapeFaite(userId, module)] : []),
        ],
        skipDuplicates: true,
      });
    }
    // Read again from the base: of two acts sent together under one rank, the one it kept is the one he sees.
    const apres = await lireEtatDeLEpreuve(userId, module);
    if (!apres?.garde) return { ok: false, error: 'unknown' };
    const { garde } = apres;
    const neuf = garde.n === passage && garde.actes.length === rang + 1;
    const chemin = neuf ? (rejouer(garde.actes, garde.tirage)?.chemin ?? []) : [];
    const vue = vueDuPassage(garde.passage, garde.tirage, garde.n, garde.actes.length);
    if (garde.passage.etape !== 'fini') return { ok: true, vue, chemin, fin: null };
    if (neuf) {
      try {
        await rangerGains(userId);
      } catch (err) {
        rapporterErreur('formation.gains', err);
      }
      revalidatePath('/formation', 'layout');
    }
    return {
      ok: true,
      vue,
      chemin,
      fin: await finDeLEpreuve(userId, module, apres.epreuve, garde),
    };
  } catch (err) {
    rapporterErreur('formation.epreuve', err);
    return { ok: false, error: 'unknown' };
  }
}
