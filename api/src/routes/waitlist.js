const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { query } = require('../config/database');
const logger = require('../utils/logger');
const { body, validationResult } = require('express-validator');
const { authenticate, authorize } = require('../middleware/auth');

// Validation middleware for waitlist signup
const validateWaitlist = [
    body('email')
        .isEmail()
        .normalizeEmail()
        .withMessage('Please provide a valid email address'),
    body('name')
        .optional()
        .trim()
        .isLength({ min: 2, max: 255 })
        .withMessage('Name must be between 2 and 255 characters'),
    body('company')
        .optional()
        .trim()
        .isLength({ max: 255 })
        .withMessage('Company name must be less than 255 characters'),
    body('use_case')
        .optional()
        .trim()
        .isLength({ max: 1000 })
        .withMessage('Use case description must be less than 1000 characters'),
    body('subscribed_to_updates')
        .optional()
        .isBoolean()
        .withMessage('Subscription preference must be a boolean value')
];

// POST /api/waitlist - Add email to waitlist
router.post('/', validateWaitlist, async (req, res) => {
    try {
        // Check for validation errors
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ 
                success: false,
                errors: errors.array() 
            });
        }

        const { 
            email, 
            name = null, 
            company = null, 
            use_case = null,
            subscribed_to_updates = true 
        } = req.body;

        // Get request metadata
        const ip_address = req.headers['x-forwarded-for']?.split(',')[0] || 
                          req.connection.remoteAddress;
        const user_agent = req.headers['user-agent'] || null;
        const referrer = req.headers['referer'] || null;
        const source = req.query.source || 'landing_page';

        // Check if email already exists
        const existingResult = await query(
            'SELECT id, email, status FROM waitlist WHERE email = $1',
            [email]
        );

        if (existingResult.rows.length > 0) {
            // Update existing entry with new information if provided
            const updateResult = await query(`
                UPDATE waitlist 
                SET name = COALESCE($2, name),
                    company = COALESCE($3, company),
                    use_case = COALESCE($4, use_case),
                    subscribed_to_updates = $5,
                    updated_at = CURRENT_TIMESTAMP,
                    status = CASE 
                        WHEN status = 'unsubscribed' THEN 'pending'
                        ELSE status 
                    END
                WHERE email = $1
                RETURNING id, email, status, created_at
            `, [email, name, company, use_case, subscribed_to_updates]);

            logger.info(`Waitlist entry updated for email: ${email}`);
            
            return res.status(200).json({
                success: true,
                message: 'You\'re already on the waitlist! We\'ve updated your information.',
                data: {
                    id: updateResult.rows[0].id,
                    email: updateResult.rows[0].email,
                    status: updateResult.rows[0].status,
                    is_existing: true
                }
            });
        }

        // Insert new waitlist entry
        const result = await query(`
            INSERT INTO waitlist (
                id, email, name, company, use_case, source, 
                referrer, user_agent, ip_address, 
                subscribed_to_updates, metadata
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            RETURNING id, email, status, created_at
        `, [
            uuidv4(),
            email,
            name,
            company,
            use_case,
            source,
            referrer,
            user_agent,
            ip_address,
            subscribed_to_updates,
            JSON.stringify({
                signup_timestamp: new Date().toISOString(),
                timezone: req.headers['timezone'] || null,
                language: req.headers['accept-language']?.split(',')[0] || null
            })
        ]);

        logger.info(`New waitlist signup: ${email}`);

        res.status(201).json({
            success: true,
            message: 'Welcome to the future! You\'ve been added to our exclusive waitlist.',
            data: {
                id: result.rows[0].id,
                email: result.rows[0].email,
                status: result.rows[0].status,
                position: await getWaitlistPosition(result.rows[0].id)
            }
        });

    } catch (error) {
        logger.error('Waitlist signup error:', error);
        
        // Handle duplicate email constraint error
        if (error.code === '23505') {
            return res.status(400).json({
                success: false,
                message: 'This email is already on the waitlist.'
            });
        }

        res.status(500).json({
            success: false,
            message: 'An error occurred while adding you to the waitlist. Please try again.'
        });
    }
});

// GET /api/waitlist/status/:email - Check waitlist status
router.get('/status/:email', async (req, res) => {
    try {
        const { email } = req.params;

        const result = await query(`
            SELECT id, email, status, created_at,
                   name, company, subscribed_to_updates
            FROM waitlist 
            WHERE email = $1
        `, [email]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Email not found in waitlist'
            });
        }

        const entry = result.rows[0];
        const position = await getWaitlistPosition(entry.id);

        res.json({
            success: true,
            data: {
                email: entry.email,
                status: entry.status,
                position: position,
                joined_date: entry.created_at,
                subscribed: entry.subscribed_to_updates
            }
        });

    } catch (error) {
        logger.error('Waitlist status check error:', error);
        res.status(500).json({
            success: false,
            message: 'Error checking waitlist status'
        });
    }
});

// GET /api/waitlist/stats - Get waitlist statistics (admin only)
router.get('/stats', authenticate, authorize(['admin', 'superadmin']), async (req, res) => {
    try {
        
        const stats = await query(`
            SELECT 
                COUNT(*) as total,
                COUNT(*) FILTER (WHERE status = 'pending') as pending,
                COUNT(*) FILTER (WHERE status = 'invited') as invited,
                COUNT(*) FILTER (WHERE subscribed_to_updates = true) as subscribed,
                COUNT(*) FILTER (WHERE company IS NOT NULL) as with_company,
                COUNT(*) FILTER (WHERE use_case IS NOT NULL) as with_use_case,
                DATE(MIN(created_at)) as first_signup,
                DATE(MAX(created_at)) as last_signup
            FROM waitlist
        `);

        const dailySignups = await query(`
            SELECT 
                DATE(created_at) as signup_date,
                COUNT(*) as count
            FROM waitlist
            WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
            GROUP BY DATE(created_at)
            ORDER BY signup_date DESC
        `);

        res.json({
            success: true,
            data: {
                summary: stats.rows[0],
                daily_signups: dailySignups.rows
            }
        });

    } catch (error) {
        logger.error('Waitlist stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Error retrieving waitlist statistics'
        });
    }
});

// Helper function to get waitlist position
async function getWaitlistPosition(id) {
    try {
        const result = await query(`
            SELECT COUNT(*) as position
            FROM waitlist
            WHERE created_at <= (
                SELECT created_at FROM waitlist WHERE id = $1
            ) AND status = 'pending'
        `, [id]);

        return parseInt(result.rows[0].position);
    } catch (error) {
        logger.error('Error calculating waitlist position:', error);
        return null;
    }
}

module.exports = router;