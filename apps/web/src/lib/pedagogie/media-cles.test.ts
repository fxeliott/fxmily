import { describe, expect, it } from 'vitest';

import { extensionMedia } from './media-cles';

/**
 * Suite v3, phase 05 : the closed grammar of a course image key. Fictive ids only (`1000000001`).
 */
describe('grammaire des cles media', () => {
  it('accepte les deux formes du depot de contenu', () => {
    expect(extensionMedia('captures/1000000001/1000000001_1.webp')).toBe('webp');
    expect(extensionMedia('captures/1000000001/1000000001_12.avif')).toBe('avif');
    expect(extensionMedia('plaques/prop-firms.webp')).toBe('webp');
    expect(extensionMedia('plaques/independance-education.avif')).toBe('avif');
  });

  it('refuse toute autre forme, meme proche', () => {
    for (const cle of [
      'captures/1000000001/1000000002_1.webp',
      'captures/1000000001/autre.webp',
      'captures/1000000001/1000000001_1.png',
      'captures/12345/12345_1.webp',
      'plaques/module-inconnu.webp',
      'plaques/prop-firms.webp.webp',
      '../plaques/prop-firms.webp',
      'plaques/../plaques/prop-firms.webp',
      '/plaques/prop-firms.webp',
      'plaques\\prop-firms.webp',
      'plaques/Prop-Firms.webp',
      'plaques/prop-firms%2ewebp',
      'plaques/prop-firms.webp\u0000',
      '',
    ])
      expect(extensionMedia(cle), cle).toBeNull();
  });
});
