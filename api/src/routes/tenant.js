// Tenant Routes
// Provides tenant information and branding for multi-tenant features

const express = require('express');
const { getTenantBranding } = require('../middleware/tenantContext');
const { logger } = require('../utils/logger');

const router = express.Router();

// GET /api/tenant/branding - Get current tenant branding
// Works for both main domain (platform) and subdomains (SAAS admins)
router.get('/branding', getTenantBranding);

// GET /api/tenant/info - Get current tenant information (for debugging)
router.get('/info', (req, res) => {
    try {
        const tenantInfo = {
            tenant: req.tenant ? {
                id: req.tenant.id,
                name: req.tenant.name,
                slug: req.tenant.slug,
                type: req.tenant.client_type,
                subdomain: req.tenant.subdomain
            } : null,
            tenantType: req.tenantType,
            hasBranding: !!req.tenantBranding,
            headers: {
                subdomain: req.headers['x-subdomain'],
                host: req.headers.host
            }
        };

        res.json({
            success: true,
            tenant: tenantInfo
        });
    } catch (error) {
        logger.error('Error getting tenant info:', error);
        res.status(500).json({
            error: 'Failed to get tenant info',
            message: error.message
        });
    }
});

module.exports = router;
