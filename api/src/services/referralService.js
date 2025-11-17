// Referral Service
// Generate and track referral links for viral growth

const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const crypto = require('crypto');

/**
 * Generate unique referral code
 */
function generateReferralCode(userId, projectId = null) {
    const timestamp = Date.now().toString(36);
    const randomStr = crypto.randomBytes(4).toString('hex');
    const userHash = crypto.createHash('md5').update(userId).digest('hex').substring(0, 4);

    return `${userHash}${timestamp}${randomStr}`.substring(0, 12).toUpperCase();
}

/**
 * Create referral link for a project
 */
async function createReferralLink(userId, projectId = null, expiresInDays = 365) {
    try {
        const referralCode = generateReferralCode(userId, projectId);
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + expiresInDays);

        const result = await query(`
            INSERT INTO referral_links (
                user_id, referral_code, project_id, expires_at, metadata
            ) VALUES ($1, $2, $3, $4, $5)
            RETURNING *
        `, [
            userId,
            referralCode,
            projectId,
            expiresAt,
            JSON.stringify({ created_at: new Date().toISOString() })
        ]);

        const link = result.rows[0];

        // Generate full URLs
        const baseUrl = process.env.APP_URL || 'https://prompt-machine.com';
        const referralUrl = projectId
            ? `${baseUrl}/instavibe?ref=${referralCode}`
            : `${baseUrl}?ref=${referralCode}`;

        return {
            success: true,
            referral: {
                ...link,
                url: referralUrl,
                short_code: referralCode
            }
        };

    } catch (error) {
        logger.error('Error creating referral link:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Track referral click
 */
async function trackReferralClick(referralCode, metadata = {}) {
    try {
        // Find referral link
        const referralResult = await query(
            'SELECT * FROM referral_links WHERE referral_code = $1',
            [referralCode]
        );

        if (referralResult.rows.length === 0) {
            return { success: false, error: 'Referral code not found' };
        }

        const referral = referralResult.rows[0];

        // Check if expired
        if (referral.expires_at && new Date(referral.expires_at) < new Date()) {
            return { success: false, error: 'Referral link expired' };
        }

        // Increment click count
        await query(
            `UPDATE referral_links
             SET clicks = clicks + 1,
                 metadata = jsonb_set(
                     metadata,
                     '{last_click}',
                     to_jsonb($1::text)
                 )
             WHERE id = $2`,
            [new Date().toISOString(), referral.id]
        );

        return {
            success: true,
            referral: {
                user_id: referral.user_id,
                project_id: referral.project_id,
                code: referralCode
            }
        };

    } catch (error) {
        logger.error('Error tracking referral click:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Track referral conversion
 */
async function trackReferralConversion(referralCode) {
    try {
        const result = await query(
            `UPDATE referral_links
             SET conversions = conversions + 1,
                 metadata = jsonb_set(
                     metadata,
                     '{last_conversion}',
                     to_jsonb($1::text)
                 )
             WHERE referral_code = $2
             RETURNING *`,
            [new Date().toISOString(), referralCode]
        );

        if (result.rows.length === 0) {
            return { success: false, error: 'Referral code not found' };
        }

        return { success: true, referral: result.rows[0] };

    } catch (error) {
        logger.error('Error tracking referral conversion:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get user's referral statistics
 */
async function getUserReferralStats(userId) {
    try {
        const result = await query(`
            SELECT
                COUNT(*) as total_links,
                COALESCE(SUM(clicks), 0) as total_clicks,
                COALESCE(SUM(conversions), 0) as total_conversions,
                CASE
                    WHEN COALESCE(SUM(clicks), 0) > 0
                    THEN ROUND((COALESCE(SUM(conversions), 0)::numeric / SUM(clicks)::numeric * 100), 2)
                    ELSE 0
                END as conversion_rate
            FROM referral_links
            WHERE user_id = $1
        `, [userId]);

        const stats = result.rows[0];

        // Get top performing links
        const topLinksResult = await query(`
            SELECT
                id, referral_code, project_id, clicks, conversions,
                created_at, expires_at
            FROM referral_links
            WHERE user_id = $1
            ORDER BY clicks DESC, conversions DESC
            LIMIT 5
        `, [userId]);

        return {
            success: true,
            stats: {
                total_links: parseInt(stats.total_links),
                total_clicks: parseInt(stats.total_clicks),
                total_conversions: parseInt(stats.total_conversions),
                conversion_rate: parseFloat(stats.conversion_rate),
                top_links: topLinksResult.rows
            }
        };

    } catch (error) {
        logger.error('Error fetching referral stats:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get all referral links for a user
 */
async function getUserReferralLinks(userId, includeExpired = false) {
    try {
        let sql = `
            SELECT
                rl.*,
                ip.name as project_name,
                ip.app_type as project_type
            FROM referral_links rl
            LEFT JOIN instavibe_projects ip ON rl.project_id = ip.id
            WHERE rl.user_id = $1
        `;

        if (!includeExpired) {
            sql += ` AND (rl.expires_at IS NULL OR rl.expires_at > CURRENT_TIMESTAMP)`;
        }

        sql += ` ORDER BY rl.created_at DESC`;

        const result = await query(sql, [userId]);

        // Add full URLs
        const baseUrl = process.env.APP_URL || 'https://prompt-machine.com';
        const links = result.rows.map(link => ({
            ...link,
            url: link.project_id
                ? `${baseUrl}/instavibe?ref=${link.referral_code}`
                : `${baseUrl}?ref=${link.referral_code}`,
            is_expired: link.expires_at && new Date(link.expires_at) < new Date()
        }));

        return { success: true, links };

    } catch (error) {
        logger.error('Error fetching referral links:', error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    generateReferralCode,
    createReferralLink,
    trackReferralClick,
    trackReferralConversion,
    getUserReferralStats,
    getUserReferralLinks
};
