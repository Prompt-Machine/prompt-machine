/**
 * Permission Context
 * Manages user permissions and tier information on the frontend
 */

// Prevent duplicate execution if script is loaded multiple times
if (typeof PermissionContext === 'undefined') {

class PermissionContext {
    constructor() {
        this.permissions = {};
        this.tier = null;
        this.loaded = false;
        this.loading = false;
        this.loadPromise = null;
    }

    /**
     * Load user permissions from API
     * @returns {Promise<boolean>} Success status
     */
    async load() {
        // If already loaded or loading, return existing promise
        if (this.loaded) {
            return true;
        }
        if (this.loading) {
            return this.loadPromise;
        }

        this.loading = true;
        this.loadPromise = this._loadFromAPI();

        return this.loadPromise;
    }

    async _loadFromAPI() {
        try {
            const token = localStorage.getItem('token');
            if (!token) {
                console.log('No auth token found, skipping permission load');
                this.loaded = false;
                this.loading = false;
                return false;
            }

            const response = await fetch('/api/user/permissions', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                const data = await response.json();

                // Convert permissions array to object for quick lookup
                this.permissions = data.permissions.reduce((acc, perm) => {
                    acc[perm.module_key] = perm.granted;
                    return acc;
                }, {});

                this.tier = data.tier;
                this.loaded = true;
                this.loading = false;

                // Dispatch event that permissions are loaded
                window.dispatchEvent(new CustomEvent('permissionsLoaded', {
                    detail: { permissions: this.permissions, tier: this.tier }
                }));

                console.log('Permissions loaded:', {
                    tier: this.tier?.name,
                    moduleCount: Object.keys(this.permissions).length
                });

                return true;
            } else {
                console.error('Failed to load permissions:', response.status);
                this.loaded = false;
                this.loading = false;
                return false;
            }
        } catch (error) {
            console.error('Failed to load permissions:', error);
            this.loaded = false;
            this.loading = false;
            return false;
        }
    }

    /**
     * Check if user has a specific permission
     * @param {string} moduleKey - Module key (e.g., 'instavibe.advanced_ai')
     * @returns {boolean}
     */
    has(moduleKey) {
        if (!this.loaded) {
            console.warn('Permissions not loaded yet, returning false for:', moduleKey);
            return false;
        }
        return this.permissions[moduleKey] === true;
    }

    /**
     * Check if user has ANY of the specified permissions
     * @param {...string} moduleKeys - Module keys to check
     * @returns {boolean}
     */
    any(...moduleKeys) {
        return moduleKeys.some(key => this.has(key));
    }

    /**
     * Check if user has ALL of the specified permissions
     * @param {...string} moduleKeys - Module keys to check
     * @returns {boolean}
     */
    all(...moduleKeys) {
        return moduleKeys.every(key => this.has(key));
    }

    /**
     * Get current tier information
     * @returns {Object|null}
     */
    getTier() {
        return this.tier;
    }

    /**
     * Get tier name
     * @returns {string|null}
     */
    getTierName() {
        return this.tier?.name || null;
    }

    /**
     * Get tier display name
     * @returns {string|null}
     */
    getTierDisplayName() {
        return this.tier?.display_name || null;
    }

    /**
     * Check if permissions are loaded
     * @returns {boolean}
     */
    isLoaded() {
        return this.loaded;
    }

    /**
     * Reload permissions from API
     * @returns {Promise<boolean>}
     */
    async reload() {
        this.loaded = false;
        this.loading = false;
        this.loadPromise = null;
        return this.load();
    }

    /**
     * Clear loaded permissions (useful for logout)
     */
    clear() {
        this.permissions = {};
        this.tier = null;
        this.loaded = false;
        this.loading = false;
        this.loadPromise = null;
    }

    /**
     * Get all granted permissions
     * @returns {Array<string>} Array of module keys
     */
    getGrantedPermissions() {
        return Object.keys(this.permissions).filter(key => this.permissions[key]);
    }

    /**
     * Check multiple permissions at once
     * @param {Array<string>} moduleKeys - Module keys to check
     * @returns {Object} Map of moduleKey -> boolean
     */
    checkMultiple(moduleKeys) {
        const results = {};
        moduleKeys.forEach(key => {
            results[key] = this.has(key);
        });
        return results;
    }
}

} // End of duplicate execution check

// Create global instance (only if it doesn't already exist)
if (!window.permissionContext) {
    window.permissionContext = new PermissionContext();
}

// Auto-load on DOM ready if user is logged in
document.addEventListener('DOMContentLoaded', async () => {
    if (localStorage.getItem('token')) {
        await window.permissionContext.load();
    }
});

// Reload on login
window.addEventListener('userLoggedIn', async () => {
    await window.permissionContext.reload();
});

// Clear on logout
window.addEventListener('userLoggedOut', () => {
    window.permissionContext.clear();
});
