// CSRF Helper Functions
// Provides utilities for getting and including CSRF tokens in API requests

// In-memory cache for CSRF token (needed because cookie is httpOnly)
let cachedCSRFToken = null;
let tokenFetchPromise = null;

// Get CSRF token from cookie (may not work if httpOnly)
function getCSRFTokenFromCookie() {
    const cookies = document.cookie.split(';');
    for (let cookie of cookies) {
        const [name, value] = cookie.trim().split('=');
        if (name === 'csrf-token') {
            return value;
        }
    }
    return null;
}

// Store reference to original fetch before wrapper is applied
// Use a shared global reference to avoid conflicts with other fetch wrappers (like smart-fetch.js)
if (!window._originalFetch) {
    // We're the first to wrap fetch, store the original
    window._originalFetch = window.fetch;
}

// Fetch a fresh CSRF token from the API
async function fetchCSRFToken() {
    // If we're already fetching, wait for that to complete
    if (tokenFetchPromise) {
        return tokenFetchPromise;
    }

    tokenFetchPromise = (async () => {
        try {
            // Use getApiUrl if available, otherwise construct URL
            let url;
            if (typeof getApiUrl === 'function') {
                url = getApiUrl('/auth/csrf-token');
            } else {
                // Fallback: construct from window location
                const protocol = window.location.protocol;
                const hostname = window.location.hostname;
                const port = window.location.port;
                const baseUrl = port ? `${protocol}//${hostname}:${port}` : `${protocol}//${hostname}`;
                url = `${baseUrl}/api/auth/csrf-token`;
            }

            // Use original fetch to avoid recursion with our wrapper
            const response = await window._originalFetch(url, {
                method: 'GET',
                credentials: 'include'
            });

            if (response.ok) {
                const data = await response.json();
                // Cache the token in memory
                cachedCSRFToken = data.csrfToken;
                return data.csrfToken;
            }

            // Try to get from headers
            const tokenFromHeader = response.headers.get('X-CSRF-Token');
            if (tokenFromHeader) {
                cachedCSRFToken = tokenFromHeader;
                return tokenFromHeader;
            }
        } catch (error) {
            console.error('Error fetching CSRF token:', error);
        } finally {
            tokenFetchPromise = null;
        }

        return null;
    })();

    return tokenFetchPromise;
}

// Get CSRF token (from cache/cookie first, then fetch if needed)
async function getCSRFToken() {
    // First try cached token
    if (cachedCSRFToken) {
        return cachedCSRFToken;
    }

    // Try to get from cookie (may not work if httpOnly)
    let token = getCSRFTokenFromCookie();
    if (token) {
        cachedCSRFToken = token;
        return token;
    }

    // If not available, fetch a fresh one
    token = await fetchCSRFToken();
    return token;
}

// Clear cached token (call this on logout or when token is rejected)
function clearCSRFToken() {
    cachedCSRFToken = null;
}

// Add CSRF token to fetch headers
async function addCSRFHeaders(headers = {}) {
    const csrfToken = await getCSRFToken();
    if (csrfToken) {
        headers['x-csrf-token'] = csrfToken;
    }
    return headers;
}

// Enhanced fetch with CSRF token
async function fetchWithCSRF(url, options = {}) {
    // Methods that need CSRF protection
    const protectedMethods = ['POST', 'PUT', 'DELETE', 'PATCH'];
    
    if (protectedMethods.includes(options.method?.toUpperCase())) {
        options.headers = await addCSRFHeaders(options.headers || {});
    }
    
    // Always include credentials for CSRF cookies
    options.credentials = 'include';
    
    return fetch(url, options);
}

// Global fetch wrapper to automatically add CSRF tokens
(function() {
    if (typeof window !== 'undefined') {
        // Override global fetch (window._originalFetch is already stored above)
        window.fetch = async function(url, options = {}) {
            // Methods that need CSRF protection
            const protectedMethods = ['POST', 'PUT', 'DELETE', 'PATCH'];

            // Only add CSRF for API calls (not external URLs)
            const isApiCall = typeof url === 'string' && (url.startsWith('/api/') || url.includes('/api/'));

            // CRITICAL: Always include credentials for ALL API calls (not just protected methods)
            // This ensures CSRF cookies are sent with GET requests too, preventing token regeneration
            if (isApiCall && !options.credentials) {
                options.credentials = 'include';
            }

            if (isApiCall && protectedMethods.includes(options.method?.toUpperCase())) {
                try {
                    // Get CSRF token
                    const csrfToken = await getCSRFToken();

                    // Add CSRF token to headers
                    options.headers = options.headers || {};
                    if (csrfToken) {
                        if (options.headers instanceof Headers) {
                            options.headers.set('x-csrf-token', csrfToken);
                        } else {
                            options.headers['x-csrf-token'] = csrfToken;
                        }
                    }
                } catch (error) {
                    console.error('Error adding CSRF token:', error);
                }
            }

            // Call original fetch
            let response = await window._originalFetch.call(this, url, options);

            // If we get a CSRF error, clear the cached token and retry once
            if (response.status === 403 && isApiCall && protectedMethods.includes(options.method?.toUpperCase())) {
                try {
                    const errorData = await response.clone().json();
                    if (errorData.error === 'CSRF token invalid' || errorData.error === 'CSRF token missing') {
                        console.log('CSRF token expired, refreshing...');
                        clearCSRFToken();

                        // Fetch a new token
                        const newToken = await fetchCSRFToken();

                        if (newToken) {
                            // Update headers with new token
                            if (options.headers instanceof Headers) {
                                options.headers.set('x-csrf-token', newToken);
                            } else {
                                options.headers['x-csrf-token'] = newToken;
                            }

                            // Retry the request
                            response = await window._originalFetch.call(this, url, options);
                        }
                    }
                } catch (e) {
                    // Ignore parse errors, return original response
                }
            }

            // Update cached token from response header if present
            const newToken = response.headers.get('X-CSRF-Token');
            if (newToken) {
                cachedCSRFToken = newToken;
            }

            return response;
        };

        console.log('CSRF protection enabled globally');
    }
})();

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        getCSRFToken,
        addCSRFHeaders,
        fetchWithCSRF,
        clearCSRFToken
    };
}