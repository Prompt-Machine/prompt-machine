const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { logger } = require('../utils/logger');

// All routes require authentication
router.use(authenticate);

// GET /api/expert-options - Get all expert options (with optional category filter)
// Admin users see all (active + inactive), regular users see only active
router.get('/', async (req, res) => {
    try {
        const { category } = req.query;
        const isAdmin = req.user && ['admin', 'superadmin'].includes(req.user.role);
        
        let queryText = `
            SELECT * FROM ai_expert_options
            WHERE 1=1
        `;
        
        const params = [];
        
        if (category) {
            params.push(category);
            queryText += ` AND category = $${params.length}`;
        }
        
        if (!isAdmin) {
            queryText += ` AND is_active = true`;
        }
        
        queryText += ` ORDER BY sort_order ASC, name ASC`;
        
        const result = await query(queryText, params);
        
        res.json({
            success: true,
            data: result.rows
        });
    } catch (error) {
        logger.error('Get expert options error:', error);
        res.status(500).json({
            error: 'Failed to get expert options'
        });
    }
});

// POST /api/expert-options - Create new expert option (admin only)
router.post('/', authorize('admin', 'superadmin'), async (req, res) => {
    try {
        const { name, description, category, sort_order = 0 } = req.body;
        
        if (!name || !category) {
            return res.status(400).json({
                error: 'Name and category are required'
            });
        }
        
        if (!['basic', 'advanced'].includes(category)) {
            return res.status(400).json({
                error: 'Category must be either "basic" or "advanced"'
            });
        }
        
        const result = await query(`
            INSERT INTO ai_expert_options (name, description, category, sort_order)
            VALUES ($1, $2, $3, $4)
            RETURNING *
        `, [name, description, category, sort_order]);
        
        logger.info(`Expert option created: ${name} by admin ${req.user.email}`);
        
        res.status(201).json({
            success: true,
            data: result.rows[0]
        });
    } catch (error) {
        logger.error('Create expert option error:', error);
        res.status(500).json({
            error: 'Failed to create expert option'
        });
    }
});

// PUT /api/expert-options/:id - Update expert option (admin only)
router.put('/:id', authorize('admin', 'superadmin'), async (req, res) => {
    try {
        const { id } = req.params;
        const { name, description, category, is_active, sort_order } = req.body;
        
        const updates = [];
        const params = [];
        let paramIndex = 1;
        
        if (name !== undefined) {
            params.push(name);
            updates.push(`name = $${paramIndex++}`);
        }
        if (description !== undefined) {
            params.push(description);
            updates.push(`description = $${paramIndex++}`);
        }
        if (category !== undefined) {
            if (!['basic', 'advanced'].includes(category)) {
                return res.status(400).json({
                    error: 'Category must be either "basic" or "advanced"'
                });
            }
            params.push(category);
            updates.push(`category = $${paramIndex++}`);
        }
        if (is_active !== undefined) {
            params.push(is_active);
            updates.push(`is_active = $${paramIndex++}`);
        }
        if (sort_order !== undefined) {
            params.push(sort_order);
            updates.push(`sort_order = $${paramIndex++}`);
        }
        
        if (updates.length === 0) {
            return res.status(400).json({
                error: 'No fields to update'
            });
        }
        
        params.push(id);
        const result = await query(`
            UPDATE ai_expert_options
            SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP
            WHERE id = $${paramIndex}
            RETURNING *
        `, params);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Expert option not found'
            });
        }
        
        logger.info(`Expert option updated: ${id} by admin ${req.user.email}`);
        
        res.json({
            success: true,
            data: result.rows[0]
        });
    } catch (error) {
        logger.error('Update expert option error:', error);
        res.status(500).json({
            error: 'Failed to update expert option'
        });
    }
});

// DELETE /api/expert-options/:id - Delete expert option (admin only)
router.delete('/:id', authorize('admin', 'superadmin'), async (req, res) => {
    try {
        const { id } = req.params;
        
        const result = await query(`
            DELETE FROM ai_expert_options
            WHERE id = $1
            RETURNING *
        `, [id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Expert option not found'
            });
        }
        
        logger.info(`Expert option deleted: ${id} by admin ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Expert option deleted successfully'
        });
    } catch (error) {
        logger.error('Delete expert option error:', error);
        res.status(500).json({
            error: 'Failed to delete expert option'
        });
    }
});

module.exports = router;
