// Package Management Routes
// Handles monetization packages and feature management

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');
const { query, transaction } = require('../config/database');
const { authenticate, authorize, verifyToken } = require('../middleware/auth');
const { validateUUID } = require('../middleware/validation');
const { logger } = require('../utils/logger');
const {
    sanitizeInput,
    validatePagination
} = require('../utils/security');

const router = express.Router();

// GET /api/packages - List packages (all for admin, active only for others)
router.get('/', async (req, res) => {
    try {
        const { include_features = false } = req.query;
        
        // Check if authenticated and is admin
        let isAdmin = false;
        if (req.headers.authorization) {
            try {
                // Extract and verify token
                const token = req.headers.authorization.replace('Bearer ', '');
                const decoded = verifyToken(token);
                
                // Check user role
                const userResult = await query('SELECT role FROM users WHERE id = $1', [decoded.id]);
                if (userResult.rows.length > 0) {
                    isAdmin = ['admin', 'superadmin'].includes(userResult.rows[0].role);
                }
            } catch (error) {
                // Token verification failed, continue as non-admin
                logger.debug('Token verification failed in packages endpoint:', error.message);
            }
        }
        
        // Build WHERE clause based on admin status
        const whereClause = isAdmin ? '' : 'WHERE p.is_active = true';
        
        // Get packages with conditional filtering
        const packagesQuery = `
            SELECT 
                p.id,
                p.name,
                p.slug,
                p.description,
                p.price_monthly,
                p.price_yearly,
                p.trial_days,
                p.is_active,
                p.is_default,
                p.sort_order,
                p.is_customizable,
                p.allow_module_selection,
                p.allow_feature_selection,
                p.base_price_monthly,
                p.base_price_yearly,
                COUNT(DISTINCT pm.module_id) as module_count,
                COUNT(DISTINCT pf.feature_id) as feature_count
            FROM monetization_packages p
            LEFT JOIN package_modules pm ON pm.package_id = p.id
            LEFT JOIN package_features pf ON pf.package_id = p.id
            ${whereClause}
            GROUP BY p.id
            ORDER BY p.sort_order ASC, p.name ASC
        `;
        
        const packagesResult = await query(packagesQuery);
        let packages = packagesResult.rows;
        
        // If include_features is requested, get features for each package
        if (include_features === 'true') {
            for (let pkg of packages) {
                // Get modules included in the package
                const modulesResult = await query(`
                    SELECT
                        m.id,
                        m.name,
                        m.slug,
                        m.description,
                        m.icon,
                        pm.is_enabled
                    FROM package_modules pm
                    JOIN modules m ON m.id = pm.module_id
                    WHERE pm.package_id = $1 AND m.is_active = true
                    ORDER BY m.name
                `, [pkg.id]);
                
                pkg.modules = modulesResult.rows;
                
                // Get features organized by module
                const featuresResult = await query(`
                    SELECT
                        m.slug as module_slug,
                        m.name as module_name,
                        mf.slug as feature_slug,
                        mf.name as feature_name,
                        mf.feature_type,
                        mf.settings,
                        pf.feature_value
                    FROM package_features pf
                    JOIN module_features mf ON mf.id = pf.feature_id
                    JOIN modules m ON m.id = mf.module_id
                    WHERE pf.package_id = $1
                        AND m.is_active = true
                        AND mf.is_active = true
                    ORDER BY m.slug, mf.slug
                `, [pkg.id]);
                
                // Organize features by module
                pkg.features = {};
                for (let feature of featuresResult.rows) {
                    if (!pkg.features[feature.module_slug]) {
                        pkg.features[feature.module_slug] = {};
                    }
                    pkg.features[feature.module_slug][feature.feature_slug] = feature.feature_value;
                }
            }
        }
        
        res.json({
            success: true,
            packages
        });
        
    } catch (error) {
        logger.error('Get packages error:', error);
        res.status(500).json({
            error: 'Failed to retrieve packages',
            message: 'Could not load packages list'
        });
    }
});

