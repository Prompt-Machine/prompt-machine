const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { query } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { validateUUID } = require('../middleware/validation');
const { canCreateCustomExpertise } = require('../utils/planLimits');
const { logger } = require('../utils/logger');
const { sanitizeInput } = require('../utils/security');

const router = express.Router();

router.get('/', async (req, res) => {
    try {
        const { include_inactive } = req.query;
        const isAdmin = req.user && ['admin', 'superadmin'].includes(req.user.role);
        
        let expertiseQuery = `
            SELECT 
                e.id,
                e.name,
                e.slug,
                e.description,
                e.icon,
                e.is_default,
                e.is_active,
                e.created_by,
                u.first_name || ' ' || u.last_name as creator_name,
                e.created_at,
                COUNT(DISTINCT pe.project_id) as usage_count
            FROM ai_expertise e
            LEFT JOIN users u ON u.id = e.created_by
            LEFT JOIN project_expertise pe ON pe.expertise_id = e.id
        `;
        
        const conditions = [];
        
        if (!include_inactive || !isAdmin) {
            conditions.push('e.is_active = true');
        }
        
        if (conditions.length > 0) {
            expertiseQuery += ' WHERE ' + conditions.join(' AND ');
        }
        
        expertiseQuery += ' GROUP BY e.id, u.first_name, u.last_name ORDER BY e.is_default DESC, e.name ASC';
        
        const result = await query(expertiseQuery);
        
        res.json({
            success: true,
            expertise: result.rows
        });
        
    } catch (error) {
        logger.error('Get expertise error:', error);
        res.status(500).json({
            error: 'Failed to retrieve expertise',
            message: 'Could not load expertise types'
        });
    }
});

router.get('/:id', validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        
        const result = await query(`
            SELECT 
                e.*,
                u.first_name || ' ' || u.last_name as creator_name,
                COUNT(DISTINCT pe.project_id) as usage_count
            FROM ai_expertise e
            LEFT JOIN users u ON u.id = e.created_by
            LEFT JOIN project_expertise pe ON pe.expertise_id = e.id
            WHERE e.id = $1
            GROUP BY e.id, u.first_name, u.last_name
        `, [id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Expertise not found',
                message: 'The requested expertise type does not exist'
            });
        }
        
        res.json({
            success: true,
            expertise: result.rows[0]
        });
        
    } catch (error) {
        logger.error('Get expertise by ID error:', error);
        res.status(500).json({
            error: 'Failed to retrieve expertise',
            message: 'Could not load expertise details'
        });
    }
});

router.post('/', authenticate, async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        const userId = req.user.id;
        const { name, slug, description, icon } = req.body;
        
        if (!name || !slug) {
            return res.status(400).json({
                error: 'Validation error',
                message: 'Name and slug are required'
            });
        }
        
        // Validate plan allows custom expertise creation based on user's client
        const userClientId = req.user.default_client_id;
        if (!userClientId) {
            return res.status(403).json({
                error: 'No client associated',
                message: 'You must belong to a client to create expertise'
            });
        }
        
        const permission = await canCreateCustomExpertise(userClientId);
        if (!permission.allowed) {
            return res.status(403).json({
                error: 'Plan limit exceeded',
                message: 'Your plan does not allow custom expertise creation. Upgrade to Pro or Enterprise.'
            });
        }
        
        const sanitizedName = sanitizeInput(name);
        const sanitizedSlug = sanitizeInput(slug.toLowerCase().replace(/[^a-z0-9-]/g, '-'));
        const sanitizedDescription = sanitizeInput(description || '');
        const sanitizedIcon = sanitizeInput(icon || 'fa-star');
        
        const existingResult = await query(
            'SELECT id FROM ai_expertise WHERE slug = $1',
            [sanitizedSlug]
        );
        
        if (existingResult.rows.length > 0) {
            return res.status(400).json({
                error: 'Duplicate slug',
                message: 'An expertise type with this slug already exists'
            });
        }
        
        const result = await query(`
            INSERT INTO ai_expertise (
                name, slug, description, icon, is_default, is_active, created_by
            ) VALUES ($1, $2, $3, $4, false, true, $5)
            RETURNING *
        `, [sanitizedName, sanitizedSlug, sanitizedDescription, sanitizedIcon, userId]);
        
        logger.info(`Custom expertise created: ${sanitizedName} by user ${userId}`);
        
        res.status(201).json({
            success: true,
            expertise: result.rows[0],
            message: 'Custom expertise created successfully'
        });
        
    } catch (error) {
        logger.error('Create expertise error:', error);
        res.status(500).json({
            error: 'Failed to create expertise',
            message: 'Could not create custom expertise type'
        });
    }
});

