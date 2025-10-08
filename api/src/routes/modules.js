// Module Management Routes
// Handles module and feature management with access control

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../config/database');
const { authenticate, authorize, optionalAuth } = require('../middleware/auth');
const { validateUUID } = require('../middleware/validation');
const { logger } = require('../utils/logger');
const { 
    hasModuleAccess,
    getFeatureValue,
    getClientFeatures,
    isFeatureEnabled
} = require('../utils/featureAccess');
const {
    sanitizeInput,
    validatePagination
} = require('../utils/security');

const router = express.Router();

// GET /api/modules - List modules (all for admin, active only for others)
router.get('/', optionalAuth, async (req, res) => {
    try {
        const { page = 1, limit = 20, include_features = false, for_customization = false } = req.query;
        const offset = (page - 1) * limit;
        
        // Check if user is admin
        const isAdmin = req.user && ['admin', 'superadmin'].includes(req.user.role);
        
        // Build WHERE clause based on admin status
        const whereClause = isAdmin ? '' : 'WHERE m.is_active = true';
        
        // Base query for modules
        let modulesQuery = `
            SELECT 
                m.id,
                m.name,
                m.slug,
                m.description,
                m.version,
                m.icon,
                m.is_active,
                m.is_core,
                m.settings,
                m.price_monthly,
                m.price_yearly,
                COUNT(DISTINCT mf.id) as feature_count
            FROM modules m
            LEFT JOIN module_features mf ON mf.module_id = m.id AND mf.is_active = true
            ${whereClause}
            GROUP BY m.id
            ORDER BY m.is_core DESC, m.name ASC
            LIMIT $1 OFFSET $2
        `;
        
        const modulesResult = await query(modulesQuery, [limit, offset]);
        
        // Get total count for pagination
        const countQuery = isAdmin 
            ? 'SELECT COUNT(*) FROM modules'
            : 'SELECT COUNT(*) FROM modules WHERE is_active = true';
        const countResult = await query(countQuery);
        const totalCount = parseInt(countResult.rows[0].count);
        
        // If user is authenticated, check their access to each module
        let modules = modulesResult.rows;
        if (req.user && req.user.default_client_id) {
            const clientId = req.user.default_client_id;
            
            // Check access for each module
            for (let module of modules) {
                module.has_access = await hasModuleAccess(clientId, module.slug);
                
                // Include features if requested
                // For customization: include all features regardless of access
                // For normal use: only include features for accessible modules
                if (include_features === 'true' && (for_customization === 'true' || module.has_access)) {
                    const featuresResult = await query(`
                        SELECT 
                            mf.id,
                            mf.name,
                            mf.slug,
                            mf.description,
                            mf.feature_type,
                            mf.settings,
                            mf.price_monthly,
                            mf.price_yearly
                        FROM module_features mf
                        WHERE mf.module_id = $1 AND mf.is_active = true
                        ORDER BY mf.name
                    `, [module.id]);
                    
                    module.features = [];
                    for (let feature of featuresResult.rows) {
                        // Only get feature values if user has access (not for customization preview)
                        if (module.has_access) {
                            const value = await getFeatureValue(clientId, module.slug, feature.slug);
                            feature.value = value;
                        }
                        module.features.push(feature);
                    }
                }
            }
        }
        
        res.json({
            success: true,
            modules,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: totalCount,
                pages: Math.ceil(totalCount / limit)
            }
        });
        
    } catch (error) {
        logger.error('Get modules error:', error);
        res.status(500).json({
            error: 'Failed to retrieve modules',
            message: 'Could not load modules list'
        });
    }
});

// GET /api/modules/:id - Get module details with features
router.get('/:id', optionalAuth, validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        
        // Check if user is admin
        const isAdmin = req.user && ['admin', 'superadmin'].includes(req.user.role);
        
        // Get module details - admins can see inactive modules too
        const whereClause = isAdmin 
            ? 'WHERE id = $1'
            : 'WHERE id = $1 AND is_active = true';
        
        const moduleResult = await query(
            `SELECT * FROM modules ${whereClause}`,
            [id]
        );
        
        if (moduleResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Module not found',
                message: 'The requested module does not exist'
            });
        }
        
        const module = moduleResult.rows[0];
        
        // Get all features for this module
        const featuresResult = await query(`
            SELECT 
                id,
                name,
                slug,
                description,
                feature_type,
                settings,
                is_active,
                price_monthly,
                price_yearly
            FROM module_features
            WHERE module_id = $1
            ORDER BY name
        `, [id]);
        
        module.features = featuresResult.rows;
        
        // If user is authenticated, check access and include feature values
        if (req.user && req.user.default_client_id) {
            const clientId = req.user.default_client_id;
            module.has_access = await hasModuleAccess(clientId, module.slug);
            
            if (module.has_access) {
                // Add feature values for each feature
                for (let feature of module.features) {
                    if (feature.is_active) {
                        const value = await getFeatureValue(clientId, module.slug, feature.slug);
                        feature.value = value;
                        feature.is_enabled = await isFeatureEnabled(clientId, module.slug, feature.slug);
                    }
                }
            }
        }
        
        res.json({
            success: true,
            module
        });
        
    } catch (error) {
        logger.error('Get module error:', error);
        res.status(500).json({
            error: 'Failed to retrieve module',
            message: 'Could not load module details'
        });
    }
});