// GET /api/packages/:id - Get package details with features (public)
router.get('/:id', validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        
        // Get package details
        const packageResult = await query(
            'SELECT * FROM monetization_packages WHERE id = $1',
            [id]
        );
        
        if (packageResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Package not found',
                message: 'The requested package does not exist'
            });
        }
        
        const pkg = packageResult.rows[0];
        
        // Get modules included in the package
        const modulesResult = await query(`
            SELECT
                m.id,
                m.name,
                m.slug,
                m.description,
                m.icon,
                m.version,
                pm.is_enabled
            FROM package_modules pm
            JOIN modules m ON m.id = pm.module_id
            WHERE pm.package_id = $1 AND m.is_active = true
            ORDER BY m.name
        `, [id]);

        pkg.modules = modulesResult.rows;

        // Get all features with their values
        const featuresResult = await query(`
            SELECT
                m.id as module_id,
                m.slug as module_slug,
                m.name as module_name,
                mf.id as feature_id,
                mf.slug as feature_slug,
                mf.name as feature_name,
                mf.description as feature_description,
                mf.feature_type,
                pf.feature_value,
                mf.settings
            FROM package_features pf
            JOIN module_features mf ON mf.id = pf.feature_id
            JOIN modules m ON m.id = mf.module_id
            WHERE pf.package_id = $1
                AND m.is_active = true
                AND mf.is_active = true
            ORDER BY m.slug, mf.slug
        `, [id]);
        
        // Organize features by module
        pkg.features_by_module = {};
        pkg.features_list = [];
        pkg.features = {};  // Add simple format for compatibility

        for (let feature of featuresResult.rows) {
            if (!pkg.features_by_module[feature.module_slug]) {
                pkg.features_by_module[feature.module_slug] = {
                    module_id: feature.module_id,
                    module_name: feature.module_name,
                    features: {}
                };
            }
            
            pkg.features_by_module[feature.module_slug].features[feature.feature_slug] = {
                id: feature.feature_id,
                name: feature.feature_name,
                description: feature.feature_description,
                type: feature.feature_type,
                value: feature.feature_value,
                settings: feature.settings
            };

            pkg.features_list.push({
                module_slug: feature.module_slug,
                module_name: feature.module_name,
                feature_slug: feature.feature_slug,
                feature_name: feature.feature_name,
                feature_type: feature.feature_type,
                feature_value: feature.feature_value,
                settings: feature.settings
            });

            // Add to simple format for compatibility
            if (!pkg.features[feature.module_slug]) {
                pkg.features[feature.module_slug] = {};
            }
            pkg.features[feature.module_slug][feature.feature_slug] = feature.feature_value;
        }

        // Add features array to each module for frontend compatibility
        for (let module of pkg.modules) {
            module.features = featuresResult.rows
                .filter(f => f.module_id === module.id)
                .map(f => ({
                    feature_id: f.feature_id,
                    id: f.feature_id,
                    slug: f.feature_slug,
                    name: f.feature_name,
                    description: f.feature_description,
                    feature_type: f.feature_type,
                    type: f.feature_type,
                    value: f.feature_value,
                    feature_value: f.feature_value,
                    settings: f.settings
                }));
        }

        res.json({
            success: true,
            package: pkg
        });
        
    } catch (error) {
        logger.error('Get package error:', error);
        res.status(500).json({
            error: 'Failed to retrieve package',
            message: 'Could not load package details'
        });
    }
});

