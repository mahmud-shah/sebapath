import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import manifest from './manifest';

function pngSize(path: string) {
  const file = readFileSync(path);

  expect(file.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  );

  return `${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`;
}

describe('web app manifest', () => {
  it('describes an installable Bangla-first app', () => {
    expect(manifest()).toMatchObject({
      id: '/',
      name: 'সেবাপথ — Sebapath',
      short_name: 'সেবাপথ',
      lang: 'bn',
      dir: 'ltr',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#f6f8f7',
      theme_color: '#006a4e',
    });
    expect(manifest().description).toBeTruthy();
  });

  it('offers standard and maskable PNG icons', () => {
    expect(manifest().icons).toEqual([
      { src: '/icons/icon-192.png', sizes: '192x192', purpose: 'any', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', purpose: 'any', type: 'image/png' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        purpose: 'maskable',
        type: 'image/png',
      },
    ]);
  });

  it.each(manifest().icons ?? [])('ships $src at its declared size', (icon) => {
    expect(pngSize(join(process.cwd(), 'public', icon.src))).toBe(icon.sizes);
  });

  it('ships a 180 pixel home screen icon for iPhone', () => {
    expect(pngSize(join(process.cwd(), 'src/app/apple-icon.png'))).toBe('180x180');
  });
});
