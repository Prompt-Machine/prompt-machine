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
        this.retryDelay = 1000; // Base delay: 1 second
        this.originalFetch = fetchFn.bind(window); // Bind to window to preserve context

        console.log('[SmartFetch] Initialized');
    }

    /**
     * Enhanced fetch with rate limit bypass
     */
    async fetch(url, options = {}) {
        const cacheKey = this.getCacheKey(url, options);

        // Check if we're already fetching this
        if (this.pendingRequests.has(cacheKey)) {
            console.log('[SmartFetch] Request already pending, waiting:', url);
            const sharedResponse = await this.pendingRequests.get(cacheKey);
            // Clone the response for this caller to avoid "body already read" errors
            return sharedResponse.clone();
        }

        // Create the fetch promise
        const fetchPromise = this._doFetch(url, options, cacheKey);

        // Store pending request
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
            // Check offline status first
            // IMPORTANT: navigator.onLine can be unreliable during page load
            // Only use cache if TRULY offline (not just during initialization)
            if (!navigator.onLine) {
                console.log('[SmartFetch] Browser reports offline, attempting cache:', url);
                const cached = await this.getCachedResponse(url, options);
                if (cached) {
                    return cached;
                }
                // If no cache, still try the request (navigator.onLine might be wrong)
                console.log('[SmartFetch] No cache available, attempting request despite offline status');
            }

            // Attempt fetch using ORIGINAL fetch to avoid recursion
            const response = await this.originalFetch(url, options);

            // Handle rate limiting (429)
            if (response.status === 429) {
                console.log('[SmartFetch] Rate limited (429), serving from cache:', url);
                return await this.handleRateLimited(url, options, cacheKey, response);
            }

            // Handle other errors
            if (!response.ok && response.status >= 500) {
                console.log('[SmartFetch] Server error, attempting retry:', response.status);
                return await this.handleServerError(url, options, cacheKey, response);
            }

            // Success - cache for future use
            if (response.ok) {
                await this.cacheResponse(cacheKey, response.clone());
                this.retryAttempts.delete(cacheKey);
            }

            return response;

        } catch (error) {
            console.log('[SmartFetch] Network error:', error.message);

            // Try cache on network error
            const cached = await this.getCachedResponse(url, options);
            if (cached) {
                return cached;
            }

            // No cache available, throw error
            throw error;
        }
    }

    async handleRateLimited(url, options, cacheKey, response) {
        // Try to get cached response
        const cached = await this.getCachedResponse(url, options);

        if (cached) {
            console.log('[SmartFetch] Serving stale cache due to rate limit');

            // Add custom header to indicate it's cached due to rate limit
            const headers = new Headers(cached.headers);
            headers.set('X-Served-From-Cache', 'rate-limited');
            headers.set('X-Original-Status', '429');

            return new Response(cached.body, {
                status: cached.status,
                statusText: cached.statusText,
                headers: headers
            });
        }

        // No cache available, try retry with backoff
        const retryAfter = response.headers.get('Retry-After');
        const delay = retryAfter ? parseInt(retryAfter) * 1000 : this.getRetryDelay(cacheKey);

        console.log(`[SmartFetch] No cache available, will retry in ${delay}ms`);

        // Wait before retry
        await this.sleep(delay);

        // Increment retry count
        const attempts = (this.retryAttempts.get(cacheKey) || 0) + 1;
        this.retryAttempts.set(cacheKey, attempts);

        if (attempts < this.maxRetries) {
            console.log(`[SmartFetch] Retry attempt ${attempts}/${this.maxRetries}`);
            return await this._doFetch(url, options, cacheKey);
        }

        // Max retries reached, return the 429 response
        console.log('[SmartFetch] Max retries reached, returning 429');
        return response;
    }

    async handleServerError(url, options, cacheKey, response) {
        // Try cache first
        const cached = await this.getCachedResponse(url, options);

        if (cached) {
            console.log('[SmartFetch] Serving cache due to server error');
            return cached;
        }

        // Try retry with exponential backoff
        const attempts = (this.retryAttempts.get(cacheKey) || 0) + 1;
        this.retryAttempts.set(cacheKey, attempts);

        if (attempts < this.maxRetries) {
            const delay = this.getRetryDelay(cacheKey);
            console.log(`[SmartFetch] Retrying server error in ${delay}ms (attempt ${attempts})`);

            await this.sleep(delay);
            return await this._doFetch(url, options, cacheKey);
        }

        // Max retries, return error response
        return response;
    }

    async getCachedResponse(url, options) {
        // Try service worker cache first
        if ('caches' in window) {
            try {
                const cache = await caches.open('prompt-engineer-v1.0.1-runtime');
                const cached = await cache.match(url);

                if (cached) {
                    console.log('[SmartFetch] Cache hit from service worker:', url);
                    return cached;
                }
            } catch (error) {
                console.log('[SmartFetch] Cache check failed:', error);
            }
        }

        // Try memory cache
        const cacheKey = this.getCacheKey(url, options);
        if (this.requestCache.has(cacheKey)) {
            const { response, timestamp } = this.requestCache.get(cacheKey);
            const age = Date.now() - timestamp;

            // Use cache if less than 30 minutes old
            if (age < 30 * 60 * 1000) {
                console.log('[SmartFetch] Cache hit from memory:', url);
                return response.clone();
            }
        }

        return null;
    }

    async cacheResponse(cacheKey, response) {
        // Only cache successful GET requests
        if (!response.ok || response.status !== 200) {
            return;
        }

        // Store in memory cache
        this.requestCache.set(cacheKey, {
            response: response.clone(),
            timestamp: Date.now()
        });

        // Limit memory cache size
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
        // Exponential backoff: 1s, 2s, 4s, 8s, etc.
        return this.retryDelay * Math.pow(2, attempts);
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Clear all caches
     */
    clearCache() {
        this.requestCache.clear();
        this.retryAttempts.clear();
        console.log('[SmartFetch] Cache cleared');
    }

    /**
     * Get cache statistics
     */
    getCacheStats() {
        return {
            memoryCacheSize: this.requestCache.size,
            pendingRequests: this.pendingRequests.size,
            activeRetries: this.retryAttempts.size
        };
    }
}