router.put('/:id', authenticate, validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
        const { name, description, icon, is_active } = req.body;
        
        const expertiseResult = await query(
            'SELECT * FROM ai_expertise WHERE id = $1',
            [id]
        );
        
        if (expertiseResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Expertise not found',
                message: 'The requested expertise type does not exist'
            });
        }
        
        const expertise = expertiseResult.rows[0];
        
        if (expertise.is_default && !isAdmin) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'Only administrators can edit default expertise types'
            });
        }
        
        if (!expertise.is_default && expertise.created_by !== userId && !isAdmin) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You can only edit expertise you created'
            });
        }
        
        const updates = [];
        const values = [];
        let paramCount = 1;
        
        if (name !== undefined) {
            updates.push(`name = $${paramCount}`);
            values.push(sanitizeInput(name));
            paramCount++;
        }
        
        if (description !== undefined) {
            updates.push(`description = $${paramCount}`);
            values.push(sanitizeInput(description));
            paramCount++;
        }
        
        if (icon !== undefined) {
            updates.push(`icon = $${paramCount}`);
            values.push(sanitizeInput(icon));
            paramCount++;
        }
        
        if (is_active !== undefined && isAdmin) {
            updates.push(`is_active = $${paramCount}`);
            values.push(is_active);
            paramCount++;
        }
        
        if (updates.length === 0) {
            return res.status(400).json({
                error: 'No updates provided',
                message: 'Please provide fields to update'
            });
        }
        
        values.push(id);
        
        const result = await query(`
            UPDATE ai_expertise
            SET ${updates.join(', ')}
            WHERE id = $${paramCount}
            RETURNING *
        `, values);
        
        logger.info(`Expertise updated: ${id} by user ${userId}`);
        
        res.json({
            success: true,
            expertise: result.rows[0],
            message: 'Expertise updated successfully'
        });
        
    } catch (error) {
        logger.error('Update expertise error:', error);
        res.status(500).json({
            error: 'Failed to update expertise',
            message: 'Could not update expertise type'
        });
    }
});

router.delete('/:id', authenticate, validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const isAdmin = ['admin', 'superadmin'].includes(req.user.role);
        
        const expertiseResult = await query(
            'SELECT * FROM ai_expertise WHERE id = $1',
            [id]
        );
        
        if (expertiseResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Expertise not found',
                message: 'The requested expertise type does not exist'
            });
        }
        
        const expertise = expertiseResult.rows[0];
        
        if (expertise.is_default && !isAdmin) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'Only administrators can delete default expertise types'
            });
        }
        
        if (!expertise.is_default && expertise.created_by !== userId && !isAdmin) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You can only delete expertise you created'
            });
        }
        
        const usageResult = await query(
            'SELECT COUNT(*) as count FROM project_expertise WHERE expertise_id = $1',
            [id]
        );
        
        if (parseInt(usageResult.rows[0].count) > 0) {
            return res.status(400).json({
                error: 'Expertise in use',
                message: 'This expertise type is currently used by tools and cannot be deleted'
            });
        }
        
        await query('DELETE FROM ai_expertise WHERE id = $1', [id]);
        
        logger.info(`Expertise deleted: ${id} by user ${userId}`);
        
        res.json({
            success: true,
            message: 'Expertise deleted successfully'
        });
        
    } catch (error) {
        logger.error('Delete expertise error:', error);
        res.status(500).json({
            error: 'Failed to delete expertise',
            message: 'Could not delete expertise type'
        });
    }
});

module.exports = router;