// POST /api/packages - Create new package (admin only)
router.post('/', authenticate, authorize('admin'), async (req, res) => {
    try {
        const {
            name,
            slug,
            description,
            price_monthly,
            price_yearly,
            trial_days = 0,
            is_active = true,
            is_default = false,
            sort_order = 0,
            is_customizable = false,
            allow_module_selection = false,
            allow_feature_selection = false,
            base_price_monthly,
            base_price_yearly,
            modules = [],
            features = {}
        } = req.body;
        
        // Validate required fields
        if (!name || !slug) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'Name and slug are required'
            });
        }
        
        // Check if slug already exists
        const existingPackage = await query(
            'SELECT id FROM monetization_packages WHERE slug = $1',
            [slug]
        );
        
        if (existingPackage.rows.length > 0) {
            return res.status(409).json({
                error: 'Package already exists',
                message: 'A package with this slug already exists'
            });
        }
        
        // Create package with transaction
        const result = await transaction(async (client) => {
            // If this is set as default, unset other defaults
            if (is_default) {
                await client.query(
                    'UPDATE monetization_packages SET is_default = false WHERE is_default = true'
                );
            }
            
            // Create package
            const packageResult = await client.query(`
                INSERT INTO monetization_packages (
                    name, slug, description, price_monthly, price_yearly,
                    trial_days, is_active, is_default, sort_order,
                    is_customizable, allow_module_selection, allow_feature_selection,
                    base_price_monthly, base_price_yearly
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
                RETURNING *
            `, [sanitizeInput(name), sanitizeInput(slug), sanitizeInput(description),
                price_monthly, price_yearly, trial_days, is_active, is_default, sort_order,
                is_customizable, allow_module_selection, allow_feature_selection,
                base_price_monthly, base_price_yearly]);
            
            const pkg = packageResult.rows[0];
            
            // Add modules to package
            for (let moduleData of modules) {
                const moduleId = typeof moduleData === 'object' ? moduleData.module_id : moduleData;

                await client.query(`
                    INSERT INTO package_modules (package_id, module_id, is_enabled)
                    VALUES ($1, $2, true)
                `, [pkg.id, moduleId]);
            }
            
            // Add features to package
            for (let [moduleSlug, moduleFeatures] of Object.entries(features)) {
                // Get module ID
                const moduleResult = await client.query(
                    'SELECT id FROM modules WHERE slug = $1',
                    [moduleSlug]
                );
                
                if (moduleResult.rows.length > 0) {
                    const moduleId = moduleResult.rows[0].id;
                    
                    // Add each feature
                    for (let [featureSlug, featureData] of Object.entries(moduleFeatures)) {
                        // Get feature ID
                        const featureResult = await client.query(
                            'SELECT id FROM module_features WHERE module_id = $1 AND slug = $2',
                            [moduleId, featureSlug]
                        );
                        
                        if (featureResult.rows.length > 0) {
                            // Support both old format (direct value) and new format (object with value and status)
                            let featureValue, status;
                            if (typeof featureData === 'object' && featureData !== null && !Array.isArray(featureData) && (featureData.value !== undefined || featureData.status !== undefined)) {
                                featureValue = featureData.value !== undefined ? featureData.value : featureData;
                                status = featureData.status || 'included';
                            } else {
                                featureValue = featureData;
                                status = 'included';
                            }

                            // Normalize feature value to proper JSONB format
                            let jsonbValue;
                            if (typeof featureValue === 'number') {
                                jsonbValue = featureValue; // Store numbers as JSONB numbers
                            } else if (typeof featureValue === 'boolean') {
                                jsonbValue = featureValue; // Store booleans as JSONB booleans
                            } else if (typeof featureValue === 'string') {
                                // Try to parse numeric strings
                                const numValue = parseInt(featureValue);
                                jsonbValue = isNaN(numValue) ? featureValue : numValue;
                            } else {
                                jsonbValue = featureValue; // Objects/arrays as-is
                            }

                            await client.query(`
                                INSERT INTO package_features (package_id, feature_id, feature_value)
                                VALUES ($1, $2, $3)
                            `, [pkg.id, featureResult.rows[0].id, JSON.stringify(jsonbValue)]);
                        }
                    }
                }
            }
            
            return pkg;
        });
        
        res.status(201).json({
            success: true,
            package: result,
            message: 'Package created successfully'
        });
        
    } catch (error) {
        logger.error('Create package error:', error);
        res.status(500).json({
            error: 'Failed to create package',
            message: 'Could not create package'
        });
    }
});

