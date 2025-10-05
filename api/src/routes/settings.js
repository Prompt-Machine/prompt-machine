// Settings Routes
// Handles system settings (admin only)

const express = require('express');
const { db, query } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { logger } = require('../utils/logger');

const router = express.Router();

// All settings routes require admin access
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

// PUT /api/settings/:key
router.put('/:key', async (req, res) => {
    try {
        const { key } = req.params;
        const { value, type = 'string' } = req.body;
        
        const setting = await db.setSetting(key, value, type);
        
        logger.info(`Setting ${key} updated by admin ${req.user.email}`);
        
        res.json({
            success: true,
            setting
        });
        
    } catch (error) {
        logger.error('Update setting error:', error);
        res.status(500).json({
            error: 'Failed to update setting',
            message: 'Could not update system setting'
        });
    }
});

module.exports = router;
