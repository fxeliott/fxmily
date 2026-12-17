import type { ItemBanque } from './banques';

/**
 * Whether a question can be asked without any image: it names none, or its author says its statement stands alone. PURE,
 * the one rule of what a test may miss without a fault of his: the page withholds the others while their image cannot be
 * drawn (images-questions.ts, `posable`), the action and the check at the end of a module then never ask for them.
 */
export function tientSansImage(q: Pick<ItemBanque, 'image' | 'imageFacultative'>): boolean {
  return q.image === undefined || q.imageFacultative === true;
}
