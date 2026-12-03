// Eleventy injects validated values from theme/cache.yaml during the build.
const CACHE_CONFIG = __CACHE_CONFIG__;
const CACHE_PREFIX = CACHE_CONFIG.cachePrefix;
const CACHE_NAME = `${CACHE_PREFIX}v4`;
const TIMESTAMP_CACHE_NAME = `${CACHE_NAME}-timestamps`;
const DEFAULT_MAX_AGE = CACHE_CONFIG.defaultMaxAge;
const IMAGE_MAX_AGE = CACHE_CONFIG.imageMaxAge;
const precacheUrls = CACHE_CONFIG.precacheUrls;
const cacheCollections = CACHE_CONFIG.collections;
const PRECACHE_ATTEMPTS = 3;
const SITEMAP_PAGE_LIMIT = CACHE_CONFIG.sitemapPageLimit;

async function cacheResponse(cache, url, response) {
  await cache.put(url, response.clone());
  // Store freshness separately so cache entries can be checked without altering responses.
  const timestamps = await caches.open(TIMESTAMP_CACHE_NAME);
  await timestamps.put(url, new Response(String(Date.now())));
}

async function fetchWithRetries(url, options) {
  let lastError;

  for (let attempt = 1; attempt <= PRECACHE_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, options);
      if (!response.ok || response.type === "opaque") {
        throw new Error(`Precache request failed for ${url} with status ${response.status}.`);
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt < PRECACHE_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 250));
      }
    }
  }

  throw lastError;
}

async function cacheUrl(url) {
  try {
    const response = await fetchWithRetries(url);
    const cache = await caches.open(CACHE_NAME);
    await cacheResponse(cache, url, response);
    return true;
  } catch (error) {
    console.error(`Could not precache ${url} after ${PRECACHE_ATTEMPTS} attempts:`, error);
    return false;
  }
}

async function reportPrecacheProgress(message) {
  const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  clients.forEach((client) => client.postMessage(message));
}

function getSitemapPageUrls(xml) {
  const locations = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)];
  // Sitemap URLs are reduced to same-origin paths for local cache requests.
  return locations.map(([, location]) => {
    const sitemapUrl = new URL(location.replace(/&amp;/g, "&"), self.location.origin);
    return new URL(`${sitemapUrl.pathname}${sitemapUrl.search}`, self.location.origin).href;
  });
}

async function getCollectionPageUrls() {
  if (cacheCollections.length === 0) return [];

  const response = await fetchWithRetries("/cache-collections.json", { cache: "no-cache" });
  const collectionUrls = await response.json();
  return cacheCollections.flatMap((collection) => {
    const urls = collectionUrls[collection];
    if (!Array.isArray(urls)) {
      throw new Error(`Missing URL list for configured cache collection "${collection}".`);
    }
    return urls.map((url) => new URL(url, self.location.origin).href);
  });
}

async function initialCacheLoad() {
  let pageUrls = [];
  let collectionUrls = [];
  let failedCount = 0;

  // Pages come from the generated sitemap; images are intentionally excluded from precaching.
  try {
    const response = await fetchWithRetries("/sitemap.xml", { cache: "no-cache" });
    pageUrls = getSitemapPageUrls(await response.text()).slice(0, SITEMAP_PAGE_LIMIT);
  } catch (error) {
    console.error("Could not load sitemap for precaching:", error);
    failedCount += 1;
  }

  if (cacheCollections.length > 0) {
    try {
      collectionUrls = await getCollectionPageUrls();
    } catch (error) {
      console.error("Could not load collection URLs for precaching:", error);
      failedCount += 1;
    }
  }

  const urls = [...new Set([...pageUrls, ...collectionUrls, ...precacheUrls])];
  let completedCount = 0;
  await reportPrecacheProgress({
    type: "PRECACHE_PROGRESS",
    completed: completedCount,
    total: urls.length,
    failed: failedCount,
  });

  await Promise.all(urls.map(async (url) => {
    if (!await cacheUrl(url)) failedCount += 1;
    completedCount += 1;
    await reportPrecacheProgress({
      type: "PRECACHE_PROGRESS",
      completed: completedCount,
      total: urls.length,
      failed: failedCount,
    });
  }));

  await reportPrecacheProgress({
    type: "PRECACHE_COMPLETE",
    completed: completedCount,
    total: urls.length,
    failed: failedCount,
  });
}

function isImageRequest(url) {
  return /\.(avif|gif|jpe?g|png|svg|webp)$/i.test(new URL(url).pathname);
}

async function getCachedTimestamp(url) {
  const timestamps = await caches.open(TIMESTAMP_CACHE_NAME);
  const response = await timestamps.match(url);
  if (!response) return null;

  const timestamp = Number(await response.text());
  return Number.isFinite(timestamp) ? timestamp : null;
}

async function cacheNetworkResponse(request, response) {
  if (!response.ok || response.type === "opaque") return;

  const cache = await caches.open(CACHE_NAME);
  await cache.put(request, response.clone());

  const timestamps = await caches.open(TIMESTAMP_CACHE_NAME);
  await timestamps.put(request.url, new Response(String(Date.now())));
}

async function respondFromCacheOrNetwork(request) {
  const cache = await caches.open(CACHE_NAME);
  const cachedResponse = await cache.match(request);
  const cachedTimestamp = cachedResponse ? await getCachedTimestamp(request.url) : null;
  const maxAge = isImageRequest(request.url) ? IMAGE_MAX_AGE : DEFAULT_MAX_AGE;

  // Fresh entries avoid network requests; expired entries are refreshed when online.
  if (cachedResponse && cachedTimestamp !== null && Date.now() - cachedTimestamp < maxAge) {
    return cachedResponse;
  }

  try {
    const response = await fetch(request);
    await cacheNetworkResponse(request, response);
    return response;
  } catch (error) {
    // Keep stale content available offline when its refresh cannot reach the network.
    if (cachedResponse) return cachedResponse;

    if (request.mode === "navigate") {
      const homePage = await cache.match(new URL("/", self.location.origin).href);
      if (homePage) return homePage;
    }

    console.error(`No network or cached response for ${request.url}:`, error);
    return new Response("This page is unavailable offline.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    await initialCacheLoad();
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // Remove prior versions of this app's caches, then control already-open pages.
    const currentCaches = [CACHE_NAME, TIMESTAMP_CACHE_NAME];
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith(CACHE_PREFIX) && !currentCaches.includes(name))
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  // Ignore writes and cross-origin requests; the worker only handles same-origin reads.
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
    return;
  }

  event.respondWith(respondFromCacheOrNetwork(request));
});
