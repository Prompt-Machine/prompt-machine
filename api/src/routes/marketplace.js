// Marketplace Routes
// Handles public tool marketplace with enhanced security

const express = require('express');
const { db, query } = require('../config/database');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const { validateRequest, schemas } = require('../middleware/validation');
const {
    validateSortField,
    validateOrderDirection,
    validatePagination,
    sanitizeInput
} = require('../utils/security');
const marketplacePurchases = require('../services/marketplacePurchases');

const router = express.Router();

// GET /api/marketplace/featured (public)
router.get('/featured', optionalAuth, async (req, res) => {
    try {
        // Get top 8 featured tools by rating, usage count, and feature flag
        const featuredQuery = `
            SELECT 
                ml.*,
                p.name,
                p.description as tool_description,
                p.usage_count,
                p.rating,
                u.first_name || ' ' || u.last_name as creator_name,
                u.avatar_url as creator_avatar,
                COUNT(DISTINCT d.id) as deployment_count
            FROM marketplace_listings ml
            LEFT JOIN projects p ON p.id = ml.project_id
            LEFT JOIN users u ON u.id = ml.user_id
            LEFT JOIN deployments d ON d.project_id = p.id AND d.status = 'active'
            WHERE ml.is_approved = true
            AND (ml.is_featured = true OR p.rating >= 4.0 OR p.usage_count >= 100)
            GROUP BY ml.id, p.id, u.id
            ORDER BY 
                ml.is_featured DESC NULLS LAST,
                p.rating DESC NULLS LAST,
                p.usage_count DESC NULLS LAST,
                ml.created_at DESC
            LIMIT 8
        `;
        
        const result = await query(featuredQuery);
        
        res.json({
            success: true,
            featured: result.rows || [],
            total: result.rows?.length || 0
        });
        
    } catch (error) {
        logger.error('Get featured marketplace error:', error);
        
        res.status(500).json({
            success: false,
            error: 'Failed to load featured tools',
            message: 'Could not retrieve featured marketplace listings'
        });
    }
});

