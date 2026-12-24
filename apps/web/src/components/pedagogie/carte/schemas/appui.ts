import { useCallback, useRef } from 'react';

/** A second press in the same instant never skips an answer he has not read. */
export const GARDE_MS = 450;

/**
 * The presses of an exercise whose button changes under his finger (dire-non, coup-d-oeil, trier, pose-ta-zone,
 * compare-les-poussees): `aussitot` says this press comes too soon after the one before, and then nothing happens ;
 * `marquer` counts a gesture that answers, so the button that comes is guarded from it ; `apresGeste` is set by either, so
 * the focus follows what he did and never moves at load.
 */
export function useAppui() {
  const dernier = useRef(-Infinity);
  const apresGeste = useRef(false);
  const marquer = useCallback(() => {
    dernier.current = performance.now();
    apresGeste.current = true;
  }, []);
  const aussitot = useCallback(() => {
    if (performance.now() - dernier.current < GARDE_MS) return true;
    marquer();
    return false;
  }, [marquer]);
  return { aussitot, marquer, apresGeste };
}