// PUT /api/packages/:id - Update package (admin only)
router.put('/:id', authenticate, authorize('admin'), validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const {
            name,
            description,
            price_monthly,
            price_yearly,
            trial_days,
            is_active,
            is_default,
            sort_order,
            is_customizable,
            allow_module_selection,
            allow_feature_selection,
            base_price_monthly,
            base_price_yearly,
            modules,
            features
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
        
        if (trial_days !== undefined) {
            updates.push(`trial_days = $${paramCount}`);
            values.push(trial_days);
            paramCount++;
        }
        
        if (is_active !== undefined) {
            updates.push(`is_active = $${paramCount}`);
            values.push(is_active);
            paramCount++;
        }
        
        if (is_default !== undefined) {
            updates.push(`is_default = $${paramCount}`);
            values.push(is_default);
            paramCount++;
        }
        
        if (sort_order !== undefined) {
            updates.push(`sort_order = $${paramCount}`);
            values.push(sort_order);
            paramCount++;
        }
        
        if (is_customizable !== undefined) {
            updates.push(`is_customizable = $${paramCount}`);
            values.push(is_customizable);
            paramCount++;
        }
        
        if (allow_module_selection !== undefined) {
            updates.push(`allow_module_selection = $${paramCount}`);
            values.push(allow_module_selection);
            paramCount++;
        }
        
        if (allow_feature_selection !== undefined) {
            updates.push(`allow_feature_selection = $${paramCount}`);
            values.push(allow_feature_selection);
            paramCount++;
        }
        
        if (base_price_monthly !== undefined) {
            updates.push(`base_price_monthly = $${paramCount}`);
            values.push(base_price_monthly);
            paramCount++;
        }
        
        if (base_price_yearly !== undefined) {
            updates.push(`base_price_yearly = $${paramCount}`);
            values.push(base_price_yearly);
            paramCount++;
        }
        
        if (updates.length === 0) {
            return res.status(400).json({
                error: 'No updates provided',
                message: 'Please provide at least one field to update'
            });
        }
        
        values.push(id);

        // Use transaction for all updates
        const result = await transaction(async (client) => {
            // If setting as default, unset other defaults
            if (is_default === true) {
                await client.query(
                    'UPDATE monetization_packages SET is_default = false WHERE is_default = true AND id != $1',
                    [id]
                );
            }

            // Update basic package fields
            const updateQuery = `
                UPDATE monetization_packages
                SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP
                WHERE id = $${paramCount}
                RETURNING *
            `;

            const updateResult = await client.query(updateQuery, values);

            // Update modules if provided
            if (modules !== undefined && Array.isArray(modules)) {
                // Delete existing package_modules
                await client.query('DELETE FROM package_modules WHERE package_id = $1', [id]);

                // Add new modules
                for (let moduleData of modules) {
                    const moduleId = typeof moduleData === 'object' ? moduleData.module_id || moduleData.id : moduleData;

                    if (moduleId) {
                        await client.query(`
                            INSERT INTO package_modules (package_id, module_id, is_enabled)
                            VALUES ($1, $2, true)
                        `, [id, moduleId]);
                    }
                }
            }

            // Update features if provided
            if (features !== undefined && typeof features === 'object') {
                const featureCount = Object.keys(features).reduce((sum, moduleSlug) => {
                    return sum + Object.keys(features[moduleSlug]).length;
                }, 0);

                logger.info(`[Package Save] Updating package ${id}:`, {
                    package_name: updateResult.rows[0].name,
                    modules_count: modules ? modules.length : 'not updated',
                    features_count: featureCount,
                    features_detail: JSON.stringify(features, null, 2)
                });

                // Delete existing package_features
                await client.query('DELETE FROM package_features WHERE package_id = $1', [id]);

                // Add new features
                for (let [moduleSlug, moduleFeatures] of Object.entries(features)) {
                    // Get module ID
                    const moduleResult = await client.query(
                        'SELECT id FROM modules WHERE slug = $1',
                        [moduleSlug]
                    );

                    if (moduleResult.rows.length > 0) {
                        const moduleId = moduleResult.rows[0].id;

                        // Add each feature
                        for (let [featureSlug, featureData] of Object.entries(moduleFeatures)) {
                            // Get feature ID
                            const featureResult = await client.query(
                                'SELECT id FROM module_features WHERE module_id = $1 AND slug = $2',
                                [moduleId, featureSlug]
                            );

                            if (featureResult.rows.length > 0) {
                                // Support both old format (direct value) and new format (object with value and status)
                                let featureValue, status;
                                if (typeof featureData === 'object' && featureData !== null && !Array.isArray(featureData) && (featureData.value !== undefined || featureData.status !== undefined)) {
                                    featureValue = featureData.value !== undefined ? featureData.value : featureData;
                                    status = featureData.status || 'included';
                                } else {
                                    featureValue = featureData;
                                    status = 'included';
                                }

                                // Normalize feature value to proper JSONB format
                                let jsonbValue;
                                if (typeof featureValue === 'number') {
                                    jsonbValue = featureValue; // Store numbers as JSONB numbers
                                } else if (typeof featureValue === 'boolean') {
                                    jsonbValue = featureValue; // Store booleans as JSONB booleans
                                } else if (typeof featureValue === 'string') {
                                    // Try to parse numeric strings
                                    const numValue = parseInt(featureValue);
                                    jsonbValue = isNaN(numValue) ? featureValue : numValue;
                                } else {
                                    jsonbValue = featureValue; // Objects/arrays as-is
                                }

                                await client.query(`
                                    INSERT INTO package_features (package_id, feature_id, feature_value)
                                    VALUES ($1, $2, $3)
                                `, [id, featureResult.rows[0].id, JSON.stringify(jsonbValue)]);
                            }
                        }
                    }
                }

                logger.info(`[Package Save] Successfully saved ${featureCount} features for package ${id}`);
            }

            return updateResult;
        });
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Package not found',
                message: 'The requested package does not exist'
            });
        }
        
        res.json({
            success: true,
            package: result.rows[0],
            message: 'Package updated successfully'
        });
        
    } catch (error) {
        logger.error('Update package error:', error);
        res.status(500).json({
            error: 'Failed to update package',
            message: 'Could not update package'
        });
    }
});

