import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { offlineConfig } from '@/shared/config/offline';

const ORIGIN = 'https://sebapath.test';
const SCRIPT = readFileSync(join(process.cwd(), 'public', offlineConfig.serviceWorkerPath), 'utf8');
const NOW = new Date('2026-12-03T06:00:00.000Z');

const HOSPITAL_PAGE = `${ORIGIN}/hospitals/a0000000-0000-4000-8000-000000000001/tests`;
const TEST_PAGE = `${HOSPITAL_PAGE}/b0000000-0000-4000-8000-000000000001`;
const HOSPITALS_DATA = `${ORIGIN}/api/hospitals`;
const TEST_DATA = `${ORIGIN}/api/hospitals/a0000000-0000-4000-8000-000000000001/tests/b0000000-0000-4000-8000-000000000001`;
const SCRIPT_FILE = `${ORIGIN}/_next/static/chunks/app-1a2b.js`;
const STYLE_FILE = `${ORIGIN}/_next/static/css/app-3c4d.css`;
const OFFLINE_PAGE = `${ORIGIN}${offlineConfig.offlinePath}`;

type Handler = (event: Record<string, unknown>) => void;
type Route = () => Response;

function absolute(input: string | Request | { url: string }): string {
  return new URL(typeof input === 'string' ? input : input.url, ORIGIN).href;
}

class FakeCache {
  readonly entries = new Map<string, Response>();
  failPuts = false;

  constructor(private readonly load: (url: string) => Promise<Response>) {}

  async put(key: string | Request, response: Response) {
    if (this.failPuts) {
      throw new DOMException('Full', 'QuotaExceededError');
    }

    const url = absolute(key);
    this.entries.delete(url);
    this.entries.set(url, response);
  }

  async match(key: string | Request) {
    return this.entries.get(absolute(key))?.clone();
  }

  async keys() {
    return [...this.entries.keys()].map((url) => new Request(url));
  }

  async delete(key: string | Request) {
    return this.entries.delete(absolute(key));
  }

  async addAll(urls: string[]) {
    for (const url of urls) {
      const response = await this.load(absolute(url));

      if (!response.ok) {
        throw new TypeError('Request failed');
      }

      await this.put(url, response);
    }
  }
}

function html(body = '<html></html>', init: ResponseInit = {}) {
  return new Response(body, {
    status: 200,
    ...init,
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...init.headers },
  });
}

function json(body: unknown = { data: [] }, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
  });
}

function script() {
  return new Response('console.log(1)', {
    headers: { 'Content-Type': 'application/javascript' },
  });
}

