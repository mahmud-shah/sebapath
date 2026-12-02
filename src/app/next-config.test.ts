import { describe, expect, it } from 'vitest';

import nextConfig from '../../next.config';

describe('next config', () => {
  it('stops browsers from caching the service worker script', async () => {
    expect(await nextConfig.headers?.()).toEqual([
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
    ]);
  });
});
