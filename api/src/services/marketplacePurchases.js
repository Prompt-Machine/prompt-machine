/**
 * Marketplace Purchase Tracking Service
 *
 * Records and tracks tool purchases from the marketplace
 * Supports analytics and purchase history
 */

const { query, transaction } = require('../config/database');
const { logger } = require('../utils/logger');

/**
 * Record a marketplace purchase
 */
async function recordPurchase({ buyerId, sellerId, toolId, price, paymentMethod, transactionId, metadata = {} }) {
    try {
        const result = await query(
            `INSERT INTO marketplace_purchases
            (buyer_id, seller_id, tool_id, price, payment_method, transaction_id, metadata, status, purchased_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
            RETURNING *`,
            [buyerId, sellerId, toolId, price, paymentMethod, transactionId, JSON.stringify(metadata), 'completed']
        );

        logger.info(`Marketplace purchase recorded: ${result.rows[0].id} - Tool ${toolId} purchased by user ${buyerId}`);

        // Update marketplace analytics
        await updateMarketplaceAnalytics(toolId, sellerId, price);

        return result.rows[0];
    } catch (error) {
        logger.error('Failed to record purchase:', error);
        throw error;
    }
}

/**
 * Get purchase history for a user (as buyer)
 */
async function getPurchaseHistory(userId, options = {}) {
    try {
        const { limit = 50, offset = 0, toolId, startDate, endDate } = options;

        const conditions = ['buyer_id = $1'];
        const params = [userId];
        let paramCount = 2;

        if (toolId) {
            conditions.push(`tool_id = $${paramCount++}`);
            params.push(toolId);
        }

        if (startDate) {
            conditions.push(`purchased_at >= $${paramCount++}`);
            params.push(startDate);
        }

        if (endDate) {
            conditions.push(`purchased_at <= $${paramCount++}`);
            params.push(endDate);
        }

        params.push(limit, offset);

        const result = await query(
            `SELECT
                mp.*,
                p.name as tool_name,
                p.description as tool_description,
                u.email as seller_email,
                u.first_name as seller_first_name,
                u.last_name as seller_last_name
            FROM marketplace_purchases mp
            JOIN projects p ON mp.tool_id = p.id
            JOIN users u ON mp.seller_id = u.id
            WHERE ${conditions.join(' AND ')}
            ORDER BY mp.purchased_at DESC
            LIMIT $${paramCount++} OFFSET $${paramCount++}`,
            params
        );

        // Parse JSON fields
        result.rows.forEach(row => {
            row.metadata = typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata;
        });

        return result.rows;
    } catch (error) {
        logger.error('Failed to get purchase history:', error);
        throw error;
    }
}

/**
 * Get sales history for a user (as seller)
 */
async function getSalesHistory(userId, options = {}) {
    try {
        const { limit = 50, offset = 0, toolId, startDate, endDate } = options;

        const conditions = ['seller_id = $1', 'status = $2'];
        const params = [userId, 'completed'];
        let paramCount = 3;

        if (toolId) {
            conditions.push(`tool_id = $${paramCount++}`);
            params.push(toolId);
        }

        if (startDate) {
            conditions.push(`purchased_at >= $${paramCount++}`);
            params.push(startDate);
        }

        if (endDate) {
            conditions.push(`purchased_at <= $${paramCount++}`);
            params.push(endDate);
        }

        params.push(limit, offset);

        const result = await query(
            `SELECT
                mp.*,
                p.name as tool_name,
                p.description as tool_description,
                u.email as buyer_email,
                u.first_name as buyer_first_name,
                u.last_name as buyer_last_name
            FROM marketplace_purchases mp
            JOIN projects p ON mp.tool_id = p.id
            JOIN users u ON mp.buyer_id = u.id
            WHERE ${conditions.join(' AND ')}
            ORDER BY mp.purchased_at DESC
            LIMIT $${paramCount++} OFFSET $${paramCount++}`,
            params
        );

        // Parse JSON fields
        result.rows.forEach(row => {
            row.metadata = typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata;
        });

        return result.rows;
    } catch (error) {
        logger.error('Failed to get sales history:', error);
        throw error;
    }
}

/**
 * Check if user has purchased a tool
 */
async function hasPurchased(userId, toolId) {
    try {
        const result = await query(
            `SELECT id FROM marketplace_purchases
            WHERE buyer_id = $1 AND tool_id = $2 AND status = $3
            LIMIT 1`,
            [userId, toolId, 'completed']
        );

        return result.rows.length > 0;
    } catch (error) {
        logger.error('Failed to check purchase status:', error);
        throw error;
    }
}

/**
 * Get purchase analytics for a seller
 */
async function getSellerAnalytics(userId, period = '30d') {
    try {
        // Calculate date range
        const daysMap = { '7d': 7, '30d': 30, '90d': 90, '365d': 365 };
        const days = daysMap[period] || 30;
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);

        const result = await query(
            `SELECT
                COUNT(*) as total_sales,
                SUM(price) as total_revenue,
                AVG(price) as avg_sale_price,
                COUNT(DISTINCT tool_id) as tools_sold,
                COUNT(DISTINCT buyer_id) as unique_buyers
            FROM marketplace_purchases
            WHERE seller_id = $1
                AND status = $2
                AND purchased_at >= $3`,
            [userId, 'completed', startDate.toISOString()]
        );

        // Get top selling tools
        const topTools = await query(
            `SELECT
                p.id,
                p.name,
                COUNT(*) as purchase_count,
                SUM(mp.price) as total_revenue
            FROM marketplace_purchases mp
            JOIN projects p ON mp.tool_id = p.id
            WHERE mp.seller_id = $1
                AND mp.status = $2
                AND mp.purchased_at >= $3
            GROUP BY p.id, p.name
            ORDER BY purchase_count DESC
            LIMIT 10`,
            [userId, 'completed', startDate.toISOString()]
        );

        // Get revenue by day
        const revenueByDay = await query(
            `SELECT
                DATE(purchased_at) as date,
                COUNT(*) as sales_count,
                SUM(price) as revenue
            FROM marketplace_purchases
            WHERE seller_id = $1
                AND status = $2
                AND purchased_at >= $3
            GROUP BY DATE(purchased_at)
            ORDER BY date DESC`,
            [userId, 'completed', startDate.toISOString()]
        );

        return {
            summary: result.rows[0],
            topTools: topTools.rows,
            revenueByDay: revenueByDay.rows
        };
    } catch (error) {
        logger.error('Failed to get seller analytics:', error);
        throw error;
    }
}

