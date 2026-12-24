'use client';

import {
  createContext,
  useActionState,
  useContext,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { Btn } from '@/components/ui/btn';

import { repondreAction, type EtatRepondre } from './actions';

const ERREURS: Record<Extract<EtatRepondre, { ok: false }>['error'], string> = {
  refuse: 'Ta session a expiré. Copie ton texte, puis reconnecte-toi.',
  vide: 'Écris ta réponse avant d’envoyer.',
  'trop-long': 'Ta réponse est trop longue.',
  absente: 'Cette réponse n’existe plus : le membre l’a fait effacer, ou son compte est supprimé.',
  inconnue: 'Rien n’est parti. Ton texte est toujours là, réessaie.',
};

const DirePartie = createContext<(membre: string) => void>(() => undefined);

/**
 * The page, and the line that says an answer left. The field cannot say it: once answered, its request leaves the queue
 * and takes it away. Held at the bottom of the screen, so he reads it wherever he was in the queue.
 */
export function PageQuiConfirme({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const [parties, setParties] = useState<{ n: number; membre: string } | null>(null);
  const dire = useMemo(
    () => (membre: string) => setParties((avant) => ({ n: (avant?.n ?? 0) + 1, membre })),
    [],
  );
  return (
    <DirePartie value={dire}>
      <main className={className}>
        {children}
        <div
          role="status"
          className={
            parties
              ? 't-body rounded-control sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom)+16px)] z-10 w-fit self-center border border-[var(--b-strong)] bg-[var(--bg-3)] px-4 py-2.5 [overflow-wrap:anywhere] text-[var(--t-1)] lg:bottom-4'
              : 'sr-only'
          }
        >
          {/* A new line each time: two answers to the same member are said twice. */}
          {parties ? <p key={parties.n}>{`Envoyé à ${parties.membre}.`}</p> : null}
        </div>
      </main>
    </DirePartie>
  );
}

/** The owner's field under one answer. His text stays in the field when nothing left. */
export function RepondreForm({
  id,
  cle,
  membre,
  max,
  mot = '',
}: {
  id: string;
  /** The key of this send, made by the server with the page: received twice, it is kept once. */
  cle: string;
  membre: string;
  max: number;
  /** His last words when he corrects them. */
  mot?: string;
}) {
  const [texte, setTexte] = useState(mot);
  const direPartie = useContext(DirePartie);
  const [etat, envoyer, enCours] = useActionState(
    async (avant: EtatRepondre | null, donnees: FormData) => {
      const rendu = await repondreAction(avant, donnees);
      if (rendu.ok) direPartie(membre);
      return rendu;
    },
    null,
  );
  const champ = useId();
  return (
    <form action={envoyer} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="cle" value={cle} />
      <label htmlFor={champ} className="t-cap text-[var(--t-2)]">
        {mot ? 'Corriger ta réponse' : 'Ta réponse'}
        <span className="sr-only"> à {membre}</span>
      </label>
      <textarea
        id={champ}
        name="texte"
        rows={4}
        maxLength={max}
        value={texte}
        onChange={(e) => setTexte(e.target.value)}
        className="rounded-card w-full resize-y border border-[var(--b-default)] bg-[var(--bg)] px-3 py-2.5 font-sans text-[16px] leading-relaxed text-[var(--t-1)] focus-visible:border-[var(--acc)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--acc)]"
      />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <p role="status" className="t-cap text-[var(--bad)]">
          {etat && !etat.ok && !enCours ? ERREURS[etat.error] : null}
        </p>
        <Btn
          type="submit"
          kind="primary"
          size="m"
          loading={enCours}
          disabled={enCours || texte.trim() === '' || texte.trim() === mot}
        >
          {mot ? 'Corriger' : 'Envoyer'}
        </Btn>
      </div>
    </form>
  );
}
