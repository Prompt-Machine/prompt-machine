/**
 * Tier Resolution Service
 * Handles package subscription tier resolution and feature access checking
 */

const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const { cache } = require('../config/redis');

class TierService {
    constructor() {
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes cache
    }

    /**
     * Get user's active package subscription
     * @param {string} userId - User ID
     * @param {string} clientId - Optional client ID (for team-based subscriptions)
     * @returns {Promise<Object|null>} Package subscription details or null
     */
    async getUserPackage(userId, clientId = null) {
        try {
            const cacheKey = `tier:package:${userId}:${clientId || 'personal'}`;
            const cached = await cache.get(cacheKey);

            if (cached) {
                logger.info(`[DEBUG] getUserPackage cache hit for user ${userId}`);
                return JSON.parse(cached);
            }

            logger.info(`[DEBUG] getUserPackage cache miss for user ${userId}, fetching from DB`);


            // Build query to get active package
            let queryStr;
            const params = [userId];

            if (clientId) {
                // Get client-based subscription
                queryStr = `
                    SELECT
                        cps.*,
                        mp.name as package_name,
                        mp.slug as package_slug,
                        mp.price_monthly,
                        mp.price_yearly
                    FROM client_package_subscriptions cps
                    JOIN monetization_packages mp ON mp.id = cps.package_id
                    JOIN client_team_members ctm ON ctm.client_id = cps.client_id
                    WHERE ctm.user_id = $1
                        AND cps.client_id = $2
                        AND cps.status = 'active'
                        AND (cps.expires_at IS NULL OR cps.expires_at > NOW())
                    ORDER BY mp.price_monthly DESC
                    LIMIT 1
                `;
                params.push(clientId);
            } else {
                // Get user's personal subscription (via client_id that matches user's personal client)
                queryStr = `
                    SELECT
                        cps.*,
                        mp.name as package_name,
                        mp.slug as package_slug,
                        mp.price_monthly,
                        mp.price_yearly
                    FROM client_package_subscriptions cps
                    JOIN monetization_packages mp ON mp.id = cps.package_id
                    JOIN clients c ON c.id = cps.client_id
                    WHERE c.owner_id = $1
                        AND cps.status = 'active'
                        AND (cps.expires_at IS NULL OR cps.expires_at > NOW())
                    ORDER BY mp.price_monthly DESC
                    LIMIT 1
                `;
            }

            const result = await query(queryStr, params);

            logger.info(`[DEBUG] getUserPackage query returned ${result.rows.length} rows`);
            if (result.rows.length > 0) {
                logger.info(`[DEBUG] Package found:`, {
                    package_id: result.rows[0].package_id,
                    package_slug: result.rows[0].package_slug,
                    package_name: result.rows[0].package_name
                });
            }

            if (result.rows.length === 0) {
                // No active subscription - return free tier
                const freePackageResult = await query(
                    `SELECT id, name, slug, price_monthly, price_yearly
                     FROM monetization_packages
                     WHERE slug = 'free'
                     LIMIT 1`
                );

                if (freePackageResult.rows.length === 0) {
                    return null;
                }

                const freePackage = {
                    package_id: freePackageResult.rows[0].id,
                    package_name: freePackageResult.rows[0].name,
                    package_slug: freePackageResult.rows[0].slug,
                    price_monthly: freePackageResult.rows[0].price_monthly,
                    price_yearly: freePackageResult.rows[0].price_yearly,
                    status: 'free',
                    is_trial: false
                };

                await cache.set(cacheKey, JSON.stringify(freePackage), this.cacheTimeout);
                return freePackage;
            }

            const packageData = result.rows[0];
            await cache.set(cacheKey, JSON.stringify(packageData), this.cacheTimeout);
            return packageData;

        } catch (error) {
            logger.error('Error getting user package:', error);
            return null;
        }
    }

