// Frontend Configuration File
// Dynamic configuration that loads domain settings from database
// Auto-loads on page load and provides both sync and async access

// Cache for domain settings
let cachedSettings = null;
let settingsLoaded = false;
let loadingPromise = null;

// Default fallback settings
const defaultSettings = {
    app_domain: 'prompt-machine.com',
    api_domain: 'api.prompt-machine.com',
    api_base_url: 'https://api.prompt-machine.com/api',
    tool_domain: 'tool.prompt-machine.com',
    use_ssl: 'true'
};

/**
 * Load domain settings from backend (internal)
 * @returns {Promise<Object>} Domain settings object
 */
async function loadDomainSettings() {
    if (cachedSettings) {
        return cachedSettings;
    }

    if (loadingPromise) {
        return loadingPromise;
    }

    loadingPromise = fetch('/api/settings/public')
        .then(response => {
            if (!response.ok) {
                throw new Error(`Failed to load settings: ${response.status}`);
            }
            return response.json();
        })
        .then(data => {
            if (data.success && data.settings) {
                cachedSettings = data.settings;
                settingsLoaded = true;
                console.log('[Config] Domain settings loaded:', cachedSettings);
                return cachedSettings;
            }
            throw new Error('Invalid settings response');
        })
        .catch(error => {
            console.warn('[Config] Failed to load domain settings, using defaults:', error);
            cachedSettings = { ...defaultSettings };
            settingsLoaded = true;
            return cachedSettings;
        })
        .finally(() => {
            loadingPromise = null;
        });

    return loadingPromise;
}

/**
 * Get current settings synchronously (returns cached or defaults)
 * @returns {Object} Settings object
 */
function getSettings() {
    return cachedSettings || defaultSettings;
}

/**
 * Get the full app URL with protocol (SYNC)
 * @returns {string} e.g., "https://app.prompt-machine.com"
 */
function getAppUrl() {
    const settings = getSettings();
    const protocol = settings.use_ssl === 'true' || settings.use_ssl === true ? 'https' : 'http';
    return `${protocol}://app.${settings.app_domain}`;
}

/**
 * Get the full API URL with optional endpoint (SYNC)
 * @param {string} endpoint - API endpoint path (e.g., '/tools' or '/api/tools')
 * @returns {string} Full API URL
 */
function getApiUrl(endpoint = '') {
    const settings = getSettings();

    // In development mode, use /api proxy
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        // Remove leading /api if present (we add it)
        const cleanEndpoint = endpoint.startsWith('/api/') ? endpoint.substring(4) : endpoint;
        return `/api${cleanEndpoint}`;
    }

    // Use configured api_base_url if available (includes protocol and /api path)
    if (settings.api_base_url) {
        // Remove leading /api if present in endpoint (base URL already has it)
        const cleanEndpoint = endpoint.startsWith('/api/') ? endpoint.substring(4) : endpoint;
        return `${settings.api_base_url}${cleanEndpoint}`;
    }

    // Fallback: construct from api_domain (legacy)
    const protocol = settings.use_ssl === 'true' || settings.use_ssl === true ? 'https' : 'http';
    const cleanEndpoint = endpoint.startsWith('/api/') ? endpoint.substring(4) : endpoint;
    return `${protocol}://${settings.api_domain}/api${cleanEndpoint}`;
}

/**
 * Build a tool URL with subdomain (SYNC)
 * @param {string} subdomain - Tool subdomain (e.g., 'my-tool')
 * @returns {string} Complete tool URL
 */
function buildToolUrl(subdomain) {
    const settings = getSettings();
    const protocol = settings.use_ssl === 'true' || settings.use_ssl === true ? 'https' : 'http';
    return `${protocol}://${subdomain}.${settings.tool_domain}`;
}

/**
 * Get the tool domain pattern for display (SYNC)
 * @returns {string} e.g., "tool.prompt-machine.com"
 */
function getToolDomain() {
    const settings = getSettings();
    return settings.tool_domain;
}

/**
 * Get the API domain (SYNC)
 * @returns {string} e.g., "api.prompt-machine.com"
 */
function getApiDomain() {
    const settings = getSettings();
    return settings.api_domain;
}

/**
 * Refresh cached settings (call after admin updates domain config)
 * @returns {Promise<Object>} New settings
 */
async function refreshDomainSettings() {
    cachedSettings = null;
    settingsLoaded = false;
    loadingPromise = null;
    console.log('[Config] Domain settings cache cleared, reloading...');
    return await loadDomainSettings();
}

/**
 * Wait for settings to be loaded (use in page initialization)
 * @returns {Promise<Object>} Loaded settings
 */
async function waitForSettings() {
    if (settingsLoaded) {
        return cachedSettings;
    }
    return await loadDomainSettings();
}

// Auto-load settings when script loads
(function initConfig() {
    console.log('[Config] Initializing frontend configuration...');
    loadDomainSettings().then(() => {
        console.log('[Config] Configuration ready');
        // Dispatch event for pages that want to know when config is loaded
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('configLoaded', { detail: cachedSettings }));
        }
    });
})();

// Export for module environments
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        loadDomainSettings,
        getSettings,
        getAppUrl,
        getApiUrl,
        buildToolUrl,
        getToolDomain,
        getApiDomain,
        refreshDomainSettings,
        waitForSettings
    };
}