// PUT /api/modules/:id - Update module (admin only)
router.put('/:id', authenticate, authorize('admin'), validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const {
            name,
            description,
            version,
            icon,
            is_active,
            settings,
            price_monthly,
            price_yearly
        } = req.body;
        
        // Build update query dynamically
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
        
        if (version !== undefined) {
            updates.push(`version = $${paramCount}`);
            values.push(sanitizeInput(version));
            paramCount++;
        }
        
        if (icon !== undefined) {
            updates.push(`icon = $${paramCount}`);
            values.push(sanitizeInput(icon));
            paramCount++;
        }
        
        if (is_active !== undefined) {
            updates.push(`is_active = $${paramCount}`);
            values.push(is_active);
            paramCount++;
        }
        
        if (settings !== undefined) {
            updates.push(`settings = $${paramCount}`);
            values.push(settings);
            paramCount++;
        }
        
        if (price_monthly !== undefined) {
            updates.push(`price_monthly = $${paramCount}`);
            values.push(price_monthly);
            paramCount++;
        }
        
        if (price_yearly !== undefined) {
            updates.push(`price_yearly = $${paramCount}`);
            values.push(price_yearly);
            paramCount++;
        }
        
        if (updates.length === 0) {
            return res.status(400).json({
                error: 'No updates provided',
                message: 'Please provide at least one field to update'
            });
        }
        
        values.push(id);
        
        const updateQuery = `
            UPDATE modules 
            SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP
            WHERE id = $${paramCount}
            RETURNING *
        `;
        
        const result = await query(updateQuery, values);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Module not found',
                message: 'The requested module does not exist'
            });
        }
        
        res.json({
            success: true,
            module: result.rows[0],
            message: 'Module updated successfully'
        });
        
    } catch (error) {
        logger.error('Update module error:', error);
        res.status(500).json({
            error: 'Failed to update module',
            message: 'Could not update module'
        });
    }
});

// GET /api/modules/:id/features - Get features for a module
router.get('/:id/features', validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const { active_only = true } = req.query;
        
        // Verify module exists
        const moduleResult = await query(
            'SELECT id, slug, name FROM modules WHERE id = $1',
            [id]
        );
        
        if (moduleResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Module not found',
                message: 'The requested module does not exist'
            });
        }
        
        const module = moduleResult.rows[0];
        
        // Get features
        let featuresQuery = `
            SELECT 
                id,
                name,
                slug,
                description,
                feature_type,
                settings,
                is_active,
                price_monthly,
                price_yearly,
                created_at,
                updated_at
            FROM module_features
            WHERE module_id = $1
        `;
        
        if (active_only === 'true' || active_only === true) {
            featuresQuery += ' AND is_active = true';
        }
        
        featuresQuery += ' ORDER BY name';
        
        const featuresResult = await query(featuresQuery, [id]);
        
        const features = featuresResult.rows;
        
        // If user is authenticated, add feature values
        if (req.user && req.user.default_client_id) {
            const clientId = req.user.default_client_id;
            const hasAccess = await hasModuleAccess(clientId, module.slug);
            
            if (hasAccess) {
                for (let feature of features) {
                    const value = await getFeatureValue(clientId, module.slug, feature.slug);
                    feature.value = value;
                    feature.is_enabled = await isFeatureEnabled(clientId, module.slug, feature.slug);
                }
            }
        }
        
        res.json({
            success: true,
            module: {
                id: module.id,
                name: module.name,
                slug: module.slug
            },
            features
        });
        
    } catch (error) {
        logger.error('Get module features error:', error);
        res.status(500).json({
            error: 'Failed to retrieve features',
            message: 'Could not load module features'
        });
    }
});