/**
 * Debounced Fetch
 *
 * Wrapper for SmartFetch that adds debouncing
 */
class DebouncedFetch {
    constructor(fetchFn) {
        this.smartFetch = new SmartFetch(fetchFn);
        this.debounceTimers = new Map();
        this.defaultDebounceTime = 300; // 300ms default
    }

    /**
     * Debounced fetch - waits for specified time before executing
     */
    fetch(url, options = {}, debounceTime = this.defaultDebounceTime) {
        const cacheKey = this.smartFetch.getCacheKey(url, options);

        // Clear existing timer
        if (this.debounceTimers.has(cacheKey)) {
            clearTimeout(this.debounceTimers.get(cacheKey));
        }

        // Return a promise that resolves after debounce time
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

    /**
     * Immediate fetch (no debounce)
     */
    fetchNow(url, options = {}) {
        return this.smartFetch.fetch(url, options);
    }

    /**
     * Clear all pending debounced requests
     */
    clearPending() {
        this.debounceTimers.forEach(timer => clearTimeout(timer));
        this.debounceTimers.clear();
        console.log('[DebouncedFetch] All pending requests cancelled');
    }

    /**
     * Get statistics
     */
    getStats() {
        return {
            pendingDebounced: this.debounceTimers.size,
            ...this.smartFetch.getCacheStats()
        };
    }
}

// CRITICAL: Check if originalFetch already exists (from csrf-helper.js)
// If csrf-helper.js loaded first, reuse its originalFetch to avoid conflict
if (!window._originalFetch) {
    // We're loading first, store our own reference
    window._originalFetch = window.fetch.bind(window);
    console.log('[SmartFetch] Stored originalFetch for later scripts');
} else {
    console.log('[SmartFetch] Using shared originalFetch from csrf-helper');
}

// Create global instances WITH original fetch to avoid recursion
const smartFetch = new SmartFetch(window._originalFetch);
const debouncedFetch = new DebouncedFetch(window._originalFetch);

// Make available globally
window.smartFetch = smartFetch;
window.debouncedFetch = debouncedFetch;

// Override global fetch for automatic rate limit handling
// ONLY if csrf-helper hasn't already wrapped it
if (typeof window !== 'undefined' && !window._smartFetchInstalled) {
    // Store current fetch (might already be wrapped by csrf-helper)
    const currentFetch = window.fetch;

    window.fetch = function(url, options) {
        // Only intercept API calls
        if (typeof url === 'string' && url.includes('/api/')) {
            // Use smartFetch which will eventually call originalFetch
            // This preserves any CSRF wrapping that happened before us
            return smartFetch.fetch(url, options);
        }

        // Use current fetch (which might be CSRF-wrapped) for non-API calls
        return currentFetch.call(this, url, options);
    };

    window._smartFetchInstalled = true;
    console.log('[SmartFetch] Global fetch interceptor installed (wrapping existing fetch)');
}

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { SmartFetch, DebouncedFetch };
}
