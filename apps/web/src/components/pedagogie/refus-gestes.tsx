'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { annulerRefusAction, noterRefusAction } from '@/app/(pedagogie)/formation/refus-actions';
import { useAfterHydration } from '@/lib/hooks';
import { COPY } from '@/lib/pedagogie/copy';
import {
  A_APPROUVER as MOTS,
  PAIRES,
  PORTES,
  type Paire,
  type Porte,
  type Refus,
} from '@/lib/pedagogie/refus-mots';

import { pagePerimee, RechargerLaPage } from './page-perimee';

/** How long « Annuler » stays: time to read what was noted and to see a slip of the thumb. */
const ANNULER_MS = 10_000;

/**
 * The pair, his last one already there, then the nine gates: touching a gate notes the refusal, there is no other step.
 * The first time no pair is guessed for him. « Annuler » takes back the one just noted, whatever the list says since.
 */
export function NoterUnRefus({ recentes }: { recentes: readonly Paire[] }) {
  const pret = useAfterHydration();
  const [paire, setPaire] = useState<Paire | ''>(recentes[0] ?? '');
  const [envoi, setEnvoi] = useState(false);
  /** Read at once: two touches in one instant both see the state of the screen before the first. */
  const enVol = useRef(false);
  const [dit, setDit] = useState('');
  const [perimee, setPerimee] = useState(false);
  const [note, setNote] = useState<(Refus & { readonly jour: string }) | null>(null);
  const liste = useRef<HTMLSelectElement>(null);
  const etat = useRef<HTMLParagraphElement>(null);
  const annuler = useRef<HTMLButtonElement>(null);

  /** « Annuler » leaves: the focus it held goes to what is said, never to the top of the page. */
  const retirerAnnuler = useCallback(() => {
    if (annuler.current && annuler.current === document.activeElement)
      etat.current?.focus({ preventScroll: true });
    setNote(null);
  }, []);
  useEffect(() => {
    if (!note) return;
    const fin = setTimeout(retirerAnnuler, ANNULER_MS);
    return () => clearTimeout(fin);
  }, [note, retirerAnnuler]);

  /** One send at a time ; what fails is said, and nothing on the screen pretends it went. */
  const envoyer = async (geste: () => Promise<boolean>) => {
    if (enVol.current) return;
    enVol.current = true;
    setEnvoi(true);
    try {
      if (!(await geste())) setDit(COPY['seance.erreur']);
    } catch (err) {
      setPerimee(pagePerimee(err));
      setDit(COPY[pagePerimee(err) ? 'carte.erreur.invalide' : 'seance.erreur']);
    } finally {
      enVol.current = false;
      setEnvoi(false);
    }
  };
  const toucher = (porte: Porte) => {
    if (paire === '') {
      setDit(MOTS['paire.d-abord']);
      liste.current?.focus();
      return;
    }
    if (note?.paire === paire && note.porte === porte) return;
    void envoyer(async () => {
      const r = await noterRefusAction({ paire, porte });
      if (!r.ok) return false;
      setNote(r.neuf ? { paire, porte, jour: r.jour } : null);
      setDit(
        MOTS[r.neuf ? 'note' : 'deja'].replace('{paire}', paire).replace('{porte}', PORTES[porte]),
      );
      return true;
    });
  };
  const reprendre = (refus: Refus & { readonly jour: string }) =>
    void envoyer(async () => {
      if (!(await annulerRefusAction(refus)).ok) return false;
      retirerAnnuler();
      setDit(MOTS.annule);
      return true;
    });

  return (
    <>
      <label className="fx-refus-paire">
        <span>{MOTS.paire}</span>
        <select
          ref={liste}
          className="fx-refus-liste"
          value={paire}
          disabled={!pret}
          onChange={(e) => setPaire(e.target.value as Paire)}
        >
          {paire === '' ? (
            <option value="" disabled>
              {MOTS['paire.choisir']}
            </option>
          ) : null}
          {[...new Set([...recentes, ...PAIRES])].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <div role="group" aria-labelledby="refus-aide" className="fx-refus-portes">
        {(Object.keys(PORTES) as Porte[]).map((porte) => (
          <button
            key={porte}
            type="button"
            className="fx-carte-bouton"
            disabled={!pret}
            aria-disabled={envoi ? 'true' : undefined}
            onClick={() => toucher(porte)}
          >
            {PORTES[porte]}
          </button>
        ))}
      </div>
      <div className="fx-refus-suite">
        <p ref={etat} tabIndex={-1} role="status">
          {dit}
        </p>
        {perimee ? (
          <RechargerLaPage calme />
        ) : note ? (
          <button
            ref={annuler}
            type="button"
            className="fx-carte-bouton"
            aria-disabled={envoi ? 'true' : undefined}
            onClick={() => reprendre(note)}
          >
            {MOTS.annuler}
          </button>
        ) : null}
      </div>
    </>
  );
}
