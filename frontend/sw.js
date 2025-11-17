/**
 * Service Worker for Prompt Engineer
 *
 * Provides offline support, asset caching, and improved performance
 *
 * Version: 1.0.0
 */

const CACHE_VERSION = 'prompt-engineer-v1.0.12';
const CACHE_NAME = `${CACHE_VERSION}-static`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

// Assets to cache immediately on install
const STATIC_ASSETS = [
    '/',
    '/tools-catalog.html',
    '/404.html',
    '/js/prompt-engineer-public.js',
    '/js/ab-testing.js',
    '/frontend-config.js',
    '/js/csrf-helper.js',
    '/dashboard.html',
    '/settings.html',
    '/ai-config.html',
    // CDN assets will be cached on first use
];

// API endpoints to cache with network-first strategy
const API_CACHE_PATTERNS = [
    '/api/tools/public',
    '/api/output-gallery/feed'
];

// Cache expiration settings - Extended for better performance
const API_CACHE_MAX_AGE = 15 * 60; // 15 minutes (was 5 minutes)
const SETTINGS_CACHE_MAX_AGE = 30 * 60; // 30 minutes for settings
const TOOLS_CACHE_MAX_AGE = 10 * 60; // 10 minutes for tool data

// Maximum number of items in runtime cache
const MAX_RUNTIME_CACHE_SIZE = 100; // Increased from 50

/**
 * Install Event
 * Cache static assets
 */
self.addEventListener('install', (event) => {
    console.log('[Service Worker] Installing...');

    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                console.log('[Service Worker] Caching static assets');
                return cache.addAll(STATIC_ASSETS);
            })
            .then(() => {
                console.log('[Service Worker] Installation complete');
                // Skip waiting to activate immediately
                return self.skipWaiting();
            })
            .catch((error) => {
                console.error('[Service Worker] Installation failed:', error);
            })
    );
});

/**
 * Activate Event
 * Clean up old caches
 */
self.addEventListener('activate', (event) => {
    console.log('[Service Worker] Activating...');

    event.waitUntil(
        caches.keys()
            .then((cacheNames) => {
                return Promise.all(
                    cacheNames.map((cacheName) => {
                        // Delete old cache versions
                        if (cacheName !== CACHE_NAME && cacheName !== RUNTIME_CACHE) {
                            console.log('[Service Worker] Deleting old cache:', cacheName);
                            return caches.delete(cacheName);
                        }
                    })
                );
            })
            .then(() => {
                console.log('[Service Worker] Activation complete');
                // Take control of all clients immediately
                return self.clients.claim();
            })
    );
});

/**
 * Fetch Event
 * Implement caching strategies
 */
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // Skip non-GET requests
    if (request.method !== 'GET') {
        return;
    }

    // Skip chrome extensions
    if (url.protocol === 'chrome-extension:') {
        return;
    }

    // API requests: Network-first strategy
    if (isAPIRequest(url)) {
        event.respondWith(networkFirstStrategy(request));
        return;
    }

    // Static assets: Cache-first strategy
    if (isStaticAsset(url)) {
        event.respondWith(cacheFirstStrategy(request));
        return;
    }

    // CDN assets (Tailwind, Font Awesome): Cache-first with network fallback
    if (isCDNAsset(url)) {
        event.respondWith(cacheFirstStrategy(request));
        return;
    }

    // HTML pages: Network-first with cache fallback
    if (isHTMLRequest(request)) {
        event.respondWith(networkFirstStrategy(request));
        return;
    }

    // Default: Network-first
    event.respondWith(networkFirstStrategy(request));
});

/**
 * Cache-First Strategy
 * Try cache first, fall back to network
 */
async function cacheFirstStrategy(request) {
    const cache = await caches.open(RUNTIME_CACHE);
    const cached = await cache.match(request);

    if (cached) {
        // Return cached response immediately
        console.log('[Service Worker] Serving from cache:', request.url);

        // Update cache in background
        updateCacheInBackground(request, cache);

        return cached;
    }

    // Not in cache, fetch from network
    try {
        const response = await fetch(request);

        if (response.ok) {
            // Cache the response
            cache.put(request, response.clone());
            console.log('[Service Worker] Cached new resource:', request.url);
        }

        return response;
    } catch (error) {
        console.error('[Service Worker] Fetch failed:', error);
        return createOfflineResponse();
    }
}

/**
 * Network-First Strategy
 * Try network first, fall back to cache
 */
async function networkFirstStrategy(request) {
    const cache = await caches.open(RUNTIME_CACHE);

    try {
        const response = await fetch(request);

        if (response.ok) {
            // Cache the successful response
            const responseToCache = response.clone();

            // Add timestamp for API responses
            if (isAPIRequest(new URL(request.url))) {
                await cacheWithTimestamp(cache, request, responseToCache);
            } else {
                cache.put(request, responseToCache);
            }

            console.log('[Service Worker] Network response cached:', request.url);
        }

        return response;
    } catch (error) {
        // Network failed, try cache
        console.log('[Service Worker] Network failed, trying cache:', request.url);
        const cached = await cache.match(request);

        if (cached) {
            // Check if cached API response is still fresh
            if (isAPIRequest(new URL(request.url))) {
                const isFresh = await isCachedResponseFresh(cache, request);
                if (!isFresh) {
                    console.log('[Service Worker] Cached API response is stale');
                }
            }

            return cached;
        }

        // No cache available, return offline response
        return createOfflineResponse();
    }
}