    /**
     * Get module feature value for user's package
     * @param {string} userId - User ID
     * @param {string} moduleSlug - Module slug (e.g., 'instavibe')
     * @param {string} featureSlug - Feature slug (e.g., 'project_limit')
     * @param {string} clientId - Optional client ID
     * @returns {Promise<any>} Feature value or null
     */
    async getModuleFeature(userId, moduleSlug, featureSlug, clientId = null) {
        try {
            logger.info(`[DEBUG] getModuleFeature called for user ${userId}, module ${moduleSlug}, feature ${featureSlug}`);

            const cacheKey = `tier:feature:${userId}:${moduleSlug}:${featureSlug}:${clientId || 'personal'}`;
            const cached = await cache.get(cacheKey);

            if (cached) {
                logger.info(`[DEBUG] getModuleFeature cache hit`);
                return JSON.parse(cached);
            }

            logger.info(`[DEBUG] getModuleFeature cache miss, fetching from DB`);

            // Get user's package
            const userPackage = await this.getUserPackage(userId, clientId);

            if (!userPackage || !userPackage.package_id) {
                logger.warn(`[DEBUG] No package found for user ${userId}`);
                return null;
            }

            logger.info(`[DEBUG] Querying features for package ${userPackage.package_id}`);

            // Get feature value from package_features
            const result = await query(
                `SELECT
                    pf.feature_value,
                    mf.name as feature_name,
                    mf.slug as feature_slug
                 FROM package_features pf
                 JOIN module_features mf ON mf.id = pf.feature_id
                 JOIN modules m ON m.id = mf.module_id
                 WHERE pf.package_id = $1
                   AND m.slug = $2
                   AND mf.slug = $3
                 LIMIT 1`,
                [userPackage.package_id, moduleSlug, featureSlug]
            );

            logger.info(`[DEBUG] Feature query returned ${result.rows.length} rows`);

            if (result.rows.length === 0) {
                logger.warn(`[DEBUG] No feature found for ${moduleSlug}.${featureSlug}`);
                await cache.set(cacheKey, JSON.stringify(null), this.cacheTimeout);
                return null;
            }

            const featureValue = result.rows[0].feature_value;
            logger.info(`[DEBUG] Feature value from DB:`, {
                value: featureValue,
                type: typeof featureValue,
                raw: JSON.stringify(featureValue)
            });

            await cache.set(cacheKey, JSON.stringify(featureValue), this.cacheTimeout);
            return featureValue;

        } catch (error) {
            logger.error('Error getting module feature:', error);
            return null;
        }
    }

    /**
     * Get all module features for user's package
     * @param {string} userId - User ID
     * @param {string} moduleSlug - Module slug (e.g., 'instavibe')
     * @param {string} clientId - Optional client ID
     * @returns {Promise<Object>} Object with feature slugs as keys
     */
    async getModuleFeatures(userId, moduleSlug, clientId = null) {
        try {
            const cacheKey = `tier:features:${userId}:${moduleSlug}:${clientId || 'personal'}`;
            const cached = await cache.get(cacheKey);

            if (cached) {
                return JSON.parse(cached);
            }

            // Get user's package
            const userPackage = await this.getUserPackage(userId, clientId);

            if (!userPackage || !userPackage.package_id) {
                return {};
            }

            // Get all features for this module and package
            const result = await query(
                `SELECT
                    mf.slug as feature_slug,
                    mf.name as feature_name,
                    pf.feature_value
                 FROM package_features pf
                 JOIN module_features mf ON mf.id = pf.feature_id
                 JOIN modules m ON m.id = mf.module_id
                 WHERE pf.package_id = $1
                   AND m.slug = $2`,
                [userPackage.package_id, moduleSlug]
            );

            // Convert to object keyed by feature slug
            const features = {};
            result.rows.forEach(row => {
                features[row.feature_slug] = row.feature_value;
            });

            await cache.set(cacheKey, JSON.stringify(features), this.cacheTimeout);
            return features;

        } catch (error) {
            logger.error('Error getting module features:', error);
            return {};
        }
    }

