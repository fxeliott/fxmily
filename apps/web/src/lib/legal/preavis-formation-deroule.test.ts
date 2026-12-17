import { describe, expect, it } from 'vitest';

import { PRIVACY_SECTION_9, PRIVACY_SECTION_9_DEROULE } from './preavis-formation';

/**
 * The line of the déroulé (how a member answers), its own constant in section 9 of the policy: its words are pinned
 * to the byte in `preavis-formation.test.tsx` (C1), its place here. The second e-mail that quoted it left with the
 * 14-day notice.
 */
describe('the line of the déroulé in the policy', () => {
  it('P2 the policy still lists the line in its first block', () => {
    // TEST-CORRIGE: the quote of the line in the second e-mail left with it; the place of the line stays.
    expect(PRIVACY_SECTION_9[0]?.items).toContain(PRIVACY_SECTION_9_DEROULE);
  });

  it('P2b the policy line still ends with « ; », so a change of the page shows here', () => {
    expect(PRIVACY_SECTION_9_DEROULE.endsWith(' ;')).toBe(true);
  });
});
