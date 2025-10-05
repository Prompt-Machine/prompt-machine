// Analytics Routes
// Handles analytics tracking and reporting

const express = require('express');
const { db, query } = require('../config/database');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { logger } = require('../utils/logger');

const router = express.Router();

// POST /api/analytics/track (public endpoint for tool tracking)
router.post('/track', optionalAuth, async (req, res) => {
    try {
        const {
            tool_id,
            subdomain,
            event_type,
            event_category = 'tool',
            event_action,
            metadata = {}
        } = req.body;
        
        // Track event
        await db.trackEvent({
            user_id: req.user?.id || null,
            project_id: tool_id,
            session_id: req.sessionID || metadata.session_id,
            event_type,
            event_category,
            event_action,
            metadata: { ...metadata, subdomain }
        });
        
        res.json({ success: true });
        
    } catch (error) {
        logger.error('Track event error:', error);
        res.status(500).json({ error: 'Failed to track event' });
    }
});

// GET /api/analytics/overview
router.get('/overview', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { period = '30d' } = req.query;
        
        const interval = period === '7d' ? '7 days' : 
                        period === '30d' ? '30 days' : '90 days';
        
        const overview = await query(`
            SELECT 
                COUNT(*) as total_events,
                COUNT(DISTINCT session_id) as unique_sessions,
                COUNT(DISTINCT DATE(created_at)) as active_days
            FROM analytics_events
            WHERE user_id = $1
            AND created_at >= CURRENT_DATE - INTERVAL '${interval}'
        `, [userId]);
        
        res.json({
            success: true,
            overview: overview.rows[0]
        });
        
    } catch (error) {
        logger.error('Analytics overview error:', error);
        res.status(500).json({
            error: 'Failed to load analytics',
            message: 'Could not retrieve analytics data'
        });
    }
});

module.exports = router;