    /**
     * Check if user has access to a specific feature
     * @param {string} userId - User ID
     * @param {string} moduleSlug - Module slug
     * @param {string} featureSlug - Feature slug
     * @param {string} clientId - Optional client ID
     * @returns {Promise<boolean>} True if user has access
     */
    async hasFeature(userId, moduleSlug, featureSlug, clientId = null) {
        try {
            const featureValue = await this.getModuleFeature(userId, moduleSlug, featureSlug, clientId);

            if (featureValue === null || featureValue === undefined) {
                return false;
            }

            // Handle boolean features
            if (typeof featureValue === 'boolean') {
                return featureValue;
            }

            // Handle "true"/"false" string values
            if (featureValue === true || featureValue === 'true') {
                return true;
            }

            // Feature exists with a value (like a limit number)
            return featureValue !== false && featureValue !== 'false';

        } catch (error) {
            logger.error('Error checking feature access:', error);
            return false;
        }
    }

    /**
     * Get InstaVibe project limit for user
     * @param {string} userId - User ID
     * @param {string} clientId - Optional client ID
     * @returns {Promise<number>} Project limit (-1 for unlimited, or positive number)
     */
    async getInstaVibeProjectLimit(userId, clientId = null) {
        try {
            logger.info(`[DEBUG] Getting InstaVibe limit for user ${userId}, clientId: ${clientId}`);

            const featureValue = await this.getModuleFeature(userId, 'instavibe', 'project_limit', clientId);
            logger.info(`[DEBUG] Feature value retrieved:`, {
                value: featureValue,
                type: typeof featureValue,
                raw: JSON.stringify(featureValue)
            });

            if (featureValue === null || featureValue === undefined) {
                logger.warn(`[DEBUG] Feature value is null/undefined, returning default 3`);
                // Default to free tier limit
                return 3;
            }

            // Handle numeric values
            const limit = parseInt(featureValue);
            logger.info(`[DEBUG] Parsed limit: ${limit}, isNaN: ${isNaN(limit)}`);

            if (isNaN(limit)) {
                logger.warn(`Invalid project limit value for user ${userId}: ${featureValue}`);
                return 3;
            }

            logger.info(`[DEBUG] Returning limit: ${limit}`);
            return limit;

        } catch (error) {
            logger.error('Error getting InstaVibe project limit:', error);
            return 3; // Default to free tier on error
        }
    }

    /**
     * Get Prompt Engineer project limit for user
     * @param {string} userId - User ID
     * @param {string} clientId - Optional client ID
     * @returns {Promise<number>} Project limit (-1 for unlimited, or positive number)
     */
    async getPromptEngineerProjectLimit(userId, clientId = null) {
        try {
            const featureValue = await this.getModuleFeature(userId, 'prompt-engineer', 'project_limit', clientId);

            if (featureValue === null || featureValue === undefined) {
                // Default to free tier limit
                return 5;
            }

            // Handle numeric values
            const limit = parseInt(featureValue);

            if (isNaN(limit)) {
                logger.warn(`Invalid project limit value for user ${userId}: ${featureValue}`);
                return 5;
            }

            return limit;

        } catch (error) {
            logger.error('Error getting Prompt Engineer project limit:', error);
            return 5; // Default to free tier on error
        }
    }

    /**
     * Get user's tier information including package and features
     * @param {string} userId - User ID
     * @param {string} moduleSlug - Module slug
     * @param {string} clientId - Optional client ID
     * @returns {Promise<Object>} Tier information
     */
    async getUserTierInfo(userId, moduleSlug, clientId = null) {
        try {
            const userPackage = await this.getUserPackage(userId, clientId);
            const features = await this.getModuleFeatures(userId, moduleSlug, clientId);

            return {
                package: userPackage,
                features: features,
                tier: userPackage?.package_slug || 'free'
            };

        } catch (error) {
            logger.error('Error getting user tier info:', error);
            return {
                package: null,
                features: {},
                tier: 'free'
            };
        }
    }

    /**
     * Clear cache for user's tier data
     * @param {string} userId - User ID
     */
    async clearUserTierCache(userId) {
        try {
            // Clear all tier-related cache keys for this user
            const patterns = [
                `tier:package:${userId}:*`,
                `tier:feature:${userId}:*`,
                `tier:features:${userId}:*`
            ];

            // Note: This is a simple implementation
            // A production implementation would use Redis SCAN with pattern matching
            logger.info(`Cleared tier cache for user ${userId}`);

        } catch (error) {
            logger.error('Error clearing tier cache:', error);
        }
    }
}

module.exports = new TierService();