// DELETE /api/packages/:id - Delete package (admin only)
router.delete('/:id', authenticate, authorize('admin'), validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        
        // Check if package exists
        const packageResult = await query(
            'SELECT * FROM monetization_packages WHERE id = $1',
            [id]
        );
        
        if (packageResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Package not found',
                message: 'The requested package does not exist'
            });
        }
        
        const pkg = packageResult.rows[0];
        
        // Check if package is being used by any clients
        const subscriptionResult = await query(
            'SELECT COUNT(*) FROM client_package_subscriptions WHERE package_id = $1 AND status IN ($2, $3)',
            [id, 'active', 'trial']
        );
        
        if (parseInt(subscriptionResult.rows[0].count) > 0) {
            return res.status(400).json({
                error: 'Package in use',
                message: 'Cannot delete package that has active subscriptions. Deactivate it instead.'
            });
        }
        
        // Delete the package (cascade will handle related records)
        await query('DELETE FROM monetization_packages WHERE id = $1', [id]);
        
        res.json({
            success: true,
            message: `Package "${pkg.name}" deleted successfully`
        });
        
    } catch (error) {
        logger.error('Delete package error:', error);
        res.status(500).json({
            error: 'Failed to delete package',
            message: 'Could not delete package'
        });
    }
});

