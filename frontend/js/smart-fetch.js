/**
 * Smart Fetch
 *
 * Enhanced fetch wrapper that:
 * 1. Serves cached responses when rate limited (429)
 * 2. Retries failed requests with exponential backoff
 * 3. Adds request debouncing
 * 4. Provides offline fallback
 */

class SmartFetch {
    constructor(fetchFn) {
        this.pendingRequests = new Map();
        this.requestCache = new Map();
        this.retryAttempts = new Map();
        this.maxRetries = 3;
        this.retryDelay = 1000;
        this.originalFetch = fetchFn.bind(window);
    }

    async fetch(url, options = {}) {
        const cacheKey = this.getCacheKey(url, options);

        if (this.pendingRequests.has(cacheKey)) {
            const sharedResponse = await this.pendingRequests.get(cacheKey);
            return sharedResponse.clone();
        }

        const fetchPromise = this._doFetch(url, options, cacheKey);
        this.pendingRequests.set(cacheKey, fetchPromise);

        try {
            const result = await fetchPromise;
            return result;
        } finally {
            this.pendingRequests.delete(cacheKey);
        }
    }

    async _doFetch(url, options, cacheKey) {
        try {
            if (!navigator.onLine) {
                const cached = await this.getCachedResponse(url, options);
                if (cached) {
                    return cached;
                }
            }

            const response = await this.originalFetch(url, options);

            if (response.status === 429) {
                return await this.handleRateLimited(url, options, cacheKey, response);
            }

            if (!response.ok && response.status >= 500) {
                return await this.handleServerError(url, options, cacheKey, response);
            }

            if (response.ok) {
                await this.cacheResponse(cacheKey, response.clone());
                this.retryAttempts.delete(cacheKey);
            }

            return response;

        } catch (error) {
            const cached = await this.getCachedResponse(url, options);
            if (cached) {
                return cached;
            }
            throw error;
        }
    }

    async handleRateLimited(url, options, cacheKey, response) {
        const cached = await this.getCachedResponse(url, options);

        if (cached) {
            const headers = new Headers(cached.headers);
            headers.set('X-Served-From-Cache', 'rate-limited');
            headers.set('X-Original-Status', '429');

            return new Response(cached.body, {
                status: cached.status,
                statusText: cached.statusText,
                headers: headers
            });
        }

        const retryAfter = response.headers.get('Retry-After');
        const delay = retryAfter ? parseInt(retryAfter) * 1000 : this.getRetryDelay(cacheKey);

        await this.sleep(delay);

        const attempts = (this.retryAttempts.get(cacheKey) || 0) + 1;
        this.retryAttempts.set(cacheKey, attempts);

        if (attempts < this.maxRetries) {
            return await this._doFetch(url, options, cacheKey);
        }

        return response;
    }

    async handleServerError(url, options, cacheKey, response) {
        const cached = await this.getCachedResponse(url, options);

        if (cached) {
            return cached;
        }

        const attempts = (this.retryAttempts.get(cacheKey) || 0) + 1;
        this.retryAttempts.set(cacheKey, attempts);

        if (attempts < this.maxRetries) {
            const delay = this.getRetryDelay(cacheKey);
            await this.sleep(delay);
            return await this._doFetch(url, options, cacheKey);
        }

        return response;
    }

    async getCachedResponse(url, options) {
        if ('caches' in window) {
            try {
                const cache = await caches.open('prompt-engineer-v1.0.1-runtime');
                const cached = await cache.match(url);
                if (cached) {
                    return cached;
                }
            } catch (error) {
                // Cache check failed, continue
            }
        }

        const cacheKey = this.getCacheKey(url, options);
        if (this.requestCache.has(cacheKey)) {
            const { response, timestamp } = this.requestCache.get(cacheKey);
            const age = Date.now() - timestamp;

            if (age < 30 * 60 * 1000) {
                return response.clone();
            }
        }

        return null;
    }

    async cacheResponse(cacheKey, response) {
        if (!response.ok || response.status !== 200) {
            return;
        }

        this.requestCache.set(cacheKey, {
            response: response.clone(),
            timestamp: Date.now()
        });

        if (this.requestCache.size > 50) {
            const firstKey = this.requestCache.keys().next().value;
            this.requestCache.delete(firstKey);
        }
    }

    getCacheKey(url, options = {}) {
        const method = options.method || 'GET';
        const body = options.body || '';
        return `${method}:${url}:${body}`;
    }

    getRetryDelay(cacheKey) {
        const attempts = this.retryAttempts.get(cacheKey) || 0;
        return this.retryDelay * Math.pow(2, attempts);
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    clearCache() {
        this.requestCache.clear();
        this.retryAttempts.clear();
    }

    getCacheStats() {
        return {
            memoryCacheSize: this.requestCache.size,
            pendingRequests: this.pendingRequests.size,
            activeRetries: this.retryAttempts.size
        };
    }
}

class DebouncedFetch {
    constructor(fetchFn) {
        this.smartFetch = new SmartFetch(fetchFn);
        this.debounceTimers = new Map();
        this.defaultDebounceTime = 300;
    }

    fetch(url, options = {}, debounceTime = this.defaultDebounceTime) {
        const cacheKey = this.smartFetch.getCacheKey(url, options);

        if (this.debounceTimers.has(cacheKey)) {
            clearTimeout(this.debounceTimers.get(cacheKey));
        }

        return new Promise((resolve, reject) => {
            const timer = setTimeout(async () => {
                this.debounceTimers.delete(cacheKey);

                try {
                    const response = await this.smartFetch.fetch(url, options);
                    resolve(response);
                } catch (error) {
                    reject(error);
                }
            }, debounceTime);

            this.debounceTimers.set(cacheKey, timer);
        });
    }

    fetchNow(url, options = {}) {
        return this.smartFetch.fetch(url, options);
    }

    clearPending() {
        this.debounceTimers.forEach(timer => clearTimeout(timer));
        this.debounceTimers.clear();
    }

    getStats() {
        return {
            pendingDebounced: this.debounceTimers.size,
            ...this.smartFetch.getCacheStats()
        };
    }
}

if (!window._originalFetch) {
    window._originalFetch = window.fetch.bind(window);
}

// IMPORTANT: Use window.fetch (not _originalFetch) to preserve CSRF wrapper from csrf-helper.js
// csrf-helper.js wraps window.fetch with CSRF token handling, and we need to use that wrapped version
const smartFetch = new SmartFetch(window.fetch);
const debouncedFetch = new DebouncedFetch(window.fetch);

window.smartFetch = smartFetch;
window.debouncedFetch = debouncedFetch;

if (typeof window !== 'undefined' && !window._smartFetchInstalled) {
    const currentFetch = window.fetch;

    window.fetch = function(url, options) {
        if (typeof url === 'string' && url.includes('/api/')) {
            return smartFetch.fetch(url, options);
        }
        return currentFetch.call(this, url, options);
    };

    window._smartFetchInstalled = true;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { SmartFetch, DebouncedFetch };
}