// GET /api/marketplace (public)
router.get('/', optionalAuth, async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            category,
            search,
            sort = 'created_at'
        } = req.query;
        
        const offset = (page - 1) * limit;
        
        let marketplaceQuery = `
            SELECT 
                ml.*,
                p.name,
                p.description as tool_description,
                u.first_name || ' ' || u.last_name as creator_name
            FROM marketplace_listings ml
            LEFT JOIN projects p ON p.id = ml.project_id
            LEFT JOIN users u ON u.id = ml.user_id
            WHERE ml.is_approved = true
        `;
        
        const conditions = [];
        const queryParams = [];
        let paramCount = 1;
        
        if (category) {
            conditions.push(`ml.category = $${paramCount}`);
            queryParams.push(category);
            paramCount++;
        }
        
        if (search) {
            conditions.push(`(ml.title ILIKE $${paramCount} OR ml.description ILIKE $${paramCount})`);
            queryParams.push(`%${search}%`);
            paramCount++;
        }
        
        if (conditions.length > 0) {
            marketplaceQuery += ' AND ' + conditions.join(' AND ');
        }
        
        // Use secure ORDER BY
        const safeSortField = validateSortField('marketplace', sort);
        marketplaceQuery += ` ORDER BY ml.${safeSortField} DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
        queryParams.push(limit, offset);
        
        const result = await query(marketplaceQuery, queryParams);
        
        res.json({
            success: true,
            listings: result.rows || [],
            total: result.rows?.length || 0,
            page: parseInt(page),
            limit: parseInt(limit)
        });
        
    } catch (error) {
        logger.error('Get marketplace error:', error);
        logger.error('Error details:', error.message, error.stack);
        
        res.status(500).json({
            success: false,
            error: 'Failed to load marketplace',
            message: 'Could not retrieve marketplace listings'
        });
    }
});

/**
 * Record a marketplace purchase
 * POST /api/marketplace/purchases
 */
router.post('/purchases', authenticate, async (req, res) => {
    try {
        const { toolId, sellerId, price, paymentMethod, transactionId, metadata } = req.body;

        if (!toolId || !sellerId || price === undefined) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'Tool ID, seller ID, and price are required'
            });
        }

        const purchase = await marketplacePurchases.recordPurchase({
            buyerId: req.user.id,
            sellerId,
            toolId,
            price,
            paymentMethod: paymentMethod || 'stripe',
            transactionId,
            metadata: metadata || {}
        });

        res.status(201).json({
            success: true,
            data: purchase
        });
    } catch (error) {
        logger.error('Record purchase failed:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: 'Failed to record purchase'
        });
    }
});

/**
 * Get purchase history (as buyer)
 * GET /api/marketplace/purchases/history
 */
router.get('/purchases/history', authenticate, async (req, res) => {
    try {
        const { limit, offset, toolId, startDate, endDate } = req.query;

        const purchases = await marketplacePurchases.getPurchaseHistory(req.user.id, {
            limit: parseInt(limit) || 50,
            offset: parseInt(offset) || 0,
            toolId,
            startDate,
            endDate
        });

        res.json({
            success: true,
            data: purchases
        });
    } catch (error) {
        logger.error('Get purchase history failed:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: 'Failed to load purchase history'
        });
    }
});

/**
 * Get sales history (as seller)
 * GET /api/marketplace/sales/history
 */
router.get('/sales/history', authenticate, async (req, res) => {
    try {
        const { limit, offset, toolId, startDate, endDate } = req.query;

        const sales = await marketplacePurchases.getSalesHistory(req.user.id, {
            limit: parseInt(limit) || 50,
            offset: parseInt(offset) || 0,
            toolId,
            startDate,
            endDate
        });

        res.json({
            success: true,
            data: sales
        });
    } catch (error) {
        logger.error('Get sales history failed:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: 'Failed to load sales history'
        });
    }
});

/**
 * Check if user has purchased a tool
 * GET /api/marketplace/purchases/check/:toolId
 */
router.get('/purchases/check/:toolId', authenticate, async (req, res) => {
    try {
        const { toolId } = req.params;

        const hasPurchased = await marketplacePurchases.hasPurchased(req.user.id, toolId);

        res.json({
            success: true,
            data: {
                hasPurchased,
                toolId
            }
        });
    } catch (error) {
        logger.error('Check purchase failed:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: 'Failed to check purchase status'
        });
    }
});

/**
 * Get seller analytics
 * GET /api/marketplace/analytics/seller
 */
router.get('/analytics/seller', authenticate, async (req, res) => {
    try {
        const { period } = req.query;

        const analytics = await marketplacePurchases.getSellerAnalytics(req.user.id, period || '30d');

        res.json({
            success: true,
            data: analytics
        });
    } catch (error) {
        logger.error('Get seller analytics failed:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: 'Failed to load seller analytics'
        });
    }
});

/**
 * Get tool purchase analytics
 * GET /api/marketplace/analytics/tool/:toolId
 */
router.get('/analytics/tool/:toolId', authenticate, async (req, res) => {
    try {
        const { toolId } = req.params;
        const { period } = req.query;

        // Verify user owns the tool
        const toolCheck = await query(
            'SELECT user_id FROM projects WHERE id = $1',
            [toolId]
        );

        if (toolCheck.rows.length === 0 || toolCheck.rows[0].user_id !== req.user.id) {
            return res.status(403).json({
                success: false,
                error: 'Forbidden',
                message: 'You do not own this tool'
            });
        }

        const analytics = await marketplacePurchases.getToolPurchaseAnalytics(toolId, period || '30d');

        res.json({
            success: true,
            data: analytics
        });
    } catch (error) {
        logger.error('Get tool purchase analytics failed:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: 'Failed to load tool analytics'
        });
    }
});

/**
 * Get marketplace leaderboard
 * GET /api/marketplace/leaderboard
 */
router.get('/leaderboard', async (req, res) => {
    try {
        const { period, limit } = req.query;

        const leaderboard = await marketplacePurchases.getMarketplaceLeaderboard(
            period || '30d',
            parseInt(limit) || 10
        );

        res.json({
            success: true,
            data: leaderboard
        });
    } catch (error) {
        logger.error('Get leaderboard failed:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: 'Failed to load leaderboard'
        });
    }
});

/**
 * Get purchase details
 * GET /api/marketplace/purchases/:purchaseId
 */
router.get('/purchases/:purchaseId', authenticate, async (req, res) => {
    try {
        const { purchaseId } = req.params;

        const purchase = await marketplacePurchases.getPurchaseDetails(purchaseId, req.user.id);

        if (!purchase) {
            return res.status(404).json({
                success: false,
                error: 'Not found',
                message: 'Purchase not found'
            });
        }

        res.json({
            success: true,
            data: purchase
        });
    } catch (error) {
        logger.error('Get purchase details failed:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: 'Failed to load purchase details'
        });
    }
});

/**
 * Get marketplace listing by ID
 * GET /api/marketplace/:id
 *
 * IMPORTANT: This catch-all route MUST be last to avoid conflicts with specific routes
 */
router.get('/:id', optionalAuth, async (req, res) => {
    try {
        const { id } = req.params;

        const listing = await query(`
            SELECT
                ml.*,
                p.*,
                u.first_name || ' ' || u.last_name as creator_name,
                u.avatar_url as creator_avatar
            FROM marketplace_listings ml
            JOIN projects p ON p.id = ml.project_id
            JOIN users u ON u.id = ml.user_id
            WHERE ml.id = $1 AND ml.is_approved = true
        `, [id]);

        if (listing.rows.length === 0) {
            return res.status(404).json({
                error: 'Listing not found',
                message: 'The requested listing does not exist'
            });
        }

        // Increment view count
        await query(
            'UPDATE marketplace_listings SET view_count = view_count + 1 WHERE id = $1',
            [id]
        );

        res.json({
            success: true,
            listing: listing.rows[0]
        });

    } catch (error) {
        logger.error('Get listing error:', error);
        res.status(500).json({
            error: 'Failed to load listing',
            message: 'Could not retrieve marketplace listing'
        });
    }
});

module.exports = router;
