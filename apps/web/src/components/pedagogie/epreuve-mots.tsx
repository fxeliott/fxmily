'use client';

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

import type { Regie } from '@/components/pedagogie/scene/epreuve';
import { COPY, typographier, type CleCopy } from '@/lib/pedagogie/copy';
import type { Plan as PlanEcrit } from '@/lib/pedagogie/epreuve/regles';
import type { VueDeLInstant, VueDuMatin } from '@/lib/pedagogie/epreuve/vue';

/** The words of the exam, laid under its image: one screen, its title read first, its buttons always at the same place. */

/** A line of copy.ts with its blanks filled. */
export const remplir = (cle: CleCopy, mots: Readonly<Record<string, string | number>>): string =>
  Object.entries(mots).reduce<string>((t, [k, v]) => t.replaceAll(`{${k}}`, String(v)), COPY[cle]);
export const pourCent = (r: number): string => `${String(r).replace('.', ',')}\u00a0%`;

/** « **ceci** » stands out. */
export function useEcran(texte: string): ReactNode {
  return typographier(texte)
    .split('**')
    .map((m, i) => (i % 2 ? <strong key={i}>{m}</strong> : m));
}
export function Texte({ dit }: { dit: string }) {
  return <>{useEcran(dit)}</>;
}

const LETTRES = ['', 'moyen', 'fin'] as const;

/** `cle` names the screen: another one comes in, and is read from its title. `change`: the same one, of another height. */
export function Mots({
  cle,
  change = '',
  regie,
  children,
}: {
  cle: string;
  change?: string;
  regie: Regie | null;
  children: ReactNode;
}) {
  const boite = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const m = boite.current;
    if (!m) return undefined;
    const ajuster = () => {
      // The largest letters that hold: a button is never under the fold while smaller ones would show it.
      for (const t of LETTRES) {
        m.dataset['lettres'] = t;
        if (m.scrollHeight <= m.clientHeight + 1) break;
      }
      regie?.mesurer(700);
    };
    ajuster();
    const tailles = typeof ResizeObserver === 'function' ? new ResizeObserver(ajuster) : null;
    if (m.firstElementChild) tailles?.observe(m.firstElementChild);
    return () => tailles?.disconnect();
  }, [cle, change, regie]);
  const premiere = useRef(true);
  useEffect(() => {
    const titre = boite.current?.querySelector<HTMLElement>('[data-titre]');
    boite.current?.scrollTo?.(0, 0);
    if (premiere.current && cle === 'seuil') {
      premiere.current = false;
      return;
    }
    premiere.current = false;
    titre?.focus({ preventScroll: true });
  }, [cle]);
  return (
    <div ref={boite} className="fx-scene-mots fx-ep-mots">
      <section key={cle} className="fx-scene-moment" data-la="">
        {children}
      </section>
    </div>
  );
}

export function Ecran({
  sur,
  rappel,
  titre,
  premier = false,
  heure = false,
  dit,
  cote,
  tete,
  apres,
  children,
}: {
  sur?: string;
  rappel?: string;
  titre: string;
  premier?: boolean;
  heure?: boolean;
  dit?: CleCopy | { readonly texte: string };
  cote?: ReactNode;
  tete?: ReactNode;
  apres?: ReactNode;
  children: ReactNode;
}) {
  const Titre = premier ? 'h1' : 'h2';
  const mots = typographier(titre);
  return (
    <div className="fx-scene-dits">
      <div className="fx-scene-tete">
        {tete}
        {sur ? <p className="fx-scene-sur">{typographier(sur)}</p> : null}
        {rappel ? <p className="fx-scene-source fx-ep-rappel">{typographier(rappel)}</p> : null}
        <div className="fx-ep-entete">
          <Titre
            className="fx-scene-titre"
            data-titre=""
            data-heure={heure ? '' : undefined}
            tabIndex={-1}
            style={{ ['--long' as string]: Math.max(...mots.split(' ').map((m) => m.length)) }}
          >
            {mots}
          </Titre>
          {cote}
        </div>
      </div>
      <div className="fx-scene-suite">
        {dit ? (
          <p className="fx-scene-dit">
            <Texte dit={typeof dit === 'string' ? COPY[dit] : dit.texte} />
          </p>
        ) : null}
        {children}
        {apres}
      </div>
    </div>
  );
}