/**
 * Update cache in background
 */
async function updateCacheInBackground(request, cache) {
    try {
        const response = await fetch(request);
        if (response.ok) {
            cache.put(request, response);
        }
    } catch (error) {
        // Silent fail - we already have cached version
    }
}

/**
 * Cache response with timestamp for freshness checking
 */
async function cacheWithTimestamp(cache, request, response) {
    const timestamp = Date.now();
    const headers = new Headers(response.headers);
    headers.set('sw-cached-at', timestamp.toString());

    const responseWithTimestamp = new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: headers
    });

    await cache.put(request, responseWithTimestamp);
}

/**
 * Check if cached response is still fresh
 */
async function isCachedResponseFresh(cache, request) {
    const cached = await cache.match(request);
    if (!cached) return false;

    const cachedAt = cached.headers.get('sw-cached-at');
    if (!cachedAt) return true; // No timestamp, assume fresh

    const age = (Date.now() - parseInt(cachedAt)) / 1000;

    // Use different cache ages for different endpoints
    const url = new URL(request.url);
    let maxAge = API_CACHE_MAX_AGE;

    if (url.pathname.includes('/settings/') || url.pathname.includes('/ai-settings')) {
        maxAge = SETTINGS_CACHE_MAX_AGE; // 30 minutes
    } else if (url.pathname.includes('/tools/') || url.pathname.includes('/prompt-engineer/')) {
        maxAge = TOOLS_CACHE_MAX_AGE; // 10 minutes
    }

    return age < maxAge;
}

/**
 * Check if request is for API
 */
function isAPIRequest(url) {
    return url.pathname.startsWith('/api/') ||
           API_CACHE_PATTERNS.some(pattern => url.pathname.includes(pattern));
}

/**
 * Check if request is for static asset
 */
function isStaticAsset(url) {
    return url.pathname.match(/\.(js|css|png|jpg|jpeg|svg|gif|webp|woff|woff2|ttf|eot)$/);
}

/**
 * Check if request is for CDN asset
 */
function isCDNAsset(url) {
    return url.hostname.includes('cdn.') ||
           url.hostname.includes('cdnjs.') ||
           url.hostname.includes('fonts.');
}

/**
 * Check if request is for HTML page
 */
function isHTMLRequest(request) {
    return request.headers.get('accept').includes('text/html');
}

/**
 * Create offline response
 */
function createOfflineResponse() {
    return new Response(
        `
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Offline - Prompt Engineer</title>
            <style>
                body {
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    min-height: 100vh;
                    margin: 0;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: white;
                    text-align: center;
                    padding: 20px;
                }
                .container {
                    max-width: 500px;
                }
                .icon {
                    font-size: 80px;
                    margin-bottom: 20px;
                }
                h1 {
                    font-size: 2.5rem;
                    margin: 0 0 10px 0;
                }
                p {
                    font-size: 1.2rem;
                    opacity: 0.9;
                    margin: 0 0 30px 0;
                }
                button {
                    background: white;
                    color: #667eea;
                    border: none;
                    padding: 15px 30px;
                    font-size: 1rem;
                    font-weight: 600;
                    border-radius: 8px;
                    cursor: pointer;
                    transition: transform 0.2s;
                }
                button:hover {
                    transform: scale(1.05);
                }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="icon">📡</div>
                <h1>You're Offline</h1>
                <p>Please check your internet connection and try again.</p>
                <button onclick="window.location.reload()">Retry</button>
            </div>
        </body>
        </html>
        `,
        {
            status: 503,
            statusText: 'Service Unavailable',
            headers: new Headers({
                'Content-Type': 'text/html'
            })
        }
    );
}

/**
 * Message Event
 * Handle messages from clients
 */
self.addEventListener('message', (event) => {
    if (event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }

    if (event.data.type === 'CLEAR_CACHE') {
        event.waitUntil(
            caches.keys().then((cacheNames) => {
                return Promise.all(
                    cacheNames.map((cacheName) => caches.delete(cacheName))
                );
            })
        );
    }

    if (event.data.type === 'GET_CACHE_SIZE') {
        event.waitUntil(
            getCacheSize().then((size) => {
                event.ports[0].postMessage({ size });
            })
        );
    }
});

/**
 * Get total cache size
 */
async function getCacheSize() {
    const cacheNames = await caches.keys();
    let totalSize = 0;

    for (const cacheName of cacheNames) {
        const cache = await caches.open(cacheName);
        const requests = await cache.keys();

        for (const request of requests) {
            const response = await cache.match(request);
            if (response && response.blob) {
                const blob = await response.blob();
                totalSize += blob.size;
            }
        }
    }

    return totalSize;
}

/**
 * Periodic background sync (if supported)
 */
self.addEventListener('sync', (event) => {
    if (event.tag === 'sync-analytics') {
        event.waitUntil(syncAnalytics());
    }
});

/**
 * Sync analytics data when back online
 */
async function syncAnalytics() {
    // TODO: Implement analytics sync
    console.log('[Service Worker] Syncing analytics data');
}

console.log('[Service Worker] Loaded, version:', CACHE_VERSION);