function setup() {
  const routes = new Map<string, Route>();
  const handlers = new Map<string, Handler>();
  const stores = new Map<string, FakeCache>();
  let offline = false;

  const network = vi.fn(async (input: string | { url: string }) => {
    const url = absolute(input);

    if (offline) {
      throw new TypeError('Failed to fetch');
    }

    return routes.get(url)?.() ?? new Response('Not found', { status: 404 });
  });

  const caches = {
    async open(name: string) {
      let cache = stores.get(name);

      if (!cache) {
        cache = new FakeCache((url) => network(url));
        stores.set(name, cache);
      }

      return cache;
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name: string) {
      return stores.delete(name);
    },
    async match(key: string) {
      for (const cache of stores.values()) {
        const found = await cache.match(key);

        if (found) {
          return found;
        }
      }

      return undefined;
    },
  };

  const self = {
    location: new URL(`${ORIGIN}${offlineConfig.serviceWorkerPath}`),
    addEventListener: (type: string, handler: Handler) => handlers.set(type, handler),
    skipWaiting: vi.fn(async () => undefined),
    clients: { claim: vi.fn(async () => undefined) },
  };

  vm.runInNewContext(SCRIPT, {
    self,
    caches,
    fetch: network,
    Request,
    Response,
    Headers,
    URL,
    Date,
    DOMException,
  });

  function store(part: string) {
    return [...stores.entries()].find(([name]) => name.includes(`-${part}-`))?.[1];
  }

  async function lifecycle(type: 'install' | 'activate') {
    const waits: Promise<unknown>[] = [];
    handlers.get(type)?.({ waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
    await Promise.all(waits);
  }

  async function request(
    url: string,
    options: {
      mode?: string;
      method?: string;
      headers?: Record<string, string>;
      clientId?: string;
    } = {},
  ) {
    const waits: Promise<unknown>[] = [];
    let response: Promise<Response> | undefined;

    handlers.get('fetch')?.({
      request: {
        url: absolute(url),
        method: options.method ?? 'GET',
        mode: options.mode ?? 'cors',
        headers: new Headers(options.headers),
      },
      resultingClientId: options.clientId ?? '',
      respondWith: (promise: Promise<Response>) => {
        response = Promise.resolve(promise);
      },
      waitUntil: (promise: Promise<unknown>) => waits.push(promise),
    });

    if (!response) {
      return undefined;
    }

    const result = await response;
    await Promise.all(waits);

    return result;
  }

  async function message(data: unknown, extra: Record<string, unknown> = {}) {
    const waits: Promise<unknown>[] = [];
    handlers.get('message')?.({
      data,
      ...extra,
      waitUntil: (promise: Promise<unknown>) => waits.push(promise),
    });
    await Promise.all(waits);
    return waits.length;
  }

  return {
    routes,
    network,
    self,
    stores,
    store,
    lifecycle,
    request,
    message,
    askSavedCopy: async (clientId: string | undefined) => {
      const reply = vi.fn();
      await message(
        { type: offlineConfig.savedCopyMessageType },
        {
          source: clientId === undefined ? null : { id: clientId },
          ports: [{ postMessage: reply }],
        },
      );
      return reply.mock.calls;
    },
    goOffline: () => {
      offline = true;
    },
    goOnline: () => {
      offline = false;
    },
  };
}

const navigate = { mode: 'navigate' } as const;

describe('service worker', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('install', () => {
    it('saves the offline page with its build files and activates at once', async () => {
      const worker = setup();
      worker.routes.set(OFFLINE_PAGE, () =>
        html(
          `<link rel="stylesheet" href="/_next/static/css/app-3c4d.css"><script src="/_next/static/chunks/app-1a2b.js"></script><script src="/_next/static/chunks/app-1a2b.js"></script>`,
        ),
      );
      worker.routes.set(STYLE_FILE, script);
      worker.routes.set(SCRIPT_FILE, script);

      await worker.lifecycle('install');

      expect([...(worker.store('offline')?.entries.keys() ?? [])]).toEqual([
        OFFLINE_PAGE,
        STYLE_FILE,
        SCRIPT_FILE,
      ]);
      expect(worker.self.skipWaiting).toHaveBeenCalledTimes(1);
    });

    it.each([
      { name: 'fails', route: () => new Response('Error', { status: 500 }) },
      { name: 'is not a page', route: () => json() },
    ])('does not activate when the offline page $name', async ({ route }) => {
      const worker = setup();
      worker.routes.set(OFFLINE_PAGE, route);

      await expect(worker.lifecycle('install')).rejects.toThrow();
      expect(worker.self.skipWaiting).not.toHaveBeenCalled();
    });
  });

  describe('activate', () => {
    it('removes caches from older versions and takes control of open pages', async () => {
      const worker = setup();
      worker.routes.set(OFFLINE_PAGE, () => html());
      await worker.lifecycle('install');
      worker.stores.set('sebapath-pages-v0', new FakeCache(async () => json()));
      worker.stores.set('another-app', new FakeCache(async () => json()));

      await worker.lifecycle('activate');

      expect([...worker.stores.keys()]).toEqual(['sebapath-offline-v1', 'another-app']);
      expect(worker.self.clients.claim).toHaveBeenCalledTimes(1);
    });
  });

  describe('fetch', () => {
    it.each([
      { name: 'a POST request', url: HOSPITALS_DATA, options: { method: 'POST' } },
      { name: 'a page from another site', url: 'https://example.invalid/', options: navigate },
      {
        name: 'a router request',
        url: HOSPITAL_PAGE,
        options: { mode: 'cors', headers: { RSC: '1' } },
      },
      { name: 'the staff area', url: `${ORIGIN}/staff`, options: navigate },
      { name: 'a staff API', url: `${ORIGIN}/api/staff/hospitals`, options: {} },
      { name: 'search', url: `${ORIGIN}/api/hospitals/a/search?q=x`, options: {} },
      { name: 'report submission path', url: `${ORIGIN}/api/hospitals/a/reports`, options: {} },
      { name: 'a hospital list page', url: `${ORIGIN}/api/hospitals/a/tests`, options: {} },
      { name: 'a page fetched by script', url: HOSPITAL_PAGE, options: {} },
      { name: 'an unknown page', url: `${ORIGIN}/about`, options: navigate },
      { name: 'a deeper hospital path', url: `${TEST_PAGE}/extra`, options: navigate },
      { name: 'the offline page', url: OFFLINE_PAGE, options: navigate },
    ])('leaves $name to the browser', async ({ url, options }) => {
      const worker = setup();

      expect(await worker.request(url, options)).toBeUndefined();
      expect(worker.network).not.toHaveBeenCalled();
    });

    it.each([`${ORIGIN}/`, `${ORIGIN}/plan`, HOSPITAL_PAGE, TEST_PAGE])(
      'serves %s from the network and saves a dated copy',
      async (url) => {
        const worker = setup();
        worker.routes.set(url, () => html('<p>fresh</p>'));

        const response = await worker.request(url, navigate);

        expect(await response?.text()).toBe('<p>fresh</p>');
        const saved = await worker.store('pages')?.match(url);
        expect(await saved?.text()).toBe('<p>fresh</p>');
        expect(saved?.headers.get(offlineConfig.savedAtHeader)).toBe(NOW.toISOString());
        expect(saved?.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
      },
    );

    it('answers a saved page when the network fails', async () => {
      const worker = setup();
      worker.routes.set(HOSPITAL_PAGE, () => html('<p>saved</p>'));
      await worker.request(HOSPITAL_PAGE, navigate);
      worker.goOffline();

      const response = await worker.request(HOSPITAL_PAGE, navigate);

      expect(await response?.text()).toBe('<p>saved</p>');
    });

    it('replaces the saved page with each fresh one', async () => {
      const worker = setup();
      worker.routes.set(HOSPITAL_PAGE, () => html('<p>old</p>'));
      await worker.request(HOSPITAL_PAGE, navigate);
      worker.routes.set(HOSPITAL_PAGE, () => html('<p>new</p>'));
      vi.setSystemTime(new Date(NOW.getTime() + 60_000));
      await worker.request(HOSPITAL_PAGE, navigate);
      worker.goOffline();

      const response = await worker.request(HOSPITAL_PAGE, navigate);

      expect(await response?.text()).toBe('<p>new</p>');
      expect(response?.headers.get(offlineConfig.savedAtHeader)).toBe('2026-12-03T06:01:00.000Z');
    });

    it('answers the offline page for a page that was never opened', async () => {
      const worker = setup();
      worker.routes.set(OFFLINE_PAGE, () => html('<p>offline</p>'));
      await worker.lifecycle('install');
      worker.goOffline();

      const response = await worker.request(TEST_PAGE, navigate);

      expect(await response?.text()).toBe('<p>offline</p>');
    });

    it('fails like the network when nothing is saved', async () => {
      const worker = setup();
      worker.goOffline();

      expect((await worker.request(TEST_PAGE, navigate))?.type).toBe('error');
      expect((await worker.request(TEST_DATA))?.type).toBe('error');
    });

    it('does not answer data requests with the offline page', async () => {
      const worker = setup();
      worker.routes.set(OFFLINE_PAGE, () => html());
      await worker.lifecycle('install');
      worker.goOffline();

      expect((await worker.request(HOSPITALS_DATA))?.type).toBe('error');
    });

    it.each([
      { name: 'an error page', route: () => html('<p>error</p>', { status: 500 }) },
      { name: 'a missing page', route: () => html('<p>missing</p>', { status: 404 }) },
      { name: 'a non-page response', route: () => json() },
      {
        name: 'a redirected page',
        route: () => {
          const response = html('<p>moved</p>');
          Object.defineProperty(response, 'redirected', { value: true });
          return response;
        },
      },
    ])('passes $name through without saving it', async ({ route }) => {
      const worker = setup();
      worker.routes.set(HOSPITAL_PAGE, route);

      const response = await worker.request(HOSPITAL_PAGE, navigate);

      expect(response).toBeInstanceOf(Response);
      expect(worker.store('pages')?.entries.size ?? 0).toBe(0);
    });

    it('still answers when the copy cannot be saved', async () => {
      const worker = setup();
      const full = new FakeCache(async () => json());
      full.failPuts = true;
      worker.stores.set('sebapath-pages-v1', full);
      worker.routes.set(HOSPITAL_PAGE, () => html('<p>fresh</p>'));

      const response = await worker.request(HOSPITAL_PAGE, navigate);

      expect(await response?.text()).toBe('<p>fresh</p>');
    });

    it.each([HOSPITALS_DATA, TEST_DATA])('saves %s and answers it offline', async (url) => {
      const worker = setup();
      worker.routes.set(url, () => json({ data: url }));
      await worker.request(url);
      worker.goOffline();

      const response = await worker.request(url);

      expect(await response?.json()).toEqual({ data: url });
      expect(response?.headers.get(offlineConfig.savedAtHeader)).toBe(NOW.toISOString());
    });

    it.each([
      { name: 'an error', route: () => json({ error: { code: 'X' } }, { status: 503 }) },
      { name: 'a page', route: () => html() },
    ])('does not save data that is $name', async ({ route }) => {
      const worker = setup();
      worker.routes.set(TEST_DATA, route);

      await worker.request(TEST_DATA);

      expect(worker.store('data')?.entries.size ?? 0).toBe(0);
    });

    it('serves build files from the cache once saved', async () => {
      const worker = setup();
      worker.routes.set(SCRIPT_FILE, script);

      await worker.request(SCRIPT_FILE);
      worker.goOffline();
      const response = await worker.request(SCRIPT_FILE);

      expect(await response?.text()).toBe('console.log(1)');
      expect(worker.network).toHaveBeenCalledTimes(1);
    });

    it('does not fetch a saved build file again', async () => {
      const worker = setup();
      worker.routes.set(SCRIPT_FILE, script);

      await worker.request(SCRIPT_FILE);
      await worker.request(SCRIPT_FILE);

      expect(worker.network).toHaveBeenCalledTimes(1);
    });

    it('serves the offline page build files from its own cache', async () => {
      const worker = setup();
      worker.routes.set(OFFLINE_PAGE, () =>
        html('<script src="/_next/static/chunks/app-1a2b.js">'),
      );
      worker.routes.set(SCRIPT_FILE, script);
      await worker.lifecycle('install');
      worker.goOffline();

      expect(await (await worker.request(SCRIPT_FILE))?.text()).toBe('console.log(1)');
    });

    it('does not save a missing build file', async () => {
      const worker = setup();

      const response = await worker.request(SCRIPT_FILE);

      expect(response?.status).toBe(404);
      expect(worker.store('build')?.entries.size ?? 0).toBe(0);
    });

    it('keeps at most 60 pages and removes the least recently saved first', async () => {
      const worker = setup();
      const pages = Array.from({ length: 61 }, (_, index) => `${HOSPITAL_PAGE}?page=${index}`);

      for (const page of pages) {
        worker.routes.set(page, () => html(page));
      }

      for (const page of pages.slice(0, 60)) {
        await worker.request(page, navigate);
      }

      await worker.request(pages[0] ?? '', navigate);
      await worker.request(pages[60] ?? '', navigate);

      const saved = [...(worker.store('pages')?.entries.keys() ?? [])];
      expect(saved).toHaveLength(60);
      expect(saved).toContain(pages[0]);
      expect(saved).not.toContain(pages[1]);
      expect(saved.at(-1)).toBe(pages[60]);
    });

    it('keeps at most 200 data responses', async () => {
      const worker = setup();

      for (let index = 0; index < 201; index += 1) {
        const url = `${TEST_DATA.slice(0, -1)}${index.toString(16).padStart(1, '0')}`;
        worker.routes.set(url, () => json());
        await worker.request(url);
      }

      expect(worker.store('data')?.entries.size).toBe(200);
    });

    it('keeps at most 400 build files', async () => {
      const worker = setup();

      for (let index = 0; index < 401; index += 1) {
        const url = `${ORIGIN}/_next/static/chunks/${index}.js`;
        worker.routes.set(url, script);
        await worker.request(url);
      }

      const saved = [...(worker.store('build')?.entries.keys() ?? [])];
      expect(saved).toHaveLength(400);
      expect(saved).not.toContain(`${ORIGIN}/_next/static/chunks/0.js`);
    });
  });

  describe('pages reported by the app', () => {
    const report = (urls: unknown) => ({ type: offlineConfig.saveMessageType, urls });

    it('saves reported pages, data and build files', async () => {
      const worker = setup();
      worker.routes.set(TEST_PAGE, () => html('<p>test</p>'));
      worker.routes.set(TEST_DATA, () => json());
      worker.routes.set(SCRIPT_FILE, script);

      await worker.message(report([`${TEST_PAGE}#section`, TEST_DATA, SCRIPT_FILE]));

      expect([...(worker.store('pages')?.entries.keys() ?? [])]).toEqual([TEST_PAGE]);
      expect([...(worker.store('data')?.entries.keys() ?? [])]).toEqual([TEST_DATA]);
      expect([...(worker.store('build')?.entries.keys() ?? [])]).toEqual([SCRIPT_FILE]);
      expect(worker.network).toHaveBeenCalledWith(TEST_PAGE, { credentials: 'same-origin' });
    });

    it('accepts paths relative to the site', async () => {
      const worker = setup();
      worker.routes.set(`${ORIGIN}/plan`, () => html());

      await worker.message(report(['/plan']));

      expect(worker.store('pages')?.entries.has(`${ORIGIN}/plan`)).toBe(true);
    });

    it.each([
      { name: 'the staff area', url: `${ORIGIN}/staff` },
      { name: 'a staff API', url: `${ORIGIN}/api/staff/access` },
      { name: 'search', url: `${ORIGIN}/api/hospitals/a/search?q=x` },
      { name: 'another site', url: 'https://example.invalid/plan' },
      { name: 'an invalid address', url: 'http://[' },
      { name: 'a number', url: 42 },
      { name: 'a list', url: ['/plan'] },
      { name: 'a router data request', url: `${ORIGIN}/plan?_rsc=1a2b3` },
    ])('ignores $name', async ({ url }) => {
      const worker = setup();

      await worker.message(report([url]));

      expect(worker.network).not.toHaveBeenCalled();
    });

    it.each([
      { name: 'another message type', data: { type: 'other', urls: ['/plan'] } },
      {
        name: 'urls that are not a list',
        data: { type: offlineConfig.saveMessageType, urls: '/plan' },
      },
      { name: 'an empty message', data: null },
    ])('ignores $name', async ({ data }) => {
      const worker = setup();

      expect(await worker.message(data)).toBe(0);
      expect(worker.network).not.toHaveBeenCalled();
    });

    it('does not fetch a page saved in the last five minutes', async () => {
      const worker = setup();
      worker.routes.set(TEST_PAGE, () => html());
      await worker.request(TEST_PAGE, navigate);

      vi.setSystemTime(new Date(NOW.getTime() + 5 * 60_000 - 1));
      await worker.message(report([TEST_PAGE]));
      expect(worker.network).toHaveBeenCalledTimes(1);

      vi.setSystemTime(new Date(NOW.getTime() + 5 * 60_000));
      await worker.message(report([TEST_PAGE]));
      expect(worker.network).toHaveBeenCalledTimes(2);
    });

    it('does not fetch a build file that is already saved', async () => {
      const worker = setup();
      worker.routes.set(SCRIPT_FILE, script);
      await worker.request(SCRIPT_FILE);

      await worker.message(report([SCRIPT_FILE]));

      expect(worker.network).toHaveBeenCalledTimes(1);
    });

    it('does not save a reported page that fails', async () => {
      const worker = setup();
      worker.routes.set(TEST_PAGE, () => html('<p>error</p>', { status: 500 }));

      await worker.message(report([TEST_PAGE]));

      expect(worker.store('pages')?.entries.size ?? 0).toBe(0);
    });

    it('continues with other addresses when one fails offline', async () => {
      const worker = setup();
      worker.goOffline();

      await expect(worker.message(report([TEST_PAGE, TEST_DATA]))).resolves.toBe(1);
    });

    it('handles at most 100 addresses per message', async () => {
      const worker = setup();
      const urls = Array.from(
        { length: 101 },
        (_, index) => `${ORIGIN}/_next/static/chunks/${index}.js`,
      );

      for (const url of urls) {
        worker.routes.set(url, script);
      }

      await worker.message(report(urls));

      expect(worker.network).toHaveBeenCalledTimes(100);
      expect(worker.store('build')?.entries.has(urls[100] ?? '')).toBe(false);
    });
  });

  describe('saved copies shown to a page', () => {
    const page = (worker: ReturnType<typeof setup>, clientId: string, url = HOSPITAL_PAGE) =>
      worker.request(url, { ...navigate, clientId });

    async function savedThenOffline(urls = [HOSPITAL_PAGE]) {
      const worker = setup();

      for (const url of urls) {
        worker.routes.set(url, () => html());
        await worker.request(url, navigate);
      }

      worker.goOffline();
      return worker;
    }

    it('tells a page once that it was answered with a saved copy', async () => {
      const worker = await savedThenOffline();
      await page(worker, 'client-1');

      expect(await worker.askSavedCopy('client-1')).toEqual([[{ savedAt: NOW.toISOString() }]]);
      expect(await worker.askSavedCopy('client-1')).toEqual([[{ savedAt: null }]]);
    });

    it('answers null for a page loaded from the network', async () => {
      const worker = setup();
      worker.routes.set(HOSPITAL_PAGE, () => html());
      await page(worker, 'client-1');

      expect(await worker.askSavedCopy('client-1')).toEqual([[{ savedAt: null }]]);
    });

    it('does not remember a page without a client', async () => {
      const worker = await savedThenOffline();
      await page(worker, '');

      expect(await worker.askSavedCopy('')).toEqual([[{ savedAt: null }]]);
    });

    it('does not mix up pages', async () => {
      const worker = await savedThenOffline();
      await page(worker, 'client-1');

      expect(await worker.askSavedCopy('client-2')).toEqual([[{ savedAt: null }]]);
      expect(await worker.askSavedCopy(undefined)).toEqual([[{ savedAt: null }]]);
      expect(await worker.askSavedCopy('client-1')).toEqual([[{ savedAt: NOW.toISOString() }]]);
    });

    it('does not count the offline page or saved data as a saved page', async () => {
      const worker = setup();
      worker.routes.set(OFFLINE_PAGE, () => html());
      worker.routes.set(TEST_DATA, () => json());
      await worker.lifecycle('install');
      await worker.request(TEST_DATA);
      worker.goOffline();

      await page(worker, 'client-1', TEST_PAGE);
      await worker.request(TEST_DATA, { clientId: 'client-2' });

      expect(await worker.askSavedCopy('client-1')).toEqual([[{ savedAt: null }]]);
      expect(await worker.askSavedCopy('client-2')).toEqual([[{ savedAt: null }]]);
    });

    it('remembers at most 20 pages and forgets the oldest first', async () => {
      const worker = await savedThenOffline();

      for (let index = 0; index <= 20; index += 1) {
        await page(worker, `client-${index}`);
      }

      expect(await worker.askSavedCopy('client-0')).toEqual([[{ savedAt: null }]]);
      expect(await worker.askSavedCopy('client-1')).toEqual([[{ savedAt: NOW.toISOString() }]]);
      expect(await worker.askSavedCopy('client-20')).toEqual([[{ savedAt: NOW.toISOString() }]]);
    });

    it('ignores a question without a reply port', async () => {
      const worker = await savedThenOffline();

      await expect(
        worker.message({ type: offlineConfig.savedCopyMessageType }, { source: { id: 'x' } }),
      ).resolves.toBe(0);
    });
  });
});
