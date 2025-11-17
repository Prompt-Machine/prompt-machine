// Feature Access Utility
// Provides functions to check module/feature access based on client package subscriptions

const { query } = require('../config/database');
const { logger } = require('./logger');

/**
 * Check if a client has access to a specific module
 * @param {string} clientId - The client UUID
 * @param {string} moduleSlug - The module slug
 * @returns {Promise<boolean>} - True if client has access, false otherwise
 */
async function hasModuleAccess(clientId, moduleSlug) {
    try {
        if (!clientId || !moduleSlug) {
            return false;
        }

        // Check if client has an active package subscription that includes this module
        const result = await query(`
            SELECT pm.is_enabled
            FROM client_package_subscriptions cps
            JOIN package_modules pm ON pm.package_id = cps.package_id
            JOIN modules m ON m.id = pm.module_id
            WHERE cps.client_id = $1 
                AND m.slug = $2
                AND cps.status = 'active'
                AND (cps.expires_at IS NULL OR cps.expires_at > NOW())
                AND m.is_active = true
            LIMIT 1
        `, [clientId, moduleSlug]);

        return result.rows.length > 0 && result.rows[0].is_enabled === true;
    } catch (error) {
        logger.error('Error checking module access:', error);
        return false;
    }
}

/**
 * Get feature value for a client based on their package subscription
 * @param {string} clientId - The client UUID
 * @param {string} moduleSlug - The module slug
 * @param {string} featureSlug - The feature slug
 * @returns {Promise<any>} - The feature value or null if not found
 */
async function getFeatureValue(clientId, moduleSlug, featureSlug) {
    try {
        if (!clientId || !moduleSlug || !featureSlug) {
            return null;
        }

        // Query to get the feature value from the client's active package
        const result = await query(`
            SELECT pf.feature_value
            FROM client_package_subscriptions cps
            JOIN package_features pf ON pf.package_id = cps.package_id
            JOIN module_features mf ON mf.id = pf.feature_id
            JOIN modules m ON m.id = mf.module_id
            WHERE cps.client_id = $1 
                AND m.slug = $2 
                AND mf.slug = $3
                AND cps.status = 'active'
                AND (cps.expires_at IS NULL OR cps.expires_at > NOW())
                AND m.is_active = true
                AND mf.is_active = true
            LIMIT 1
        `, [clientId, moduleSlug, featureSlug]);

        if (result.rows.length > 0) {
            return result.rows[0].feature_value;
        }

        // If no specific value found, check for default value in feature settings
        const defaultResult = await query(`
            SELECT mf.settings
            FROM module_features mf
            JOIN modules m ON m.id = mf.module_id
            WHERE m.slug = $1 AND mf.slug = $2
                AND m.is_active = true
                AND mf.is_active = true
            LIMIT 1
        `, [moduleSlug, featureSlug]);

        if (defaultResult.rows.length > 0 && defaultResult.rows[0].settings?.default_value !== undefined) {
            return defaultResult.rows[0].settings.default_value;
        }

        return null;
    } catch (error) {
        logger.error('Error getting feature value:', error);
        return null;
    }
}

/**
 * Get all features and their values for a client's current package
 * @param {string} clientId - The client UUID
 * @returns {Promise<Object>} - Object containing all features grouped by module
 */
async function getClientFeatures(clientId) {
    try {
        if (!clientId) {
            return {};
        }

        // Get all features for the client's active package subscription
        const result = await query(`
            SELECT 
                m.id as module_id,
                m.name as module_name,
                m.slug as module_slug,
                m.description as module_description,
                m.icon as module_icon,
                mf.id as feature_id,
                mf.name as feature_name,
                mf.slug as feature_slug,
                mf.description as feature_description,
                mf.feature_type,
                pf.feature_value,
                mf.settings
            FROM client_package_subscriptions cps
            JOIN package_modules pm ON pm.package_id = cps.package_id
            JOIN modules m ON m.id = pm.module_id
            LEFT JOIN module_features mf ON mf.module_id = m.id AND mf.is_active = true
            LEFT JOIN package_features pf ON pf.package_id = cps.package_id AND pf.feature_id = mf.id
            WHERE cps.client_id = $1 
                AND cps.status = 'active'
                AND (cps.expires_at IS NULL OR cps.expires_at > NOW())
                AND pm.is_enabled = true
                AND m.is_active = true
            ORDER BY m.slug, mf.slug
        `, [clientId]);

        // Group features by module
        const features = {};
        for (const row of result.rows) {
            if (!features[row.module_slug]) {
                features[row.module_slug] = {
                    id: row.module_id,
                    name: row.module_name,
                    slug: row.module_slug,
                    description: row.module_description,
                    icon: row.module_icon,
                    features: {}
                };
            }

            if (row.feature_id) {
                // Use feature_value if available, otherwise use default from settings
                let value = row.feature_value;
                if (value === null && row.settings?.default_value !== undefined) {
                    value = row.settings.default_value;
                }

                features[row.module_slug].features[row.feature_slug] = {
                    id: row.feature_id,
                    name: row.feature_name,
                    slug: row.feature_slug,
                    description: row.feature_description,
                    type: row.feature_type,
                    value: value
                };
            }
        }

        return features;
    } catch (error) {
        logger.error('Error getting client features:', error);
        return {};
    }
}

