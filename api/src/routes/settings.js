// Settings Routes
// Handles system settings (admin only)

const express = require('express');
const { db, query } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const domainSettings = require('../services/domainSettings');

const router = express.Router();

// PUBLIC endpoint for frontend to get domain configuration
// This must be BEFORE the authorize middleware
router.get('/public', async (req, res) => {
    try {
        const settings = await domainSettings.getPublicSettings();

        res.json({
            success: true,
            settings
        });

    } catch (error) {
        logger.error('Get public settings error:', error);
        res.status(500).json({
            error: 'Failed to load public settings',
            message: 'Could not retrieve public settings'
        });
    }
});

// All other settings routes require admin access
router.use(authorize('admin', 'superadmin'));

// GET /api/settings
router.get('/', async (req, res) => {
    try {
        const settings = await db.getAllSettings();
        
        res.json({
            success: true,
            settings
        });
        
    } catch (error) {
        logger.error('Get settings error:', error);
        res.status(500).json({
            error: 'Failed to load settings',
            message: 'Could not retrieve system settings'
        });
    }
});

// GET /api/settings/domains - Get all domain settings
router.get('/domains', async (req, res) => {
    try {
        const settings = await domainSettings.getAllDomainSettings();

        res.json({
            success: true,
            settings
        });

    } catch (error) {
        logger.error('Get domain settings error:', error);
        res.status(500).json({
            error: 'Failed to load domain settings',
            message: 'Could not retrieve domain settings'
        });
    }
});

// PUT /api/settings/:key
router.put('/:key', async (req, res) => {
    try {
        const { key } = req.params;
        const { value, type = 'string' } = req.body;

        // Use domainSettings service for domain-related settings
        if (key.includes('domain') || key === 'use_ssl' || key === 'tool_base_url_protocol' || key === 'tool_wildcard_domain') {
            await domainSettings.updateSetting(key, value);

            logger.info(`Domain setting ${key} updated to ${value} by admin ${req.user.email}`);

            res.json({
                success: true,
                message: 'Setting updated successfully',
                setting: { key, value, type }
            });
        } else {
            // Use regular db method for other settings
            const setting = await db.setSetting(key, value, type);

            logger.info(`Setting ${key} updated by admin ${req.user.email}`);

            res.json({
                success: true,
                setting
            });
        }

    } catch (error) {
        logger.error('Update setting error:', error);
        res.status(500).json({
            error: 'Failed to update setting',
            message: 'Could not update system setting'
        });
    }
});

// POST /api/settings/refresh-cache - Refresh domain settings cache
router.post('/refresh-cache', async (req, res) => {
    try {
        domainSettings.refreshCache();

        logger.info(`Domain settings cache refreshed by admin ${req.user.email}`);

        res.json({
            success: true,
            message: 'Settings cache refreshed successfully'
        });

    } catch (error) {
        logger.error('Refresh cache error:', error);
        res.status(500).json({
            error: 'Failed to refresh cache',
            message: 'Could not refresh settings cache'
        });
    }
});

// POST /api/settings/domains/refresh-cache - Refresh domain settings cache (alias)
router.post('/domains/refresh-cache', async (req, res) => {
    try {
        domainSettings.refreshCache();

        logger.info(`Domain settings cache refreshed by admin ${req.user.email}`);

        res.json({
            success: true,
            message: 'Domain settings cache refreshed successfully'
        });

    } catch (error) {
        logger.error('Refresh cache error:', error);
        res.status(500).json({
            error: 'Failed to refresh cache',
            message: 'Could not refresh domain settings cache'
        });
    }
});

module.exports = router;
