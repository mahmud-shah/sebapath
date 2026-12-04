// @vitest-environment jsdom

import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { offlineConfig } from '@/shared/config/offline';

import { OfflineSupport } from './OfflineSupport';

const route = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));

const origin = window.location.origin;

function stubWorker(options: { register?: () => Promise<unknown> } = {}) {
  const postMessage = vi.fn();
  const unregister = vi.fn(async () => true);
  let resolveReady: (value: unknown) => void = () => undefined;
  const ready = new Promise((resolve) => {
    resolveReady = resolve;
  });
  const container = {
    register: vi.fn(options.register ?? (async () => ({}))),
    getRegistrations: vi.fn(async () => [{ unregister }, { unregister }]),
    ready,
  };

  Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true });

  return {
    container,
    postMessage,
    unregister,
    becomeReady: async () => {
      await act(async () => resolveReady({ active: { postMessage } }));
    },
  };
}

describe('OfflineSupport', () => {
  beforeEach(() => {
    route.pathname = '/';
    vi.stubEnv('NODE_ENV', 'production');
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
      { name: `${origin}/_next/static/chunks/app.js` },
      { name: `${origin}/api/hospitals` },
      { name: 'https://fonts.example.invalid/font.woff2' },
    ] as PerformanceEntryList);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('registers the worker for the whole site without the HTTP cache', () => {
    const worker = stubWorker();

    render(<OfflineSupport />);

    expect(worker.container.register).toHaveBeenCalledExactlyOnceWith(
      offlineConfig.serviceWorkerPath,
      { scope: offlineConfig.serviceWorkerScope, updateViaCache: 'none' },
    );
  });

  it('reports the current page and its same-site files once the worker is ready', async () => {
    const worker = stubWorker();

    render(<OfflineSupport />);
    expect(worker.postMessage).not.toHaveBeenCalled();
    await worker.becomeReady();

    expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith({
      type: offlineConfig.saveMessageType,
      urls: [
        window.location.href,
        `${origin}/_next/static/chunks/app.js`,
        `${origin}/api/hospitals`,
      ],
    });
  });

  it('reports again after moving to another page', async () => {
    const worker = stubWorker();
    const view = render(<OfflineSupport />);
    await worker.becomeReady();

    route.pathname = '/plan';
    view.rerender(<OfflineSupport />);
    await act(async () => undefined);

    expect(worker.postMessage).toHaveBeenCalledTimes(2);
    expect(worker.container.register).toHaveBeenCalledTimes(1);
  });

  it('does not report while offline and reports once the connection returns', async () => {
    const worker = stubWorker();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    render(<OfflineSupport />);
    await worker.becomeReady();
    expect(worker.postMessage).not.toHaveBeenCalled();

    online.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await act(async () => undefined);

    expect(worker.postMessage).toHaveBeenCalledTimes(1);
  });

  it('does not report after closing before the worker is ready', async () => {
    const worker = stubWorker();
    const view = render(<OfflineSupport />);

    view.unmount();
    await worker.becomeReady();

    expect(worker.postMessage).not.toHaveBeenCalled();
  });

  it('ignores a failed registration', async () => {
    const worker = stubWorker({ register: async () => Promise.reject(new Error('Blocked')) });

    render(<OfflineSupport />);
    await act(async () => undefined);

    expect(worker.container.register).toHaveBeenCalledTimes(1);
  });

  it('removes existing workers in development and does not register or report', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const worker = stubWorker();

    render(<OfflineSupport />);
    await worker.becomeReady();

    expect(worker.unregister).toHaveBeenCalledTimes(2);
    expect(worker.container.register).not.toHaveBeenCalled();
    expect(worker.postMessage).not.toHaveBeenCalled();
  });

  it('does nothing in browsers without service workers', () => {
    expect('serviceWorker' in navigator).toBe(false);

    expect(() => render(<OfflineSupport />)).not.toThrow();
  });
});