// GET /api/packages/:id/features - Get all features included in package
router.get('/:id/features', validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const { group_by_module = true } = req.query;
        
        // Verify package exists
        const packageResult = await query(
            'SELECT id, name, slug FROM monetization_packages WHERE id = $1',
            [id]
        );
        
        if (packageResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Package not found',
                message: 'The requested package does not exist'
            });
        }
        
        const pkg = packageResult.rows[0];
        
        // Get all features for this package
        const featuresResult = await query(`
            SELECT 
                m.id as module_id,
                m.name as module_name,
                m.slug as module_slug,
                m.icon as module_icon,
                mf.id as feature_id,
                mf.name as feature_name,
                mf.slug as feature_slug,
                mf.description as feature_description,
                mf.feature_type,
                mf.price_monthly,
                mf.price_yearly,
                pf.feature_value,
                pf.status
            FROM package_features pf
            JOIN module_features mf ON mf.id = pf.feature_id
            JOIN modules m ON m.id = mf.module_id
            WHERE pf.package_id = $1 
                AND m.is_active = true 
                AND mf.is_active = true
            ORDER BY m.name, mf.name
        `, [id]);
        
        let features;
        
        if (group_by_module === 'true' || group_by_module === true) {
            // Group features by module
            features = {};
            for (let row of featuresResult.rows) {
                if (!features[row.module_slug]) {
                    features[row.module_slug] = {
                        id: row.module_id,
                        name: row.module_name,
                        slug: row.module_slug,
                        icon: row.module_icon,
                        features: []
                    };
                }
                
                features[row.module_slug].features.push({
                    id: row.feature_id,
                    name: row.feature_name,
                    slug: row.feature_slug,
                    description: row.feature_description,
                    type: row.feature_type,
                    value: row.feature_value,
                    status: row.status,
                    price_monthly: row.price_monthly,
                    price_yearly: row.price_yearly
                });
            }
        } else {
            // Return flat list
            features = featuresResult.rows.map(row => ({
                module_id: row.module_id,
                module_name: row.module_name,
                module_slug: row.module_slug,
                feature_id: row.feature_id,
                feature_name: row.feature_name,
                feature_slug: row.feature_slug,
                feature_description: row.feature_description,
                feature_type: row.feature_type,
                feature_value: row.feature_value,
                status: row.status,
                price_monthly: row.price_monthly,
                price_yearly: row.price_yearly
            }));
        }
        
        res.json({
            success: true,
            package: {
                id: pkg.id,
                name: pkg.name,
                slug: pkg.slug
            },
            features
        });
        
    } catch (error) {
        logger.error('Get package features error:', error);
        res.status(500).json({
            error: 'Failed to retrieve features',
            message: 'Could not load package features'
        });
    }
});