/**
 * Get purchase analytics for a tool
 */
async function getToolPurchaseAnalytics(toolId, period = '30d') {
    try {
        const daysMap = { '7d': 7, '30d': 30, '90d': 90, '365d': 365 };
        const days = daysMap[period] || 30;
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);

        const result = await query(
            `SELECT
                COUNT(*) as total_purchases,
                SUM(price) as total_revenue,
                AVG(price) as avg_price,
                COUNT(DISTINCT buyer_id) as unique_buyers
            FROM marketplace_purchases
            WHERE tool_id = $1
                AND status = $2
                AND purchased_at >= $3`,
            [toolId, 'completed', startDate.toISOString()]
        );

        // Get purchases by day
        const purchasesByDay = await query(
            `SELECT
                DATE(purchased_at) as date,
                COUNT(*) as purchase_count,
                SUM(price) as revenue
            FROM marketplace_purchases
            WHERE tool_id = $1
                AND status = $2
                AND purchased_at >= $3
            GROUP BY DATE(purchased_at)
            ORDER BY date DESC`,
            [toolId, 'completed', startDate.toISOString()]
        );

        return {
            summary: result.rows[0],
            purchasesByDay: purchasesByDay.rows
        };
    } catch (error) {
        logger.error('Failed to get tool purchase analytics:', error);
        throw error;
    }
}

/**
 * Update marketplace analytics (internal)
 */
async function updateMarketplaceAnalytics(toolId, sellerId, price) {
    try {
        // Update tool analytics
        await query(
            `INSERT INTO tool_analytics_v2
            (project_id, user_id, event_type, event_data, created_at)
            VALUES ($1, $2, $3, $4, NOW())`,
            [
                toolId,
                sellerId,
                'marketplace_purchase',
                JSON.stringify({ price, timestamp: new Date().toISOString() })
            ]
        );

        // Update project metadata with purchase count
        await query(
            `UPDATE projects
            SET metadata = COALESCE(metadata, '{}'::jsonb) ||
                jsonb_build_object(
                    'purchase_count',
                    COALESCE((metadata->>'purchase_count')::int, 0) + 1,
                    'total_revenue',
                    COALESCE((metadata->>'total_revenue')::numeric, 0) + $2
                )
            WHERE id = $1`,
            [toolId, price]
        );

        logger.info(`Updated marketplace analytics for tool ${toolId}`);
    } catch (error) {
        logger.warn('Failed to update marketplace analytics:', error);
        // Don't throw - this is a non-critical operation
    }
}

/**
 * Get marketplace leaderboard (top sellers)
 */
async function getMarketplaceLeaderboard(period = '30d', limit = 10) {
    try {
        const daysMap = { '7d': 7, '30d': 30, '90d': 90, 'all': 36500 };
        const days = daysMap[period] || 30;
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);

        const result = await query(
            `SELECT
                u.id as seller_id,
                u.email,
                u.first_name,
                u.last_name,
                COUNT(*) as total_sales,
                SUM(mp.seller_earnings_cents)::float / 100 as total_revenue,
                COUNT(DISTINCT mp.listing_id) as listings_sold
            FROM marketplace_purchases mp
            JOIN users u ON mp.seller_id = u.id
            WHERE mp.refunded = false
                AND mp.created_at >= $1
            GROUP BY u.id, u.email, u.first_name, u.last_name
            ORDER BY total_revenue DESC
            LIMIT $2`,
            [startDate.toISOString(), limit]
        );

        return result.rows;
    } catch (error) {
        logger.error('Failed to get marketplace leaderboard:', error);
        throw error;
    }
}

/**
 * Get purchase details
 */
async function getPurchaseDetails(purchaseId, userId) {
    try {
        const result = await query(
            `SELECT
                mp.*,
                p.name as tool_name,
                p.description as tool_description,
                seller.email as seller_email,
                seller.first_name as seller_first_name,
                seller.last_name as seller_last_name,
                buyer.email as buyer_email,
                buyer.first_name as buyer_first_name,
                buyer.last_name as buyer_last_name
            FROM marketplace_purchases mp
            JOIN projects p ON mp.tool_id = p.id
            JOIN users seller ON mp.seller_id = seller.id
            JOIN users buyer ON mp.buyer_id = buyer.id
            WHERE mp.id = $1 AND (mp.buyer_id = $2 OR mp.seller_id = $2)`,
            [purchaseId, userId]
        );

        if (result.rows.length === 0) {
            return null;
        }

        const purchase = result.rows[0];
        purchase.metadata = typeof purchase.metadata === 'string' ? JSON.parse(purchase.metadata) : purchase.metadata;

        return purchase;
    } catch (error) {
        logger.error('Failed to get purchase details:', error);
        throw error;
    }
}

module.exports = {
    recordPurchase,
    getPurchaseHistory,
    getSalesHistory,
    hasPurchased,
    getSellerAnalytics,
    getToolPurchaseAnalytics,
    getMarketplaceLeaderboard,
    getPurchaseDetails
};
