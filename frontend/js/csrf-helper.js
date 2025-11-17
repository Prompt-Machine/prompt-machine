// CSRF Helper Functions
// Provides utilities for getting and including CSRF tokens in API requests

// Get CSRF token from cookie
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
            return data.csrfToken;
        }

        // Try to get from headers
        const tokenFromHeader = response.headers.get('X-CSRF-Token');
        if (tokenFromHeader) {
            return tokenFromHeader;
        }
    } catch (error) {
        console.error('Error fetching CSRF token:', error);
    }

    return null;
}

// Get CSRF token (from cookie first, then fetch if needed)
async function getCSRFToken() {
    // First try to get from cookie
    let token = getCSRFTokenFromCookie();
    if (token) {
        return token;
    }
    
    // If not in cookie, fetch a fresh one
    token = await fetchCSRFToken();
    return token;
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

                    // Ensure credentials are included
                    if (!options.credentials) {
                        options.credentials = 'include';
                    }
                } catch (error) {
                    console.error('Error adding CSRF token:', error);
                }
            }

            // Call original fetch
            return window._originalFetch.call(this, url, options);
        };

        console.log('CSRF protection enabled globally');
    }
})();

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        getCSRFToken,
        addCSRFHeaders,
        fetchWithCSRF
    };
}