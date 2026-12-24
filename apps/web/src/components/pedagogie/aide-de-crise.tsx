'use client';

import { MessageSquare, Phone } from 'lucide-react';
import type { Ref } from 'react';

import { COPY } from '@/lib/pedagogie/copy';
import type { NiveauAlerte } from '@/lib/pedagogie/detection';
import { getCrisisResources, type CrisisResource } from '@/lib/safety/crisis-detection';

/** A French number read in pairs (09 72 39 40 50) ; a short number stays whole. */
function enPaires(numero: string): string {
  return numero.length > 4 ? (numero.match(/\d{1,2}/g) ?? [numero]).join(' ') : numero;
}

/**
 * The numbers of an immediate danger, as the public health site gives them (sante.fr): two
 * calls, and a text message for who cannot speak or hear. They live here, not in `lib/safety`, which the rest of the
 * app shares.
 */
const URGENCES = [
  { numero: '15', lien: 'tel:15', mot: 'carte.aide.urgence.15' },
  { numero: '112', lien: 'tel:112', mot: 'carte.aide.urgence.112' },
  { numero: '114', lien: 'sms:114', mot: 'carte.aide.urgence.114' },
] as const;

/**
 * The verb a screen reader hears before a row's own content. An `aria-label` would replace that content: a blind member
 * heard « Appeler SOS Amitié » and never its number nor its hours.
 */
function Verbe({ sms = false }: { sms?: boolean }) {
  return <span className="sr-only">{COPY[sms ? 'carte.aide.ecrire' : 'carte.aide.appeler']} </span>;
}

/**
 * The crisis help, one piece for every screen that takes a text (a free answer, the replay report): the listening lines
 * of `lib/safety`, then the emergency numbers. Nothing to show, nothing drawn. A screen that moves the
 * focus to it when it comes hands a ref.
 */
export function AideDeCrise({
  ressources,
  ref,
  rangee = false,
}: {
  ressources: readonly CrisisResource[];
  ref?: Ref<HTMLDivElement> | undefined;
  /**
   * A reload draws it again, so no net waits for it (`aideALEcran`): read by the server on a stored text (true), or
   * kept by the tab (`gardee`, which leaves as soon as a screen shows its own).
   */
  rangee?: boolean | 'gardee';
}) {
  if (ressources.length === 0) return null;
  return (
    <div
      ref={ref}
      tabIndex={ref ? -1 : undefined}
      className="fx-aide"
      data-rangee={rangee === 'gardee' ? rangee : rangee ? '' : undefined}
      role="status"
    >
      <p className="fx-aide-titre">{COPY['carte.aide.titre']}</p>
      <p className="fx-aide-texte">{COPY['carte.aide.texte']}</p>
      <ul className="fx-aide-liste">
        {ressources.map((r) => (
          <li key={r.phone}>
            <a className="fx-aide-appel" href={`tel:${r.phone}`}>
              <Phone aria-hidden="true" strokeWidth={1.75} />
              <span className="fx-aide-numero">
                <Verbe />
                {enPaires(r.phone)}
              </span>
              <span className="fx-aide-detail">
                {r.name === r.phone
                  ? r.description
                  : `${r.name}, ${r.description.charAt(0).toLowerCase()}${r.description.slice(1)}`}
                {`, ${r.hours}`}
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="fx-aide-titre">{COPY['carte.aide.urgence']}</p>
      {/* One row per number, like the listening lines: three targets side by side left 51 px to a word at 320 px, and a
          press could fall on a neighbour once the text is enlarged. */}
      <ul className="fx-aide-liste">
        {URGENCES.map((u) => {
          const sms = u.lien.startsWith('sms:');
          const Icone = sms ? MessageSquare : Phone;
          return (
            <li key={u.numero}>
              <a className="fx-aide-appel" href={u.lien}>
                <Icone aria-hidden="true" strokeWidth={1.75} />
                <span className="fx-aide-numero">
                  <Verbe sms={sms} />
                  {u.numero}
                </span>
                <span className="fx-aide-detail">{COPY[u.mot]}</span>
              </a>
            </li>
          );
        })}
      </ul>
      <p className="fx-aide-texte">{COPY['carte.aide.pays']}</p>
    </div>
  );
}

/** The same help over a stored text the screen shows again, by the level the server read on it ; no level, nothing. */
export function AideDuTexteRange({ niveau }: { niveau: NiveauAlerte | null | undefined }) {
  return <AideDeCrise ressources={getCrisisResources(niveau ?? 'none')} rangee />;
}

/** The help the tab kept through a reload (`brouillon-onglet.ts`), at the top of the page. */
export function AideGardee() {
  return <AideDeCrise ressources={getCrisisResources('high')} rangee="gardee" />;
}
