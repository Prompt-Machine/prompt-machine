// Support Routes
// Handles support tickets

const express = require('express');
const { db, query } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { logger } = require('../utils/logger');

const router = express.Router();

// GET /api/support/tickets
router.get('/tickets', async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const isAdmin = ['admin', 'superadmin'].includes(userRole);
        
        let ticketsQuery = `
            SELECT st.*, u.email, u.first_name, u.last_name
            FROM support_tickets st
            JOIN users u ON u.id = st.user_id
        `;
        
        if (!isAdmin) {
            ticketsQuery += ' WHERE st.user_id = $1';
        }
        
        ticketsQuery += ' ORDER BY st.created_at DESC';
        
        const result = await query(ticketsQuery, isAdmin ? [] : [userId]);
        
        res.json({
            success: true,
            tickets: result.rows
        });
        
    } catch (error) {
        logger.error('Get tickets error:', error);
        res.status(500).json({
            error: 'Failed to load tickets',
            message: 'Could not retrieve support tickets'
        });
    }
});

// POST /api/support/tickets
router.post('/tickets', async (req, res) => {
    try {
        const userId = req.user.id;
        const { subject, description, category, priority = 'medium' } = req.body;
        
        const result = await query(`
            INSERT INTO support_tickets (
                user_id, subject, description, category, priority
            ) VALUES ($1, $2, $3, $4, $5)
            RETURNING *
        `, [userId, subject, description, category, priority]);
        
        logger.info(`Support ticket created by user ${req.user.email}`);
        
        res.status(201).json({
            success: true,
            ticket: result.rows[0]
        });
        
    } catch (error) {
        logger.error('Create ticket error:', error);
        res.status(500).json({
            error: 'Failed to create ticket',
            message: 'Could not create support ticket'
        });
    }
});

module.exports = router;
