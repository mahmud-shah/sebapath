const VERSION = 'v1';
const CACHE_PREFIX = 'sebapath-';
const PAGE_CACHE = `${CACHE_PREFIX}pages-${VERSION}`;
const DATA_CACHE = `${CACHE_PREFIX}data-${VERSION}`;
const BUILD_CACHE = `${CACHE_PREFIX}build-${VERSION}`;
const OFFLINE_CACHE = `${CACHE_PREFIX}offline-${VERSION}`;

const OFFLINE_PATH = '/offline';
const SAVE_MESSAGE = 'sebapath:save-pages';
const SAVED_COPY_MESSAGE = 'sebapath:saved-copy';
const SAVED_AT_HEADER = 'X-Sebapath-Saved-At';
const ROUTER_PARAM = '_rsc';
const RECENT_SAVE_MS = 5 * 60 * 1000;
const MAX_MESSAGE_URLS = 100;
const MAX_SERVED_COPIES = 20;
const ENTRY_LIMITS = { [PAGE_CACHE]: 60, [DATA_CACHE]: 200, [BUILD_CACHE]: 400 };

const PAGE_PATHS = [/^\/$/, /^\/plan$/, /^\/hospitals\/[^/]+\/tests(?:\/[^/]+)?$/];
const DATA_PATHS = [/^\/api\/hospitals$/, /^\/api\/hospitals\/[^/]+\/tests\/[^/]+$/];
const BUILD_PATH = /^\/_next\/static\//;

const servedCopies = new Map();

function kindOf(url) {
  if (url.origin !== self.location.origin) {
    return null;
  }
  if (BUILD_PATH.test(url.pathname)) {
    return 'build';
  }
  if (PAGE_PATHS.some((pattern) => pattern.test(url.pathname))) {
    return 'page';
  }
  if (DATA_PATHS.some((pattern) => pattern.test(url.pathname))) {
    return 'data';
  }
  return null;
}

function hasMediaType(response, mediaType) {
  const contentType = response.headers.get('Content-Type') ?? '';
  return contentType.split(';')[0].trim().toLowerCase() === mediaType;
}

function isStorable(response, kind) {
  if (!response.ok || response.redirected) {
    return false;
  }
  if (kind === 'page') {
    return hasMediaType(response, 'text/html');
  }
  if (kind === 'data') {
    return hasMediaType(response, 'application/json');
  }
  return true;
}

async function trim(cache, limit) {
  const keys = await cache.keys();
  const excess = keys.length - limit;

  if (excess > 0) {
    await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
  }
}

async function save(cacheName, key, response) {
  const headers = new Headers(response.headers);
  headers.set(SAVED_AT_HEADER, new Date().toISOString());

  const copy = new Response(await response.blob(), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
  const cache = await caches.open(cacheName);

  await cache.put(key, copy);
  await trim(cache, ENTRY_LIMITS[cacheName]);
}

async function savedCopy(cacheName, key) {
  const cache = await caches.open(cacheName);
  return cache.match(key, { ignoreVary: true });
}

function rememberServedCopy(clientId, response) {
  const savedAt = response.headers.get(SAVED_AT_HEADER);

  if (!clientId || !savedAt) {
    return;
  }

  servedCopies.set(clientId, savedAt);

  if (servedCopies.size > MAX_SERVED_COPIES) {
    servedCopies.delete(servedCopies.keys().next().value);
  }
}

async function networkFirst(event, kind) {
  const { request } = event;
  const cacheName = kind === 'page' ? PAGE_CACHE : DATA_CACHE;

  try {
    const response = await fetch(request);

    if (isStorable(response, kind)) {
      event.waitUntil(save(cacheName, request.url, response.clone()).catch(() => undefined));
    }

    return response;
  } catch {
    const saved = await savedCopy(cacheName, request.url);

    if (saved) {
      if (kind === 'page') {
        rememberServedCopy(event.resultingClientId, saved);
      }

      return saved;
    }

    if (kind === 'page') {
      const offlinePage = await savedCopy(OFFLINE_CACHE, OFFLINE_PATH);

      if (offlinePage) {
        return offlinePage;
      }
    }

    return Response.error();
  }
}

async function cacheFirst(event) {
  const { request } = event;
  const saved = await caches.match(request.url, { ignoreVary: true });

  if (saved) {
    return saved;
  }

  const response = await fetch(request);

  if (isStorable(response, 'build')) {
    const copy = response.clone();

    event.waitUntil(
      caches
        .open(BUILD_CACHE)
        .then(async (cache) => {
          await cache.put(request.url, copy);
          await trim(cache, ENTRY_LIMITS[BUILD_CACHE]);
        })
        .catch(() => undefined),
    );
  }

  return response;
}

async function saveOfflinePage() {
  const response = await fetch(OFFLINE_PATH, { credentials: 'same-origin' });

  if (!isStorable(response, 'page')) {
    throw new Error('The offline page could not be saved.');
  }

  const html = await response.clone().text();
  const cache = await caches.open(OFFLINE_CACHE);
  const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s)<>]+/g) ?? [])];

  await cache.put(OFFLINE_PATH, response);
  await cache.addAll(assets);
}

