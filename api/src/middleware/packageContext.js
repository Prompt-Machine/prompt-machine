// Package Context Middleware
// Assigns package to request based on authentication status and user type

const { query } = require('../config/database');
const { logger } = require('../utils/logger');

// Cache for anonymous package (load once, reuse)
let anonymousPackageCache = null;

/**
 * Get the anonymous package from database (with caching)
 */
async function getAnonymousPackage() {
    if (anonymousPackageCache) {
        return anonymousPackageCache;
    }

    try {
        const result = await query(`
            SELECT
                p.id,
                p.name,
                p.slug,
                p.description
            FROM monetization_packages p
            WHERE p.slug = 'anonymous'
              AND p.is_active = true
            LIMIT 1
        `);

        if (result.rows.length === 0) {
            logger.error('Anonymous package not found in database');
            return null;
        }

        anonymousPackageCache = result.rows[0];
        logger.info('Anonymous package loaded and cached', { packageId: anonymousPackageCache.id });
        return anonymousPackageCache;
    } catch (error) {
        logger.error('Error loading anonymous package:', error);
        return null;
    }
}

/**
 * Get user's package from client subscription
 */
async function getUserPackage(userId, clientId) {
    try {
        // Get user's active package subscription via client
        const result = await query(`
            SELECT
                p.id,
                p.name,
                p.slug,
                p.description,
                p.price_monthly,
                p.price_yearly,
                cps.status as subscription_status,
                cps.expires_at,
                cps.trial_ends_at
            FROM client_package_subscriptions cps
            JOIN monetization_packages p ON p.id = cps.package_id
            WHERE cps.client_id = $1
              AND cps.status = 'active'
              AND p.is_active = true
            ORDER BY cps.created_at DESC
            LIMIT 1
        `, [clientId]);

        if (result.rows.length === 0) {
            logger.warn('No active package found for user', { userId, clientId });
            // Fall back to default package
            const defaultResult = await query(`
                SELECT
                    p.id,
                    p.name,
                    p.slug,
                    p.description
                FROM monetization_packages p
                WHERE p.slug = 'standard-client'
                  AND p.is_active = true
                LIMIT 1
            `);
            return defaultResult.rows[0] || null;
        }

        return result.rows[0];
    } catch (error) {
        logger.error('Error loading user package:', error);
        return null;
    }
}

/**
 * Get package features for a given package
 */
async function getPackageFeatures(packageId) {
    try {
        const result = await query(`
            SELECT
                m.slug as module_slug,
                mf.slug as feature_slug,
                mf.feature_type,
                pf.feature_value
            FROM package_features pf
            JOIN module_features mf ON mf.id = pf.feature_id
            JOIN modules m ON m.id = mf.module_id
            WHERE pf.package_id = $1
              AND m.is_active = true
              AND mf.is_active = true
        `, [packageId]);

        // Organize features by module
        const features = {};
        for (const row of result.rows) {
            if (!features[row.module_slug]) {
                features[row.module_slug] = {};
            }
            features[row.module_slug][row.feature_slug] = row.feature_value;
        }

        return features;
    } catch (error) {
        logger.error('Error loading package features:', error);
        return {};
    }
}

/**
 * Main middleware: Assign package context to request
 */
