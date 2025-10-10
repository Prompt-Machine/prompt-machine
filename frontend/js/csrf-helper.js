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

// Fetch a fresh CSRF token from the API
async function fetchCSRFToken() {
    try {
        const response = await fetch(`${window.API_BASE_URL || 'http://localhost:3001'}/api/auth/csrf-token`, {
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

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        getCSRFToken,
        addCSRFHeaders,
        fetchWithCSRF
    };
}