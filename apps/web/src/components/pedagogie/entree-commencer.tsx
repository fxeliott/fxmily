'use client';

import { ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';

import { themeVu } from '@/components/pedagogie/image-du-theme';
import { armerFilet } from '@/components/pedagogie/filet-ecran';
import { pagePerimee, RechargerLaPage } from '@/components/pedagogie/page-perimee';
import { attendreLEcran } from '@/components/pedagogie/reprise-morceau';

import { commencerFormationAction } from '@/app/(pedagogie)/formation/actions';
import { COPY } from '@/lib/pedagogie/copy';

/** The event of the entry, built at the first try and kept from one try to the next until a success. */
type EvenementEntree = {
  readonly kind: 'unite_deverrouillee';
  readonly eventKey: string;
  readonly occurredAt: string;
  readonly unitKey: string;
  readonly payload: { readonly source: 'premiere-visite' };
};

/**
 * React waits 500 ms at most for the images of a view transition: « Commencer » never waits longer for the
 * decode of the plate (a slow network used to hold the gesture on « Un instant » without limit).
 */
export const ATTENTE_DECODAGE_MS = 500;

/**
 * The safety net: after a successful action, the next screen has this long to come,
 * counted from the action's answer ; past it, one reload, and the server renders the step reached (filet-ecran.ts: never
 * once the entry is gone ; offline at that moment, the reload waits for the network). The screens measured
 * came 1 to 2 s after the press in WebKit under load, 5 s for the first film of a cold server: those
 * figures count from the press, the delay counts from the answer, so it leaves more margin than they show.
 */
export const ATTENTE_ECRAN_MS = 8_000;

/** What the entry holds while it waits for the next screen: the end of the wait, what cancels the safety net. */
type Garde = { fin: (() => void) | null; filet: (() => void) | undefined };

/**
 * « Commencer » on the entry screen (its one writer is `commencerFormationAction`):
 * the gesture records the entry seen, then the page re-renders past the entry. The event is built
 * here because its two fields the server must not invent come from the gesture itself: its idempotency
 * key and the client clock (`occurredAt`, untrusted, never used as the server time).
 *
 * The announcement zone is there from the first render, empty,
 * so a screen reader announces the failure when it comes ; a rejected network call is caught (the
 * failure said, the button given back) ; a new try sends the same event, same key, until a success, so
 * a retry after a lost answer stays one write (the server dedupes on the key).
 *
 * The press starts decoding the image of the plate that travels, and the action waits for it
 * (`decoderLaPlaque`), 500 ms at most, so the plate travels from its first frame. Since style A the entry
 * poses no plate (guarded in avant-de-commencer/page.test.tsx): there the decode finds no image and resolves at once.
 *
 * The gesture is a form submission, so a press made before hydration is kept and played once
 * the page is hydrated.
 *
 * While it sends, the button is busy, never disabled (`aria-disabled`, a second press refused
 * here): a disabled button drops the focus to the page in some engines, so after a failure the focus was lost.
 *
 * The form's own transition keeps the button busy (useFormStatus) until the action ends ; the refresh
 * kept (below) is called inside that action, after its answer, and asks for the next screen once more.
 *
 * The action already revalidates /formation, so router.refresh() asks for the same screen again ; kept
 * called straight in the form action (it used to run in a second transition nested in the action).
 * Hung 8 s on "Un instant": with useTransition inside the form action and a refresh,
 * 0 in 28 Chromium films ; with a plain action, without refresh 2 in 28 and 1 in 1, with refresh 1 in 5 (a second run,
 * 1 in 7 of its ordinary films) ; WebKit 0 in 48 with and 0 in 48 without. Two changes at once, few films:
 * cause unknown, the refresh is not shown to help. The safety net bounds the hang to one reload 8 s after the
 * action's answer, or at the network's return when it was offline then.
 */
export function EntreeCommencer({ cle }: { cle: string }) {
  const router = useRouter();
  const [echec, setEchec] = useState<'aucun' | 'perdu' | 'perime'>('aucun');
  const envoi = useRef<EvenementEntree | null>(null);
  const decodage = useRef<Promise<void> | null>(null);
  const occupe = useRef(false);
  const garde = useRef<Garde>({ fin: null, filet: undefined });
  const la = useRef(false);
  // The entry leaves the page when the next screen comes: the wait ends and the safety net is not needed.
  useEffect(() => {
    const g = garde.current;
    la.current = true;
    return () => {
      la.current = false;
      g.filet?.();
      g.fin?.();
    };
  }, []);
  // The press is a form submission: a press made before hydration is kept by React and played
  // once the page is hydrated (React 19 replays a form action, never a click: a press
  // right after the load event, did nothing in 60 s). The form action's transition keeps the button busy
  // (useFormStatus) until it ends ; the next screen comes with the action's answer, and the refresh asks for it again.
  const commencer = async () => {
    // One send at a time: a press while it sends is refused, the button keeps its focus.
    if (occupe.current) return;
    occupe.current = true;
    // While it waits, a lost file of the build is one this screen awaits (reprise-morceau.tsx).
    garde.current.fin ??= attendreLEcran();
    setEchec('aucun');
    let perime = false;
    envoi.current ??= {
      kind: 'unite_deverrouillee',
      eventKey: crypto.randomUUID(),
      occurredAt: new Date().toISOString(),
      unitKey: cle,
      payload: { source: 'premiere-visite' },
    };
    // A keyboard press has no pointerdown: the decode then starts here. Never more than 500 ms.
    await auPlus((decodage.current ??= decoderLaPlaque()), ATTENTE_DECODAGE_MS);
    const reussi = await commencerFormationAction({ evenement: envoi.current }).then(
      (r) => r.ok,
      (err: unknown) => {
        perime = pagePerimee(err);
        return false;
      },
    );
    // After a success the page leaves the entry: the button stays refused until then.
    if (reussi) {
      envoi.current = null;
      // The refresh is kept (see above), the safety net stays behind it.
      router.refresh();
      // One reload per success, never a loop: another one needs a new press and a new success ; never once the entry is
      // gone (filet-ecran.ts).
      garde.current.filet = armerFilet(() => la.current, ATTENTE_ECRAN_MS);
      return;
    }
    garde.current.fin?.();
    garde.current.fin = null;
    setEchec(perime ? 'perime' : 'perdu');
    occupe.current = false;
  };
  // A function action is inert before hydration (React renders it as a
  // `javascript:` address and replays the press once hydrated) ; a page that never hydrates kept « Commencer » dead for
  // ever. `data-fx-garde` hands this form to the inline recovery of the layout, the button marks it alive.
  return (
    <form className="fx-action" action={commencer} data-fx-garde="">
      <BoutonCommencer
        onPointerDown={() => {
          decodage.current ??= decoderLaPlaque();
        }}
      />
      <p role="status" className="fx-statut">
        {echec === 'aucun'
          ? null
          : COPY[echec === 'perime' ? 'carte.erreur.invalide' : 'entree.echec']}
      </p>
      {echec === 'perime' ? <RechargerLaPage /> : null}
    </form>
  );
}

/** The button of the form: busy while the form's action runs (React's own status of the form). */
function BoutonCommencer({ onPointerDown }: { onPointerDown: () => void }) {
  const { pending } = useFormStatus();
  const ref = useRef<HTMLButtonElement>(null);
  // Mounted means hydrated (or rendered by the client): the inline recovery leaves this form, and its notice goes.
  useEffect(() => {
    ref.current?.form?.setAttribute('data-fx-pret', '');
    document.querySelectorAll('.fx-reprise-avis').forEach((avis) => avis.remove());
  }, []);
  return (
    <button
      ref={ref}
      type="submit"
      className="fx-btn"
      aria-disabled={pending || undefined}
      aria-busy={pending || undefined}
      onPointerDown={onPointerDown}
    >
      {pending ? COPY['entree.envoi'] : COPY['entree.commencer']}
      <ArrowRight aria-hidden />
    </button>
  );
}

/** The promise, or the end of the wait if it comes first ; the timer never outlives the promise. */
function auPlus(promesse: Promise<void>, ms: number): Promise<void> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<void>((fin) => {
    minuterie = setTimeout(fin, ms);
  });
  return Promise.race([promesse, limite]).finally(() => clearTimeout(minuterie));
}

/**
 * The image of the plate that travels, decoded before the action (React waits 500 ms at most for the images
 * of a view transition). Started at the press, awaited before the action, 500 ms at most (`auPlus`): a missing image,
 * a failed decode or a slow network never holds « Commencer » back.
 *
 * Since style A the entry renders no `.fx-pile-devant`: this finds nothing there and resolves at once, a
 * branch kept until the lot that removes the pile (`PileDesPlaques`, plaques.tsx) removes it with its tests.
 */
function decoderLaPlaque(): Promise<void> {
  // The image of the theme shown, read now (after a switch of theme without a render, its
  // loading attribute still names the old one) ; the other theme's, without a box, is never fetched, and decoding it
  // held the press the whole 500 ms.
  const img = document.querySelector<HTMLImageElement>('.fx-pile-devant img.fx-illu-' + themeVu());
  if (!img || typeof img.decode !== 'function') return Promise.resolve();
  return img.decode().catch(() => undefined);
}
