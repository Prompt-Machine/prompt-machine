// Domain Settings Service
// Centralized domain configuration management from database
// All domain configuration is stored in system_settings table and cached for performance

const { query } = require('../config/database');
const { logger } = require('../utils/logger');

class DomainSettings {
    constructor() {
        this.cache = {};
        this.cacheExpiry = {};
        this.CACHE_TTL = 5 * 60 * 1000; // 5 minutes
    }

    /**
     * Get a setting from database with caching
     * @param {string} key - Setting key
     * @param {any} defaultValue - Default value if not found (should not be used in production)
     * @returns {Promise<string>}
     */
    async getSetting(key, defaultValue = null) {
        // Check cache first
        const now = Date.now();
        if (this.cache[key] && this.cacheExpiry[key] > now) {
            return this.cache[key];
        }

        try {
            const result = await query(
                'SELECT value FROM system_settings WHERE key = $1',
                [key]
            );

            if (result.rows.length > 0) {
                const value = result.rows[0].value;
                this.cache[key] = value;
                this.cacheExpiry[key] = now + this.CACHE_TTL;
                return value;
            }

            // Log warning if no value found and default is being used
            if (defaultValue !== null) {
                logger.warn(`Setting '${key}' not found in database, using default: ${defaultValue}`);
                return defaultValue;
            }

            throw new Error(`Required setting '${key}' not found in system_settings table`);
        } catch (error) {
            logger.error(`Error fetching setting '${key}':`, error);
            if (defaultValue !== null) {
                return defaultValue;
            }
            throw error;
        }
    }

    /**
     * Get multiple settings at once
     * @param {string[]} keys - Array of setting keys
     * @returns {Promise<Object>} - Object with key-value pairs
     */
    async getSettings(keys) {
        const settings = {};
        const uncachedKeys = [];
        const now = Date.now();

        // Check cache first
        for (const key of keys) {
            if (this.cache[key] && this.cacheExpiry[key] > now) {
                settings[key] = this.cache[key];
            } else {
                uncachedKeys.push(key);
            }
        }

        // Fetch uncached settings from database
        if (uncachedKeys.length > 0) {
            try {
                const result = await query(
                    'SELECT key, value FROM system_settings WHERE key = ANY($1)',
                    [uncachedKeys]
                );

                result.rows.forEach(row => {
                    settings[row.key] = row.value;
                    this.cache[row.key] = row.value;
                    this.cacheExpiry[row.key] = now + this.CACHE_TTL;
                });
            } catch (error) {
                logger.error('Error fetching multiple settings:', error);
                throw error;
            }
        }

        return settings;
    }

    /**
     * Get the primary application domain (e.g., prompt-machine.com)
     * @returns {Promise<string>}
     */
    async getAppDomain() {
        return await this.getSetting('app_domain');
    }

    /**
     * Get the full app URL with protocol (e.g., https://app.prompt-machine.com)
     * Uses app_domain from database as-is (no prefix added)
     * @returns {Promise<string>}
     */
    async getAppUrl() {
        const domain = await this.getSetting('app_domain');
        const useSSL = await this.getSetting('use_ssl', 'true');
        const protocol = useSSL === 'true' ? 'https' : 'http';
        return `${protocol}://${domain}`;
    }

    /**
     * Get the API domain (e.g., api.prompt-machine.com)
     * @returns {Promise<string>}
     */
    async getApiDomain() {
        return await this.getSetting('api_domain');
    }

    /**
     * Get the full API URL with protocol (e.g., https://api.prompt-machine.com)
     * @param {string} path - Optional path to append (e.g., '/tools')
     * @returns {Promise<string>}
     */
    async getApiUrl(path = '') {
        const domain = await this.getSetting('api_domain');
        const useSSL = await this.getSetting('use_ssl', 'true');
        const protocol = useSSL === 'true' ? 'https' : 'http';
        return `${protocol}://${domain}${path}`;
    }

    /**
     * Get the tool deployment domain (e.g., tool.prompt-machine.com)
     * @returns {Promise<string>}
     */
    async getToolDomain() {
        return await this.getSetting('tool_domain');
    }

    /**
     * Build a complete tool URL with subdomain
     * @param {string} subdomain - Tool subdomain (e.g., 'my-tool')
     * @returns {Promise<string>} - Complete URL (e.g., https://my-tool.tool.prompt-machine.com)
     */
    async buildToolUrl(subdomain) {
        const toolDomain = await this.getSetting('tool_domain');
        const useSSL = await this.getSetting('use_ssl', 'true');
        const protocol = useSSL === 'true' ? 'https' : 'http';
        return `${protocol}://${subdomain}.${toolDomain}`;
    }

    /**
     * Get tool domain configuration (for backward compatibility with deploymentService)
     * @returns {Promise<Object>} - { domain: 'tool.prompt-machine.com', protocol: 'https' }
     */
    async getToolDomainConfig() {
        const settings = await this.getSettings(['tool_domain', 'use_ssl']);
        return {
            domain: settings.tool_domain,
            protocol: settings.use_ssl === 'true' ? 'https' : 'http'
        };
    }

    /**
     * Get all public domain settings (for frontend consumption)
     * @returns {Promise<Object>}
     */
    async getPublicSettings() {
        try {
            const result = await query(`
                SELECT key, value, type
                FROM system_settings
                WHERE is_public = true AND category = 'domains'
            `);

            const settings = {};
            result.rows.forEach(row => {
                // Convert boolean strings to actual booleans
                if (row.type === 'boolean') {
                    settings[row.key] = row.value === 'true';
                } else {
                    settings[row.key] = row.value;
                }
            });

            return settings;
        } catch (error) {
            logger.error('Error fetching public settings:', error);
            throw error;
        }
    }

    /**
     * Update a setting value
     * @param {string} key - Setting key
     * @param {any} value - New value
     * @returns {Promise<void>}
     */
    async updateSetting(key, value) {
        try {
            // Convert boolean values to strings
            const stringValue = typeof value === 'boolean' ? value.toString() : value;

            await query(
                `UPDATE system_settings
                 SET value = $1, updated_at = CURRENT_TIMESTAMP
                 WHERE key = $2`,
                [stringValue, key]
            );

            // Clear cache for this key
            delete this.cache[key];
            delete this.cacheExpiry[key];

            logger.info(`Setting '${key}' updated to: ${stringValue}`);
        } catch (error) {
            logger.error(`Error updating setting '${key}':`, error);
            throw error;
        }
    }

    /**
     * Refresh all cached settings (force reload from database)
     */
    refreshCache() {
        this.cache = {};
        this.cacheExpiry = {};
        logger.info('Domain settings cache cleared');
    }

    /**
     * Get all domain-related settings (for admin UI)
     * @returns {Promise<Array>}
     */
    async getAllDomainSettings() {
        try {
            const result = await query(`
                SELECT key, value, type, category, description, is_public
                FROM system_settings
                WHERE category = 'domains'
                ORDER BY key
            `);

            return result.rows;
        } catch (error) {
            logger.error('Error fetching all domain settings:', error);
            throw error;
        }
    }
}

// Export singleton instance
module.exports = new DomainSettings();
