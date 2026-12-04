// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';

import { offlineConfig } from '@/shared/config/offline';

import { readServedCopy } from './read-served-copy';

const SAVED = '2026-12-03T00:30:00.000Z';

function stubController(reply?: (port: MessagePort) => void) {
  const postMessage = vi.fn((_message: unknown, transfer: MessagePort[]) => {
    const port = transfer[0];

    if (reply && port) {
      reply(port);
    }
  });

  Object.defineProperty(navigator, 'serviceWorker', {
    value: { controller: { postMessage } },
    configurable: true,
  });

  return postMessage;
}

describe('readServedCopy', () => {
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('asks the worker whether this page was a saved copy', async () => {
    const postMessage = stubController((port) => port.postMessage({ savedAt: SAVED }));

    await expect(readServedCopy()).resolves.toBe(SAVED);
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(
      { type: offlineConfig.savedCopyMessageType },
      [expect.any(MessagePort)],
    );
  });

  it.each([
    { name: 'no saved copy', data: { savedAt: null } },
    { name: 'an invalid time', data: { savedAt: 'yesterday' } },
    { name: 'a number', data: { savedAt: 1 } },
    { name: 'an unexpected reply', data: 'saved' },
    { name: 'an empty reply', data: null },
  ])('answers null for $name', async ({ data }) => {
    stubController((port) => port.postMessage(data));

    await expect(readServedCopy()).resolves.toBeNull();
  });

  it('answers null when the page is not controlled by the worker', async () => {
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { controller: null },
      configurable: true,
    });

    await expect(readServedCopy()).resolves.toBeNull();
  });

  it('answers null in browsers without service workers', async () => {
    await expect(readServedCopy()).resolves.toBeNull();
  });

  it('stops waiting when the worker does not reply', async () => {
    vi.useFakeTimers();
    stubController();

    const result = readServedCopy();
    await vi.advanceTimersByTimeAsync(offlineConfig.savedCopyReplyMs - 1);
    let settled = false;
    void result.then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);

    await expect(result).resolves.toBeNull();
  });
});