async function isRecentlySaved(cacheName, key) {
  const saved = await savedCopy(cacheName, key);
  const savedAt = Date.parse(saved?.headers.get(SAVED_AT_HEADER) ?? '');

  return Number.isFinite(savedAt) && Date.now() - savedAt < RECENT_SAVE_MS;
}

async function saveReportedUrl(value) {
  if (typeof value !== 'string') {
    return;
  }

  let url;

  try {
    url = new URL(value, self.location.origin);
  } catch {
    return;
  }

  url.hash = '';

  if (url.searchParams.has(ROUTER_PARAM)) {
    return;
  }

  const kind = kindOf(url);
  const key = url.href;

  if (kind === null) {
    return;
  }

  if (kind === 'build') {
    if (await caches.match(key, { ignoreVary: true })) {
      return;
    }

    const response = await fetch(key, { credentials: 'same-origin' });

    if (isStorable(response, kind)) {
      const cache = await caches.open(BUILD_CACHE);
      await cache.put(key, response);
      await trim(cache, ENTRY_LIMITS[BUILD_CACHE]);
    }

    return;
  }

  const cacheName = kind === 'page' ? PAGE_CACHE : DATA_CACHE;

  if (await isRecentlySaved(cacheName, key)) {
    return;
  }

  const response = await fetch(key, { credentials: 'same-origin' });

  if (isStorable(response, kind)) {
    await save(cacheName, key, response);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(saveOfflinePage().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  const current = new Set([PAGE_CACHE, DATA_CACHE, BUILD_CACHE, OFFLINE_CACHE]);

  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(CACHE_PREFIX) && !current.has(name))
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const message = event.data;

  if (message?.type === SAVED_COPY_MESSAGE) {
    const clientId = event.source?.id;
    const savedAt = servedCopies.get(clientId) ?? null;

    servedCopies.delete(clientId);
    event.ports?.[0]?.postMessage({ savedAt });
    return;
  }

  if (message?.type !== SAVE_MESSAGE || !Array.isArray(message.urls)) {
    return;
  }

  event.waitUntil(
    Promise.all(
      message.urls
        .slice(0, MAX_MESSAGE_URLS)
        .map((value) => saveReportedUrl(value).catch(() => undefined)),
    ),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') {
    return;
  }

  const kind = kindOf(new URL(request.url));

  if (kind === 'build') {
    event.respondWith(cacheFirst(event));
  } else if (kind === 'page' && request.mode === 'navigate') {
    // Next.js router requests are not navigations, so they reach the network
    // directly. When one fails offline, the router falls back to a full page
    // load, which is answered here from saved pages.
    event.respondWith(networkFirst(event, 'page'));
  } else if (kind === 'data') {
    event.respondWith(networkFirst(event, 'data'));
  }
});
