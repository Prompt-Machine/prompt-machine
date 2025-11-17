// Tenant Context Middleware
// Identifies tenant from subdomain and adds tenant context to request

const { query } = require('../config/database');
const { logger } = require('../utils/logger');

// Cache for platform client
let platformClientCache = null;

/**
 * Get the platform client (super admin's client)
 */
async function getPlatformClient() {
    if (platformClientCache) {
        return platformClientCache;
    }

    try {
        const result = await query(`
            SELECT
                id,
                name,
                slug,
                client_type,
                branding_config,
                subdomain
            FROM clients
            WHERE client_type = 'platform'
            LIMIT 1
        `);

        if (result.rows.length === 0) {
            logger.error('Platform client not found in database');
            return null;
        }

        platformClientCache = result.rows[0];
        logger.info('Platform client loaded and cached', { clientId: platformClientCache.id });
        return platformClientCache;
    } catch (error) {
        logger.error('Error loading platform client:', error);
        return null;
    }
}

/**
 * Get SAAS Admin client by subdomain
 */
async function getSaasAdminBySubdomain(subdomain) {
    try {
        const result = await query(`
            SELECT
                id,
                name,
                slug,
                client_type,
                subdomain,
                branding_config,
                monetization_config,
                registration_settings,
                status
            FROM clients
            WHERE subdomain = $1
              AND client_type = 'saas_admin'
              AND status = 'active'
            LIMIT 1
        `, [subdomain]);

        if (result.rows.length === 0) {
            return null;
        }

        return result.rows[0];
    } catch (error) {
        logger.error('Error loading SAAS admin client:', error);
        return null;
    }
}

/**
 * Main middleware: Identify tenant from subdomain
 */
async function identifyTenant(req, res, next) {
    try {
        // Get subdomain from header (set by Nginx)
        // Example: acmecorp.prompt-machine.com -> subdomain = "acmecorp"
        const subdomain = req.headers['x-subdomain'] || '';

        // ============================================================
        // NO SUBDOMAIN - Main Platform Domain
        // ============================================================
        if (!subdomain || subdomain === 'www') {
            const platformClient = await getPlatformClient();

            if (!platformClient) {
                logger.error('Platform client not found - critical error');
                req.tenant = null;
                req.tenantType = 'platform';
                req.tenantBranding = {};
                return next();
            }

            req.tenant = platformClient;
            req.tenantType = 'platform';
            req.tenantBranding = platformClient.branding_config || {};

            logger.debug('Platform tenant identified', {
                tenantId: platformClient.id,
                tenantName: platformClient.name
            });

            return next();
        }

        // ============================================================
        // SUBDOMAIN - SAAS Admin Client
        // ============================================================
        const saasAdmin = await getSaasAdminBySubdomain(subdomain);

        if (!saasAdmin) {
            logger.warn('SAAS Admin not found for subdomain', { subdomain });

            // Return 404 for invalid subdomain
            return res.status(404).json({
                error: 'Tenant not found',
                message: `No organization found for subdomain: ${subdomain}`,
                subdomain
            });
        }

        req.tenant = saasAdmin;
        req.tenantType = 'saas_admin';
        req.tenantBranding = saasAdmin.branding_config || {};
        req.tenantMonetization = saasAdmin.monetization_config || {};
        req.tenantRegistration = saasAdmin.registration_settings || {};

        logger.debug('SAAS Admin tenant identified', {
            tenantId: saasAdmin.id,
            tenantName: saasAdmin.name,
            subdomain: saasAdmin.subdomain
        });

        next();
    } catch (error) {
        logger.error('Error in identifyTenant middleware:', error);
        // On error, treat as platform
        req.tenant = null;
        req.tenantType = 'platform';
        req.tenantBranding = {};
        next();
    }
}

/**
 * Middleware: Enforce tenant isolation
 * Ensures users can only access data within their tenant
 */
function enforceTenantIsolation(req, res, next) {
    try {
        // Super Admin can access everything - skip isolation
        if (req.user && req.user.role === 'superadmin') {
            logger.debug('Super admin - tenant isolation bypassed', {
                userId: req.user.id
            });
            return next();
        }

        // SAAS Admin - can only access their own clients
        if (req.tenantType === 'saas_admin' && req.tenant) {
            // Add tenant filter to queries
            req.tenantFilter = {
                parent_client_id: req.tenant.id
            };

            logger.debug('SAAS Admin tenant isolation applied', {
                userId: req.user?.id,
                tenantId: req.tenant.id
            });
        }

        // Standard Client - can only access own data
        if (req.tenantType === 'standard' && req.user) {
            req.tenantFilter = {
                client_id: req.user.default_client_id
            };

            logger.debug('Standard client tenant isolation applied', {
                userId: req.user.id,
                clientId: req.user.default_client_id
            });
        }

        next();
    } catch (error) {
        logger.error('Error in enforceTenantIsolation middleware:', error);
        next();
    }
}

/**
 * Get tenant branding for frontend
 */
async function getTenantBranding(req, res) {
    try {
        const branding = {
            tenant: {
                id: req.tenant?.id,
                name: req.tenant?.name,
                slug: req.tenant?.slug,
                type: req.tenantType
            },
            branding: req.tenantBranding || {},
            features: {
                public_registration: req.tenantRegistration?.public_registration !== false,
                require_approval: req.tenantRegistration?.require_approval || false
            }
        };

        res.json({
            success: true,
            branding
        });
    } catch (error) {
        logger.error('Error getting tenant branding:', error);
        res.status(500).json({
            error: 'Failed to load tenant branding',
            message: 'Could not retrieve branding information'
        });
    }
}

module.exports = {
    identifyTenant,
    enforceTenantIsolation,
    getTenantBranding,
    getPlatformClient,
    getSaasAdminBySubdomain
};
