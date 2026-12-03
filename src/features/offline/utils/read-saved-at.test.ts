import { afterEach, describe, expect, it, vi } from 'vitest';

import { offlineConfig } from '@/shared/config/offline';

import { readSavedAt } from './read-saved-at';

const page = 'https://sebapath.test/plan';

function stubCaches(match: (key: string, options: unknown) => Promise<Response | undefined>) {
  const mock = vi.fn(match);
  vi.stubGlobal('caches', { match: mock });
  return mock;
}

describe('readSavedAt', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads the saved time of a page', async () => {
    const match = stubCaches(
      async () =>
        new Response('', {
          headers: { [offlineConfig.savedAtHeader]: '2026-12-03T00:00:00.000Z' },
        }),
    );

    await expect(readSavedAt(page)).resolves.toBe('2026-12-03T00:00:00.000Z');
    expect(match).toHaveBeenCalledWith(page, { ignoreVary: true });
  });

  it.each([
    { name: 'the page is not saved', response: undefined },
    { name: 'the copy has no time', response: new Response('') },
    {
      name: 'the time is invalid',
      response: new Response('', { headers: { [offlineConfig.savedAtHeader]: 'yesterday' } }),
    },
  ])('returns nothing when $name', async ({ response }) => {
    stubCaches(async () => response);

    await expect(readSavedAt(page)).resolves.toBeNull();
  });

  it('returns nothing when storage cannot be read', async () => {
    stubCaches(async () => {
      throw new DOMException('Blocked', 'SecurityError');
    });

    await expect(readSavedAt(page)).resolves.toBeNull();
  });
});