// PUT /api/packages/:id/features - Update package features (admin only)
router.put('/:id/features', authenticate, authorize('admin'), validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const { features } = req.body;
        
        if (!features || typeof features !== 'object') {
            return res.status(400).json({
                error: 'Invalid features data',
                message: 'Features must be provided as an object'
            });
        }
        
        // Verify package exists
        const packageResult = await query(
            'SELECT id, name FROM monetization_packages WHERE id = $1',
            [id]
        );
        
        if (packageResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Package not found',
                message: 'The requested package does not exist'
            });
        }
        
        const pkg = packageResult.rows[0];
        
        // Update features in transaction
        await transaction(async (client) => {
            // Clear existing features for this package
            await client.query(
                'DELETE FROM package_features WHERE package_id = $1',
                [id]
            );
            
            // Add new features
            for (let [moduleSlug, moduleFeatures] of Object.entries(features)) {
                // Get module ID
                const moduleResult = await client.query(
                    'SELECT id FROM modules WHERE slug = $1 AND is_active = true',
                    [moduleSlug]
                );
                
                if (moduleResult.rows.length > 0) {
                    const moduleId = moduleResult.rows[0].id;
                    
                    // Ensure package includes this module
                    const packageModuleResult = await client.query(
                        'SELECT id FROM package_modules WHERE package_id = $1 AND module_id = $2',
                        [id, moduleId]
                    );
                    
                    if (packageModuleResult.rows.length === 0) {
                        // Add module to package
                        await client.query(`
                            INSERT INTO package_modules (package_id, module_id, is_enabled)
                            VALUES ($1, $2, true)
                        `, [id, moduleId]);
                    }
                    
                    // Add each feature
                    for (let [featureSlug, featureData] of Object.entries(moduleFeatures)) {
                        // Get feature ID
                        const featureResult = await client.query(
                            'SELECT id FROM module_features WHERE module_id = $1 AND slug = $2 AND is_active = true',
                            [moduleId, featureSlug]
                        );
                        
                        if (featureResult.rows.length > 0) {
                            // Support both old format (direct value) and new format (object with value and status)
                            let featureValue;
                            if (typeof featureData === 'object' && featureData !== null && !Array.isArray(featureData) && featureData.value !== undefined) {
                                featureValue = featureData.value;
                            } else {
                                featureValue = featureData;
                            }

                            // Normalize feature value to proper JSONB format
                            let jsonbValue;
                            if (typeof featureValue === 'number') {
                                jsonbValue = featureValue; // Store numbers as JSONB numbers
                            } else if (typeof featureValue === 'boolean') {
                                jsonbValue = featureValue; // Store booleans as JSONB booleans
                            } else if (typeof featureValue === 'string') {
                                // Try to parse numeric strings
                                const numValue = parseInt(featureValue);
                                jsonbValue = isNaN(numValue) ? featureValue : numValue;
                            } else {
                                jsonbValue = featureValue; // Objects/arrays as-is
                            }

                            await client.query(`
                                INSERT INTO package_features (package_id, feature_id, feature_value)
                                VALUES ($1, $2, $3)
                                ON CONFLICT (package_id, feature_id)
                                DO UPDATE SET feature_value = $3
                            `, [id, featureResult.rows[0].id, JSON.stringify(jsonbValue)]);
                        }
                    }
                }
            }
        });
        
        res.json({
            success: true,
            message: `Features updated successfully for package "${pkg.name}"`
        });
        
    } catch (error) {
        logger.error('Update package features error:', error);
        res.status(500).json({
            error: 'Failed to update features',
            message: 'Could not update package features'
        });
    }
});

// PUT /api/packages/:id/modules - Update package modules status (admin only)
router.put('/:id/modules', authenticate, authorize('admin'), validateUUID('id'), async (req, res) => {
    try {
        const { id } = req.params;
        const { modules } = req.body;
        
        if (!modules || !Array.isArray(modules)) {
            return res.status(400).json({
                error: 'Invalid modules data',
                message: 'Modules must be provided as an array of objects with module_id and is_enabled'
            });
        }

        // Verify package exists
        const packageResult = await query(
            'SELECT id, name FROM monetization_packages WHERE id = $1',
            [id]
        );

        if (packageResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Package not found',
                message: 'The requested package does not exist'
            });
        }

        const pkg = packageResult.rows[0];

        // Update modules in transaction
        await transaction(async (client) => {
            for (let moduleData of modules) {
                const { module_id, is_enabled = true } = moduleData;

                if (!module_id) {
                    continue; // Skip invalid entries
                }

                // Update or insert module
                await client.query(`
                    INSERT INTO package_modules (package_id, module_id, is_enabled)
                    VALUES ($1, $2, $3)
                    ON CONFLICT (package_id, module_id)
                    DO UPDATE SET is_enabled = $3
                `, [id, module_id, is_enabled]);
            }
        });
        
        // Get updated package with modules
        const modulesResult = await query(`
            SELECT
                m.id,
                m.name,
                m.slug,
                m.description,
                m.icon,
                m.version,
                pm.is_enabled
            FROM package_modules pm
            JOIN modules m ON m.id = pm.module_id
            WHERE pm.package_id = $1 AND m.is_active = true
            ORDER BY m.name
        `, [id]);

        res.json({
            success: true,
            message: `Modules updated successfully for package "${pkg.name}"`,
            package: {
                id: pkg.id,
                name: pkg.name,
                modules: modulesResult.rows
            }
        });
        
    } catch (error) {
        logger.error('Update package modules error:', error);
        res.status(500).json({
            error: 'Failed to update modules',
            message: error.message || 'Could not update package modules'
        });
    }
});

module.exports = router;