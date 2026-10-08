import { describe, expect, it } from 'vitest';
import { getResourceDisplayName } from '../utils/resourceName';

describe('getResourceDisplayName', () => {
  it('places the publisher before the question bank title', () => {
    expect(getResourceDisplayName({ publisher: 'Fenomen Yayınları', title: 'Fen Bilimleri Soru Bankası' }))
      .toBe('Fenomen Yayınları - Fen Bilimleri Soru Bankası');
  });

  it('omits an empty publisher or title without adding extra separators', () => {
    expect(getResourceDisplayName({ publisher: '  ', title: 'Fen Bilimleri' })).toBe('Fen Bilimleri');
    expect(getResourceDisplayName({ publisher: 'Fenomen', title: '  ' })).toBe('Fenomen');
    expect(getResourceDisplayName(undefined)).toBe('');
  });
});
