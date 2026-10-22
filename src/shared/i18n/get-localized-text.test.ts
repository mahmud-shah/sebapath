import { describe, expect, it } from 'vitest';

import { getLocalizedText } from './get-localized-text';

describe('getLocalizedText', () => {
  it('prefers Bangla when selected', () => {
    expect(getLocalizedText('রুমের নির্দেশনা', 'Room directions', 'bn')).toEqual({
      text: 'রুমের নির্দেশনা',
      lang: 'bn',
    });
  });

  it('prefers English when selected', () => {
    expect(getLocalizedText('রুমের নির্দেশনা', 'Room directions', 'en')).toEqual({
      text: 'Room directions',
      lang: 'en',
    });
  });

  it('identifies an English fallback correctly', () => {
    expect(getLocalizedText(null, 'Room directions', 'bn')).toEqual({
      text: 'Room directions',
      lang: 'en',
    });
  });

  it('identifies a Bangla fallback correctly', () => {
    expect(getLocalizedText('রুমের নির্দেশনা', null, 'en')).toEqual({
      text: 'রুমের নির্দেশনা',
      lang: 'bn',
    });
  });

  it('treats whitespace-only translations as missing', () => {
    expect(getLocalizedText('   ', '  Room directions  ', 'bn')).toEqual({
      text: 'Room directions',
      lang: 'en',
    });
  });

  it('returns null when both translations are missing', () => {
    expect(getLocalizedText(null, '   ', 'bn')).toBeNull();
  });

  it('preserves Bangla text and direction arrows', () => {
    const directions = 'গেট ২ → বিল্ডিং বি → রুম ৩১২';

    expect(getLocalizedText(directions, null, 'bn')).toEqual({
      text: directions,
      lang: 'bn',
    });
  });
});