async function assignPackageContext(req, res, next) {
    try {
        if (!req.user) {
            // ============================================================
            // UNAUTHENTICATED USER - Assign Anonymous Package
            // ============================================================
            const anonymousPackage = await getAnonymousPackage();

            if (!anonymousPackage) {
                logger.error('Failed to load anonymous package');
                req.package = null;
                req.packageFeatures = {};
                req.tenantType = 'anonymous';
                return next();
            }

            req.package = anonymousPackage;
            req.packageFeatures = await getPackageFeatures(anonymousPackage.id);
            req.tenantType = 'anonymous';

            logger.debug('Anonymous package assigned', {
                packageSlug: anonymousPackage.slug,
                packageId: anonymousPackage.id
            });

            return next();
        }

        // ============================================================
        // AUTHENTICATED USER - Get Their Package
        // ============================================================

        // Get user's client ID
        const clientId = req.user.default_client_id;

        if (!clientId) {
            logger.warn('User has no default_client_id', { userId: req.user.id });
            // Fallback to anonymous
            const anonymousPackage = await getAnonymousPackage();
            req.package = anonymousPackage;
            req.packageFeatures = await getPackageFeatures(anonymousPackage.id);
            req.tenantType = 'anonymous';
            return next();
        }

        // Get user's package
        const userPackage = await getUserPackage(req.user.id, clientId);

        if (!userPackage) {
            logger.warn('Could not load package for user', {
                userId: req.user.id,
                clientId
            });
            // Fallback to anonymous
            const anonymousPackage = await getAnonymousPackage();
            req.package = anonymousPackage;
            req.packageFeatures = await getPackageFeatures(anonymousPackage.id);
            req.tenantType = 'anonymous';
            return next();
        }

        // Load package features
        const features = await getPackageFeatures(userPackage.id);

        req.package = userPackage;
        req.packageFeatures = features;

        // Determine tenant type based on role and client type
        if (req.user.role === 'superadmin') {
            req.tenantType = 'platform';
        } else {
            // Check client type to determine if SAAS admin or standard
            const clientResult = await query(`
                SELECT client_type FROM clients WHERE id = $1
            `, [clientId]);

            if (clientResult.rows.length > 0) {
                const clientType = clientResult.rows[0].client_type;
                if (clientType === 'saas_admin') {
                    req.tenantType = 'saas_admin';
                } else {
                    req.tenantType = 'standard';
                }
            } else {
                req.tenantType = 'standard';
            }
        }

        logger.debug('User package assigned', {
            userId: req.user.id,
            packageSlug: userPackage.slug,
            tenantType: req.tenantType
        });

        next();
    } catch (error) {
        logger.error('Error in assignPackageContext middleware:', error);
        // On error, treat as anonymous
        req.package = null;
        req.packageFeatures = {};
        req.tenantType = 'anonymous';
        next();
    }
}

/**
 * Helper function: Check if user has access to a specific feature
 */
function hasFeatureAccess(req, moduleSlug, featureSlug) {
    if (!req.packageFeatures || !req.packageFeatures[moduleSlug]) {
        return false;
    }

    const featureValue = req.packageFeatures[moduleSlug][featureSlug];

    // Handle different value types
    if (typeof featureValue === 'boolean') {
        return featureValue;
    }

    if (typeof featureValue === 'number') {
        // -1 means unlimited
        return featureValue !== 0;
    }

    if (Array.isArray(featureValue)) {
        return featureValue.length > 0;
    }

    // If value exists and is truthy
    return !!featureValue;
}

/**
 * Helper function: Get feature limit value
 */
function getFeatureLimit(req, moduleSlug, featureSlug) {
    if (!req.packageFeatures || !req.packageFeatures[moduleSlug]) {
        return 0;
    }

    const featureValue = req.packageFeatures[moduleSlug][featureSlug];

    if (typeof featureValue === 'number') {
        return featureValue;
    }

    if (typeof featureValue === 'boolean') {
        return featureValue ? -1 : 0;
    }

    return 0;
}

/**
 * Middleware: Require specific feature access
 */
function requireFeature(moduleSlug, featureSlug) {
    return (req, res, next) => {
        if (!hasFeatureAccess(req, moduleSlug, featureSlug)) {
            logger.warn('Feature access denied', {
                userId: req.user?.id,
                packageSlug: req.package?.slug,
                module: moduleSlug,
                feature: featureSlug
            });

            return res.status(403).json({
                error: 'Feature not available',
                message: `Your current package does not include access to this feature. Please upgrade to unlock ${featureSlug}.`,
                requiredFeature: {
                    module: moduleSlug,
                    feature: featureSlug
                }
            });
        }

        next();
    };
}

module.exports = {
    assignPackageContext,
    hasFeatureAccess,
    getFeatureLimit,
    requireFeature,
    getAnonymousPackage,
    getUserPackage,
    getPackageFeatures
};