// POST /api/modules/:id/features - Add feature to module (admin only)
router.post('/:id/features', authenticate, authorize('admin'), validateUUID('id'), async (req, res) => {
    try {
        const { id: moduleId } = req.params;
        const {
            name,
            slug,
            description,
            feature_type,
            settings,
            is_active = true,
            price_monthly,
            price_yearly
        } = req.body;
        
        // Validate required fields
        if (!name || !slug || !feature_type) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'Name, slug, and feature_type are required'
            });
        }
        
        // Verify module exists
        const moduleResult = await query(
            'SELECT id FROM modules WHERE id = $1',
            [moduleId]
        );
        
        if (moduleResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Module not found',
                message: 'The requested module does not exist'
            });
        }
        
        // Check if feature slug already exists for this module
        const existingFeature = await query(
            'SELECT id FROM module_features WHERE module_id = $1 AND slug = $2',
            [moduleId, slug]
        );
        
        if (existingFeature.rows.length > 0) {
            return res.status(409).json({
                error: 'Feature already exists',
                message: 'A feature with this slug already exists for this module'
            });
        }
        
        // Create the feature
        const result = await query(`
            INSERT INTO module_features (
                module_id, name, slug, description, feature_type, settings, is_active, price_monthly, price_yearly
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *
        `, [moduleId, sanitizeInput(name), sanitizeInput(slug), 
            sanitizeInput(description), feature_type, settings || {}, is_active, price_monthly, price_yearly]);
        
        res.status(201).json({
            success: true,
            feature: result.rows[0],
            message: 'Feature added successfully'
        });
        
    } catch (error) {
        logger.error('Add feature error:', error);
        res.status(500).json({
            error: 'Failed to add feature',
            message: 'Could not add feature to module'
        });
    }
});

// PUT /api/modules/features/:id - Update feature (admin only)
router.put('/features/:id', authenticate, authorize('admin'), validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const {
            name,
            description,
            feature_type,
            settings,
            is_active,
            price_monthly,
            price_yearly
        } = req.body;
        
        // Build update query dynamically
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
        
        if (feature_type !== undefined) {
            updates.push(`feature_type = $${paramCount}`);
            values.push(feature_type);
            paramCount++;
        }
        
        if (settings !== undefined) {
            updates.push(`settings = $${paramCount}`);
            values.push(settings);
            paramCount++;
        }
        
        if (is_active !== undefined) {
            updates.push(`is_active = $${paramCount}`);
            values.push(is_active);
            paramCount++;
        }
        
        if (price_monthly !== undefined) {
            updates.push(`price_monthly = $${paramCount}`);
            values.push(price_monthly);
            paramCount++;
        }
        
        if (price_yearly !== undefined) {
            updates.push(`price_yearly = $${paramCount}`);
            values.push(price_yearly);
            paramCount++;
        }
        
        if (updates.length === 0) {
            return res.status(400).json({
                error: 'No updates provided',
                message: 'Please provide at least one field to update'
            });
        }
        
        values.push(id);
        
        const updateQuery = `
            UPDATE module_features 
            SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP
            WHERE id = $${paramCount}
            RETURNING *
        `;
        
        const result = await query(updateQuery, values);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Feature not found',
                message: 'The requested feature does not exist'
            });
        }
        
        res.json({
            success: true,
            feature: result.rows[0],
            message: 'Feature updated successfully'
        });
        
    } catch (error) {
        logger.error('Update feature error:', error);
        res.status(500).json({
            error: 'Failed to update feature',
            message: 'Could not update feature'
        });
    }
});

// DELETE /api/modules/features/:id - Delete feature (admin only)
router.delete('/features/:id', authenticate, authorize('admin'), validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        
        // Check if feature exists and get module info
        const featureResult = await query(`
            SELECT mf.*, m.name as module_name
            FROM module_features mf
            JOIN modules m ON m.id = mf.module_id
            WHERE mf.id = $1
        `, [id]);
        
        if (featureResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Feature not found',
                message: 'The requested feature does not exist'
            });
        }
        
        const feature = featureResult.rows[0];
        
        // Check if feature is being used in any packages
        const packageUsageResult = await query(
            'SELECT COUNT(*) FROM package_features WHERE feature_id = $1',
            [id]
        );
        
        if (parseInt(packageUsageResult.rows[0].count) > 0) {
            return res.status(400).json({
                error: 'Feature in use',
                message: 'Cannot delete feature that is being used in packages. Remove it from all packages first.'
            });
        }
        
        // Delete the feature
        await query('DELETE FROM module_features WHERE id = $1', [id]);
        
        res.json({
            success: true,
            message: `Feature "${feature.name}" deleted from module "${feature.module_name}"`
        });
        
    } catch (error) {
        logger.error('Delete feature error:', error);
        res.status(500).json({
            error: 'Failed to delete feature',
            message: 'Could not delete feature'
        });
    }
});

module.exports = router;