/**
 * Check if a specific feature is enabled for a client
 * @param {string} clientId - The client UUID
 * @param {string} moduleSlug - The module slug
 * @param {string} featureSlug - The feature slug
 * @returns {Promise<boolean>} - True if feature is enabled, false otherwise
 */
async function isFeatureEnabled(clientId, moduleSlug, featureSlug) {
    try {
        const value = await getFeatureValue(clientId, moduleSlug, featureSlug);
        
        // Handle different feature types
        if (value === null || value === undefined) {
            return false;
        }
        
        // For boolean features
        if (typeof value === 'boolean') {
            return value;
        }
        
        // For numeric features, non-zero is considered enabled
        if (typeof value === 'number') {
            return value > 0;
        }
        
        // For array/list features, non-empty is considered enabled
        if (Array.isArray(value)) {
            return value.length > 0;
        }
        
        // For object features, check if it's not empty
        if (typeof value === 'object') {
            return Object.keys(value).length > 0;
        }
        
        // For string features, non-empty is considered enabled
        if (typeof value === 'string') {
            return value.trim().length > 0;
        }
        
        return false;
    } catch (error) {
        logger.error('Error checking if feature is enabled:', error);
        return false;
    }
}

/**
 * Get package details for a client
 * @param {string} clientId - The client UUID
 * @returns {Promise<Object|null>} - Package details or null if no active subscription
 */
async function getClientPackage(clientId) {
    try {
        if (!clientId) {
            return null;
        }

        const result = await query(`
            SELECT 
                mp.id,
                mp.name,
                mp.slug,
                mp.description,
                mp.price_monthly,
                mp.price_yearly,
                cps.status,
                cps.started_at,
                cps.expires_at,
                cps.trial_ends_at
            FROM client_package_subscriptions cps
            JOIN monetization_packages mp ON mp.id = cps.package_id
            WHERE cps.client_id = $1 
                AND cps.status IN ('active', 'trial')
                AND (cps.expires_at IS NULL OR cps.expires_at > NOW())
            ORDER BY cps.created_at DESC
            LIMIT 1
        `, [clientId]);

        return result.rows.length > 0 ? result.rows[0] : null;
    } catch (error) {
        logger.error('Error getting client package:', error);
        return null;
    }
}

/**
 * Compare two packages and get feature differences
 * @param {string} packageId1 - First package UUID
 * @param {string} packageId2 - Second package UUID
 * @returns {Promise<Object>} - Object containing feature differences
 */
async function comparePackages(packageId1, packageId2) {
    try {
        // Get features for both packages
        const featuresQuery = `
            SELECT 
                pf.package_id,
                m.slug as module_slug,
                m.name as module_name,
                mf.slug as feature_slug,
                mf.name as feature_name,
                mf.feature_type,
                pf.feature_value
            FROM package_features pf
            JOIN module_features mf ON mf.id = pf.feature_id
            JOIN modules m ON m.id = mf.module_id
            WHERE pf.package_id IN ($1, $2)
                AND m.is_active = true
                AND mf.is_active = true
            ORDER BY m.slug, mf.slug
        `;

        const result = await query(featuresQuery, [packageId1, packageId2]);

        // Organize features by package
        const package1Features = {};
        const package2Features = {};

        for (const row of result.rows) {
            const key = `${row.module_slug}.${row.feature_slug}`;
            const feature = {
                module_name: row.module_name,
                feature_name: row.feature_name,
                feature_type: row.feature_type,
                value: row.feature_value
            };

            if (row.package_id === packageId1) {
                package1Features[key] = feature;
            } else {
                package2Features[key] = feature;
            }
        }

        // Find differences
        const differences = {
            only_in_package1: {},
            only_in_package2: {},
            different_values: {}
        };

        // Features only in package 1
        for (const key in package1Features) {
            if (!package2Features[key]) {
                differences.only_in_package1[key] = package1Features[key];
            } else if (JSON.stringify(package1Features[key].value) !== JSON.stringify(package2Features[key].value)) {
                differences.different_values[key] = {
                    package1: package1Features[key],
                    package2: package2Features[key]
                };
            }
        }

        // Features only in package 2
        for (const key in package2Features) {
            if (!package1Features[key]) {
                differences.only_in_package2[key] = package2Features[key];
            }
        }

        return differences;
    } catch (error) {
        logger.error('Error comparing packages:', error);
        return {
            only_in_package1: {},
            only_in_package2: {},
            different_values: {}
        };
    }
}

module.exports = {
    hasModuleAccess,
    getFeatureValue,
    getClientFeatures,
    isFeatureEnabled,
    getClientPackage,
    comparePackages
};