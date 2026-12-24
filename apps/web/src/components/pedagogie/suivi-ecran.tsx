'use client';

import { useEffect, useRef } from 'react';

import { marquerBlocs, poserSuiviLecture } from '@/components/pedagogie/carte/suivi-lecture';

/**
 * The test of a module, or a review, followed as a card is (`carte/suivi-lecture.ts`): opened then left, it leaves a
 * trace, where nothing said it before. One line inside the form of the screen, which it follows while it is there: the
 * form gone, its corrections are never measured. The blocks are its questions. The slice says how it ended: `envoyee`
 * whatever ends it during or after its send (the form gone, but also the page reloaded or hidden before the corrections
 * come), else the page left, hidden, or without a gesture. A send that is lost gives the causes back.
 * Without a key (he never accepted words that announce this measure) it renders nothing and listens to nothing.
 */
export function SuiviEcran({
  unitKey,
  envoyee,
}: {
  unitKey: string | undefined;
  /** His answers are leaving, or left: the form that disappears then was sent, not given up. */
  envoyee: boolean;
}) {
  const repere = useRef<HTMLSpanElement>(null);
  const partie = useRef(envoyee);
  useEffect(() => {
    partie.current = envoyee;
  }, [envoyee]);
  useEffect(() => {
    const corps = repere.current?.closest('form');
    if (!unitKey || !corps) return undefined;
    marquerBlocs(corps, 'fieldset');
    return poserSuiviLecture({ corps, unitKey, kind: 'ecran', envoyee: () => partie.current });
  }, [unitKey]);
  return unitKey ? <span ref={repere} hidden /> : null;
}
