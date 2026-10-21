import { describe, expect, it } from 'vitest';

import { readLimitedJson } from './read-limited-json';

const endpoint = 'http://localhost/api/report-test';

const jsonHeaders = {
  'Content-Type': 'application/json',
};

describe('readLimitedJson', () => {
  it('reads a valid JSON object', async () => {
    const request = new Request(endpoint, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ category: 'overcharging' }),
    });

    await expect(readLimitedJson(request, 1_024)).resolves.toEqual({
      category: 'overcharging',
    });
  });

  it('accepts Bangla JSON at its exact UTF-8 byte limit', async () => {
    const body = JSON.stringify({ text: 'বাংলা' });
    const byteLength = new TextEncoder().encode(body).byteLength;

    const request = new Request(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
      body,
    });

    await expect(readLimitedJson(request, byteLength)).resolves.toEqual({
      text: 'বাংলা',
    });
  });

  it('rejects an oversized ASCII body', async () => {
    const request = new Request(endpoint, {
      method: 'POST',
      headers: jsonHeaders,
      body: '{"a":1}',
    });

    await expect(readLimitedJson(request, 6)).rejects.toMatchObject({
      code: 'BODY_TOO_LARGE',
      status: 413,
    });
  });

  it('counts UTF-8 bytes rather than JavaScript string length', async () => {
    const request = new Request(endpoint, {
      method: 'POST',
      headers: jsonHeaders,
      body: '"অ"',
    });

    await expect(readLimitedJson(request, 4)).rejects.toMatchObject({
      code: 'BODY_TOO_LARGE',
      status: 413,
    });
  });

  it('rejects malformed JSON', async () => {
    const request = new Request(endpoint, {
      method: 'POST',
      headers: jsonHeaders,
      body: '{',
    });

    await expect(readLimitedJson(request, 1_024)).rejects.toMatchObject({
      code: 'INVALID_JSON',
      status: 400,
    });
  });

  it.each(['text/plain', 'application/x-www-form-urlencoded', ''])(
    'rejects an unsupported content type: "%s"',
    async (contentType) => {
      const request = new Request(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': contentType,
        },
        body: '{}',
      });

      await expect(readLimitedJson(request, 1_024)).rejects.toMatchObject({
        code: 'UNSUPPORTED_MEDIA_TYPE',
        status: 415,
      });
    },
  );

  it('rejects a missing body', async () => {
    const request = new Request(endpoint, {
      method: 'POST',
      headers: jsonHeaders,
    });

    await expect(readLimitedJson(request, 1_024)).rejects.toMatchObject({
      code: 'INVALID_JSON',
      status: 400,
    });
  });

  it('rejects invalid UTF-8 bytes', async () => {
    const request = new Request(endpoint, {
      method: 'POST',
      headers: jsonHeaders,
      body: new Uint8Array([0xc3, 0x28]),
    });

    await expect(readLimitedJson(request, 1_024)).rejects.toMatchObject({
      code: 'INVALID_JSON',
      status: 400,
    });
  });
});