export function Actions({
  dit,
  pret,
  faire,
  autre,
}: {
  dit: string;
  pret: boolean;
  faire: () => void;
  autre?: { readonly dit: string; readonly faire: () => void };
}) {
  return (
    <div className="fx-scene-actions">
      <button type="button" className="fx-scene-principal" disabled={!pret} onClick={faire}>
        {dit}
      </button>
      {autre ? (
        <button type="button" className="fx-scene-plus" onClick={autre.faire}>
          {autre.dit}
        </button>
      ) : null}
    </div>
  );
}

export function Choix<T extends string>({
  options,
  choisir,
  pris,
  seul = false,
}: {
  options: readonly { readonly cle: T; readonly dit: string }[];
  choisir: (cle: T) => void;
  pris: string | null;
  seul?: boolean;
}) {
  return (
    <div className="fx-scene-choix" data-seul={seul ? '' : undefined}>
      {options.map((o) => (
        <button
          key={o.cle}
          type="button"
          aria-pressed={pris === o.cle}
          onClick={() => choisir(o.cle)}
        >
          {typographier(o.dit)}
        </button>
      ))}
    </div>
  );
}

/** His plan as he wrote it, in four lines. */
export function Plan({ plan: p, prix }: { plan: PlanEcrit; prix: number }) {
  const va = COPY[p.ligne > prix ? 'epreuve.monte' : 'epreuve.descend'];
  const agit = COPY[p.sens === 'achat' ? 'epreuve.j-achete' : 'epreuve.je-vends'];
  const lignes: readonly [CleCopy, string][] = [
    ['epreuve.plan.entre', remplir('epreuve.plan.entre.dit', { va, agit })],
    ['epreuve.plan.sort', COPY['epreuve.plan.sort.dit']],
    ['epreuve.plan.risque', remplir('epreuve.plan.risque.dit', { r: pourCent(p.risque) })],
    ['epreuve.plan.renonce', remplir('epreuve.plan.renonce.dit', { h: COPY[`epreuve.heure.${p.heure}`].toLowerCase() })], // prettier-ignore
  ];
  return (
    <dl className="fx-ep-plan">
      {lignes.map(([k, dit]) => (
        <div key={k}>
          <dt>{COPY[k]}</dt>
          <dd>{typographier(dit)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What stands on the image: the names, set by the scene in the margin no candle crosses. */
export function Etiquettes({
  matin,
  instant,
  children,
}: {
  matin?: VueDuMatin;
  instant?: VueDeLInstant;
  children?: ReactNode;
}) {
  const t = matin?.tours[0] ?? matin?.prise;
  return (
    <>
      <p className="fx-scene-source fx-ep-note">{typographier(COPY['epreuve.note'])}</p>
      <div className="fx-scene-surface fx-ep-surface">
        {matin ? (
          <>
            <Nom nom="ligne" dit={COPY['epreuve.nom.ligne']} bleu />
            <Nom nom="stop" dit={COPY['epreuve.nom.stop']} />
            {t ? <Nom nom="entree" dit={COPY[`epreuve.nom.${t.sens}`]} /> : null}
            {matin.plan ? (
              <span className="fx-ep-nom fx-ep-heure" data-nom="heure" aria-hidden="true">
                {COPY[`epreuve.heure.${matin.plan.heure}`]}
              </span>
            ) : null}
          </>
        ) : null}
        {instant ? (
          <>
            <Nom nom="ligne" dit={COPY['epreuve.nom.sa-ligne']} bleu />
            <Nom nom="stop" dit={COPY['epreuve.nom.son-stop']} />
            <Nom
              nom="entree"
              dit={
                COPY[instant.sens === 'achat' ? 'epreuve.nom.son-achat' : 'epreuve.nom.sa-vente']
              }
            />{' '}
            {/* prettier-ignore */}
          </>
        ) : null}
        {children}
      </div>
    </>
  );
}
function Nom({ nom, dit, bleu = false }: { nom: string; dit: string; bleu?: boolean }) {
  return (
    <span className="fx-ep-nom" data-nom={nom} data-bleu={bleu ? '' : undefined}>
      <span>{dit}</span>
    </span>
  );
}
