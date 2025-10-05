// Subscriptions Routes
// Handles subscription management and updates

const express = require('express');
const { db, query } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { validateUUID } = require('../middleware/validation');
const { logger } = require('../utils/logger');

const router = express.Router();

// GET /api/subscriptions/current
router.get('/current', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        
        const subscription = await query(`
            SELECT s.*, sp.* 
            FROM subscriptions s
            JOIN subscription_plans sp ON sp.id = s.plan_id
            WHERE s.user_id = $1 
            AND s.status IN ('active', 'trialing')
            ORDER BY s.created_at DESC
            LIMIT 1
        `, [userId]);
        
        if (subscription.rows.length === 0) {
            return res.json({
                success: true,
                subscription: null,
                message: 'No active subscription'
            });
        }
        
        res.json({
            success: true,
            subscription: subscription.rows[0]
        });
        
    } catch (error) {
        logger.error('Get current subscription error:', error);
        res.status(500).json({
            error: 'Failed to retrieve subscription',
            message: 'Could not load subscription'
        });
    }
});

module.exports = router;
