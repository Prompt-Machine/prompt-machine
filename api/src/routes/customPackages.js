// Custom Package Builder Routes
// Handles custom package configuration with module and feature selection

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { validateUUID } = require('../middleware/validation');
const { logger } = require('../utils/logger');

const router = express.Router();

// Middleware to verify subscription belongs to user's client
async function verifySubscriptionOwnership(req, res, next) {
    try {
        const { subscriptionId } = req.params;
        const userId = req.user.id;
        
        // Get subscription with package info
        const result = await query(`
            SELECT 
                cps.*,
                c.owner_id,
                mp.is_customizable,
                mp.allow_module_selection,
                mp.allow_feature_selection,
                mp.base_price_monthly,
                mp.base_price_yearly,
                mp.price_monthly,
                mp.price_yearly
            FROM client_package_subscriptions cps
            JOIN clients c ON c.id = cps.client_id
            JOIN monetization_packages mp ON mp.id = cps.package_id
            WHERE cps.id = $1
        `, [subscriptionId]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Subscription not found',
                message: 'The requested subscription does not exist'
            });
        }
        
        const subscription = result.rows[0];
        
        // Verify ownership - user must be the client owner
        if (subscription.owner_id !== userId) {
            return res.status(403).json({
                error: 'Access denied',
                message: 'You do not have permission to access this subscription'
            });
        }
        
        // Attach subscription info to request
        req.subscription = subscription;
        next();
        
    } catch (error) {
        logger.error('Verify subscription ownership error:', error);
        res.status(500).json({
            error: 'Verification failed',
            message: 'Could not verify subscription ownership'
        });
    }
}

// GET /api/custom-packages/my-subscription - Get current user's client package subscription
router.get('/my-subscription', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        
        // Get user's default client
        const clientResult = await query(`
            SELECT ctm.client_id
            FROM client_team_members ctm
            WHERE ctm.user_id = $1
            ORDER BY ctm.created_at ASC
            LIMIT 1
        `, [userId]);
        
        if (clientResult.rows.length === 0) {
            return res.status(404).json({
                error: 'No client found',
                message: 'You do not have an associated client account'
            });
        }
        
        const clientId = clientResult.rows[0].client_id;
        
        // Get active subscription for this client
        const subscriptionResult = await query(`
            SELECT 
                cps.id as subscription_id,
                cps.client_id,
                cps.package_id,
                cps.status,
                cps.started_at,
                cps.expires_at,
                cps.trial_ends_at,
                cps.billing_cycle,
                mp.name as package_name,
                mp.slug as package_slug,
                mp.description as package_description,
                mp.price_monthly,
                mp.price_yearly,
                mp.is_customizable,
                mp.allow_module_selection,
                mp.allow_feature_selection,
                mp.base_price_monthly,
                mp.base_price_yearly
            FROM client_package_subscriptions cps
            JOIN monetization_packages mp ON mp.id = cps.package_id
            WHERE cps.client_id = $1 
                AND cps.status IN ('active', 'trial')
                AND (cps.expires_at IS NULL OR cps.expires_at > NOW())
            ORDER BY cps.created_at DESC
            LIMIT 1
        `, [clientId]);
        
        if (subscriptionResult.rows.length === 0) {
            return res.status(404).json({
                error: 'No active subscription',
                message: 'You do not have an active package subscription'
            });
        }
        
        res.json({
            success: true,
            subscription: subscriptionResult.rows[0]
        });
        
    } catch (error) {
        logger.error('Get my subscription error:', error);
        res.status(500).json({
            error: 'Failed to retrieve subscription',
            message: 'Could not load your subscription information'
        });
    }
});

// GET /api/custom-packages/:subscriptionId - Get custom package configuration
router.get('/:subscriptionId', authenticate, validateUUID('subscriptionId'), verifySubscriptionOwnership, async (req, res) => {
    try {
        const { subscriptionId } = req.params;
        const packageId = req.subscription.package_id;
        
        // Get package modules with their status
        const packageModulesResult = await query(`
            SELECT 
                pm.module_id,
                pm.status,
                m.name,
                m.slug,
                m.description,
                m.icon,
                m.price_monthly,
                m.price_yearly,
                m.is_active
            FROM package_modules pm
            JOIN modules m ON m.id = pm.module_id
            WHERE pm.package_id = $1 AND m.is_active = true
            ORDER BY m.name
        `, [packageId]);
        
        // Get package features with their status
        const packageFeaturesResult = await query(`
            SELECT 
                pf.feature_id,
                pf.status,
                pf.feature_value,
                mf.name,
                mf.slug,
                mf.description,
                mf.feature_type,
                mf.price_monthly,
                mf.price_yearly,
                m.id as module_id,
                m.name as module_name,
                m.slug as module_slug
            FROM package_features pf
            JOIN module_features mf ON mf.id = pf.feature_id
            JOIN modules m ON m.id = mf.module_id
            WHERE pf.package_id = $1 AND mf.is_active = true
            ORDER BY m.name, mf.name
        `, [packageId]);
        
        // Get client's purchased custom modules
        const customModulesResult = await query(`
            SELECT 
                ccm.id,
                ccm.module_id,
                ccm.billing_cycle,
                ccm.price_at_selection,
                ccm.created_at,
                m.name,
                m.slug,
                m.description,
                m.icon,
                m.price_monthly,
                m.price_yearly
            FROM client_custom_modules ccm
            JOIN modules m ON m.id = ccm.module_id
            WHERE ccm.subscription_id = $1
            ORDER BY ccm.created_at
        `, [subscriptionId]);
        
        // Get client's purchased custom features
        const customFeaturesResult = await query(`
            SELECT 
                ccf.id,
                ccf.feature_id,
                ccf.billing_cycle,
                ccf.price_at_selection,
                ccf.feature_value,
                ccf.created_at,
                mf.name,
                mf.slug,
                mf.description,
                mf.feature_type,
                mf.price_monthly,
                mf.price_yearly,
                m.id as module_id,
                m.name as module_name,
                m.slug as module_slug
            FROM client_custom_features ccf
            JOIN module_features mf ON mf.id = ccf.feature_id
            JOIN modules m ON m.id = mf.module_id
            WHERE ccf.subscription_id = $1
            ORDER BY ccf.created_at
        `, [subscriptionId]);
        
        res.json({
            success: true,
            configuration: {
                subscription_id: subscriptionId,
                package: {
                    id: packageId,
                    is_customizable: req.subscription.is_customizable,
                    allow_module_selection: req.subscription.allow_module_selection,
                    allow_feature_selection: req.subscription.allow_feature_selection,
                    base_price_monthly: req.subscription.base_price_monthly,
                    base_price_yearly: req.subscription.base_price_yearly
                },
                package_modules: packageModulesResult.rows,
                package_features: packageFeaturesResult.rows,
                purchased_custom_modules: customModulesResult.rows,
                purchased_custom_features: customFeaturesResult.rows
            }
        });
        
    } catch (error) {
        logger.error('Get custom package configuration error:', error);
        res.status(500).json({
            error: 'Failed to retrieve configuration',
            message: 'Could not load custom package configuration'
        });
    }
});

// POST /api/custom-packages/:subscriptionId/modules - Add module to custom package
router.post('/:subscriptionId/modules', authenticate, validateUUID('subscriptionId'), verifySubscriptionOwnership, async (req, res) => {
    try {
        const { subscriptionId } = req.params;
        const { moduleId, billingCycle } = req.body;
        const packageId = req.subscription.package_id;
        
        // Validate required fields
        if (!moduleId || !billingCycle) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'moduleId and billingCycle are required'
            });
        }
        
        // Validate billing cycle
        if (!['monthly', 'yearly'].includes(billingCycle)) {
            return res.status(400).json({
                error: 'Invalid billing cycle',
                message: 'billingCycle must be either "monthly" or "yearly"'
            });
        }
        
        // Check if package is customizable
        if (!req.subscription.is_customizable) {
            return res.status(403).json({
                error: 'Package not customizable',
                message: 'This package does not support customization'
            });
        }
        
        // Check if package allows module selection
        if (!req.subscription.allow_module_selection) {
            return res.status(403).json({
                error: 'Module selection not allowed',
                message: 'This package does not allow module selection'
            });
        }
        
        // Check module status in package
        const packageModuleResult = await query(`
            SELECT pm.status, m.name, m.slug, m.price_monthly, m.price_yearly, m.is_active
            FROM package_modules pm
            JOIN modules m ON m.id = pm.module_id
            WHERE pm.package_id = $1 AND pm.module_id = $2
        `, [packageId, moduleId]);
        
        if (packageModuleResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Module not found in package',
                message: 'This module is not part of your package'
            });
        }
        
        const moduleData = packageModuleResult.rows[0];
        
        // Validate module status - only 'upgradable' modules can be purchased
        if (moduleData.status === 'included') {
            return res.status(400).json({
                error: 'Module already included',
                message: 'This module is already included in your package'
            });
        }
        
        if (moduleData.status === 'unavailable') {
            return res.status(400).json({
                error: 'Module unavailable',
                message: 'This module is not available for purchase with your package'
            });
        }
        
        if (moduleData.status !== 'upgradable') {
            return res.status(400).json({
                error: 'Invalid module status',
                message: 'This module cannot be purchased'
            });
        }
        
        if (!moduleData.is_active) {
            return res.status(400).json({
                error: 'Module not available',
                message: 'This module is not currently available'
            });
        }
        
        // Get price at selection
        const priceAtSelection = billingCycle === 'yearly' ? 
            moduleData.price_yearly : moduleData.price_monthly;
        
        if (priceAtSelection === null || priceAtSelection === undefined) {
            return res.status(400).json({
                error: 'Module pricing not available',
                message: 'This module does not have pricing configured for the selected billing cycle'
            });
        }
        
        // Check if module already purchased
        const existingModule = await query(`
            SELECT id FROM client_custom_modules
            WHERE subscription_id = $1 AND module_id = $2
        `, [subscriptionId, moduleId]);
        
        if (existingModule.rows.length > 0) {
            return res.status(409).json({
                error: 'Module already purchased',
                message: 'You have already purchased this module'
            });
        }
        
        // Add module to custom package
        const result = await query(`
            INSERT INTO client_custom_modules (
                subscription_id, module_id, billing_cycle, price_at_selection
            ) VALUES ($1, $2, $3, $4)
            RETURNING *
        `, [subscriptionId, moduleId, billingCycle, priceAtSelection]);
        
        logger.info(`Module ${moduleData.slug} added to subscription ${subscriptionId}`);
        
        res.status(201).json({
            success: true,
            message: 'Module added to custom package',
            module: {
                ...result.rows[0],
                name: moduleData.name,
                slug: moduleData.slug
            }
        });
        
    } catch (error) {
        logger.error('Add module to custom package error:', error);
        res.status(500).json({
            error: 'Failed to add module',
            message: 'Could not add module to custom package'
        });
    }
});

// DELETE /api/custom-packages/:subscriptionId/modules/:moduleId - Remove module from custom package
router.delete('/:subscriptionId/modules/:moduleId', authenticate, validateUUID('subscriptionId'), validateUUID('moduleId'), verifySubscriptionOwnership, async (req, res) => {
    try {
        const { subscriptionId, moduleId } = req.params;
        
        // Check if module exists in custom package
        const existingModule = await query(`
            SELECT id FROM client_custom_modules
            WHERE subscription_id = $1 AND module_id = $2
        `, [subscriptionId, moduleId]);
        
        if (existingModule.rows.length === 0) {
            return res.status(404).json({
                error: 'Module not found',
                message: 'This module is not in your custom package'
            });
        }
        
        // Remove module from custom package
        await query(`
            DELETE FROM client_custom_modules
            WHERE subscription_id = $1 AND module_id = $2
        `, [subscriptionId, moduleId]);
        
        logger.info(`Module ${moduleId} removed from subscription ${subscriptionId}`);
        
        res.json({
            success: true,
            message: 'Module removed from custom package'
        });
        
    } catch (error) {
        logger.error('Remove module from custom package error:', error);
        res.status(500).json({
            error: 'Failed to remove module',
            message: 'Could not remove module from custom package'
        });
    }
});

// POST /api/custom-packages/:subscriptionId/features - Add feature to custom package
router.post('/:subscriptionId/features', authenticate, validateUUID('subscriptionId'), verifySubscriptionOwnership, async (req, res) => {
    try {
        const { subscriptionId } = req.params;
        const { featureId, billingCycle, featureValue } = req.body;
        const packageId = req.subscription.package_id;
        
        // Validate required fields
        if (!featureId || !billingCycle) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'featureId and billingCycle are required'
            });
        }
        
        // Validate billing cycle
        if (!['monthly', 'yearly'].includes(billingCycle)) {
            return res.status(400).json({
                error: 'Invalid billing cycle',
                message: 'billingCycle must be either "monthly" or "yearly"'
            });
        }
        
        // Check if package is customizable
        if (!req.subscription.is_customizable) {
            return res.status(403).json({
                error: 'Package not customizable',
                message: 'This package does not support customization'
            });
        }
        
        // Check if package allows feature selection
        if (!req.subscription.allow_feature_selection) {
            return res.status(403).json({
                error: 'Feature selection not allowed',
                message: 'This package does not allow feature selection'
            });
        }
        
        // Check feature status in package and get feature details
        const packageFeatureResult = await query(`
            SELECT 
                pf.status,
                pf.feature_value as package_feature_value,
                mf.id, 
                mf.name, 
                mf.slug, 
                mf.feature_type,
                mf.price_monthly, 
                mf.price_yearly, 
                mf.is_active,
                m.id as module_id,
                m.name as module_name,
                m.slug as module_slug
            FROM package_features pf
            JOIN module_features mf ON mf.id = pf.feature_id
            JOIN modules m ON m.id = mf.module_id
            WHERE pf.package_id = $1 AND pf.feature_id = $2
        `, [packageId, featureId]);
        
        if (packageFeatureResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Feature not found in package',
                message: 'This feature is not part of your package'
            });
        }
        
        const featureData = packageFeatureResult.rows[0];
        
        // Validate feature status - only 'upgradable' features can be purchased
        if (featureData.status === 'included') {
            return res.status(400).json({
                error: 'Feature already included',
                message: 'This feature is already included in your package'
            });
        }
        
        if (featureData.status === 'unavailable') {
            return res.status(400).json({
                error: 'Feature unavailable',
                message: 'This feature is not available for purchase with your package'
            });
        }
        
        if (featureData.status !== 'upgradable') {
            return res.status(400).json({
                error: 'Invalid feature status',
                message: 'This feature cannot be purchased'
            });
        }
        
        if (!featureData.is_active) {
            return res.status(400).json({
                error: 'Feature not available',
                message: 'This feature is not currently available'
            });
        }
        
        // Check if parent module is accessible
        // Parent module must be either 'included' in package OR already purchased
        const moduleAccessResult = await query(`
            SELECT 
                pm.status as package_module_status,
                ccm.id as purchased_module_id
            FROM modules m
            LEFT JOIN package_modules pm ON pm.module_id = m.id AND pm.package_id = $1
            LEFT JOIN client_custom_modules ccm ON ccm.module_id = m.id AND ccm.subscription_id = $2
            WHERE m.id = $3
        `, [packageId, subscriptionId, featureData.module_id]);
        
        if (moduleAccessResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Parent module not found',
                message: 'The parent module for this feature does not exist'
            });
        }
        
        const moduleAccess = moduleAccessResult.rows[0];
        const hasIncludedModule = moduleAccess.package_module_status === 'included';
        const hasPurchasedModule = moduleAccess.purchased_module_id !== null;
        
        if (!hasIncludedModule && !hasPurchasedModule) {
            return res.status(403).json({
                error: 'Parent module not accessible',
                message: `You must have access to the '${featureData.module_name}' module before purchasing this feature. The module is either not included in your package or not yet purchased.`
            });
        }
        
        // Get price at selection
        const priceAtSelection = billingCycle === 'yearly' ? 
            featureData.price_yearly : featureData.price_monthly;
        
        if (priceAtSelection === null || priceAtSelection === undefined) {
            return res.status(400).json({
                error: 'Feature pricing not available',
                message: 'This feature does not have pricing configured for the selected billing cycle'
            });
        }
        
        // Check if feature already purchased
        const existingFeature = await query(`
            SELECT id FROM client_custom_features
            WHERE subscription_id = $1 AND feature_id = $2
        `, [subscriptionId, featureId]);
        
        if (existingFeature.rows.length > 0) {
            return res.status(409).json({
                error: 'Feature already purchased',
                message: 'You have already purchased this feature'
            });
        }
        
        // Add feature to custom package
        const result = await query(`
            INSERT INTO client_custom_features (
                subscription_id, feature_id, billing_cycle, price_at_selection, feature_value
            ) VALUES ($1, $2, $3, $4, $5)
            RETURNING *
        `, [
            subscriptionId, 
            featureId, 
            billingCycle, 
            priceAtSelection,
            featureValue ? JSON.stringify(featureValue) : null
        ]);
        
        logger.info(`Feature ${featureData.slug} added to subscription ${subscriptionId}`);
        
        res.status(201).json({
            success: true,
            message: 'Feature added to custom package',
            feature: {
                ...result.rows[0],
                name: featureData.name,
                slug: featureData.slug,
                module_name: featureData.module_name,
                module_slug: featureData.module_slug
            }
        });
        
    } catch (error) {
        logger.error('Add feature to custom package error:', error);
        res.status(500).json({
            error: 'Failed to add feature',
            message: 'Could not add feature to custom package'
        });
    }
});

// DELETE /api/custom-packages/:subscriptionId/features/:featureId - Remove feature from custom package
router.delete('/:subscriptionId/features/:featureId', authenticate, validateUUID('subscriptionId'), validateUUID('featureId'), verifySubscriptionOwnership, async (req, res) => {
    try {
        const { subscriptionId, featureId } = req.params;
        
        // Check if feature exists in custom package
        const existingFeature = await query(`
            SELECT id FROM client_custom_features
            WHERE subscription_id = $1 AND feature_id = $2
        `, [subscriptionId, featureId]);
        
        if (existingFeature.rows.length === 0) {
            return res.status(404).json({
                error: 'Feature not found',
                message: 'This feature is not in your custom package'
            });
        }
        
        // Remove feature from custom package
        await query(`
            DELETE FROM client_custom_features
            WHERE subscription_id = $1 AND feature_id = $2
        `, [subscriptionId, featureId]);
        
        logger.info(`Feature ${featureId} removed from subscription ${subscriptionId}`);
        
        res.json({
            success: true,
            message: 'Feature removed from custom package'
        });
        
    } catch (error) {
        logger.error('Remove feature from custom package error:', error);
        res.status(500).json({
            error: 'Failed to remove feature',
            message: 'Could not remove feature from custom package'
        });
    }
});

// GET /api/custom-packages/:subscriptionId/pricing - Calculate total pricing
router.get('/:subscriptionId/pricing', authenticate, validateUUID('subscriptionId'), verifySubscriptionOwnership, async (req, res) => {
    try {
        const { subscriptionId } = req.params;
        const { billingCycle = 'monthly' } = req.query;
        const packageId = req.subscription.package_id;
        
        // Validate billing cycle
        if (!['monthly', 'yearly'].includes(billingCycle)) {
            return res.status(400).json({
                error: 'Invalid billing cycle',
                message: 'billingCycle must be either "monthly" or "yearly"'
            });
        }
        
        const priceField = billingCycle === 'yearly' ? 'price_yearly' : 'price_monthly';
        
        // Get base package price
        const basePrice = billingCycle === 'yearly' ? 
            req.subscription.base_price_yearly || req.subscription.price_yearly || 0 :
            req.subscription.base_price_monthly || req.subscription.price_monthly || 0;
        
        // Get included modules (status = 'included') with prices
        const includedModulesResult = await query(`
            SELECT 
                m.id,
                m.name,
                m.slug,
                m.${priceField} as price
            FROM package_modules pm
            JOIN modules m ON m.id = pm.module_id
            WHERE pm.package_id = $1 AND pm.status = 'included' AND m.is_active = true
            ORDER BY m.name
        `, [packageId]);
        
        const includedModulesPrice = includedModulesResult.rows.reduce((sum, m) => 
            sum + (parseFloat(m.price) || 0), 0);
        
        // Get included features (status = 'included') with prices
        const includedFeaturesResult = await query(`
            SELECT 
                mf.id,
                mf.name,
                mf.slug,
                mf.${priceField} as price,
                m.name as module_name,
                m.slug as module_slug
            FROM package_features pf
            JOIN module_features mf ON mf.id = pf.feature_id
            JOIN modules m ON m.id = mf.module_id
            WHERE pf.package_id = $1 AND pf.status = 'included' AND mf.is_active = true
            ORDER BY m.name, mf.name
        `, [packageId]);
        
        const includedFeaturesPrice = includedFeaturesResult.rows.reduce((sum, f) => 
            sum + (parseFloat(f.price) || 0), 0);
        
        // Get purchased custom modules
        const purchasedModulesResult = await query(`
            SELECT 
                m.id,
                m.name,
                m.slug,
                ccm.price_at_selection,
                ccm.billing_cycle
            FROM client_custom_modules ccm
            JOIN modules m ON m.id = ccm.module_id
            WHERE ccm.subscription_id = $1
            ORDER BY m.name
        `, [subscriptionId]);
        
        const purchasedModulesPrice = purchasedModulesResult.rows
            .filter(m => m.billing_cycle === billingCycle)
            .reduce((sum, m) => sum + (parseFloat(m.price_at_selection) || 0), 0);
        
        // Get purchased custom features
        const purchasedFeaturesResult = await query(`
            SELECT 
                mf.id,
                mf.name,
                mf.slug,
                ccf.price_at_selection,
                ccf.billing_cycle,
                m.name as module_name,
                m.slug as module_slug
            FROM client_custom_features ccf
            JOIN module_features mf ON mf.id = ccf.feature_id
            JOIN modules m ON m.id = mf.module_id
            WHERE ccf.subscription_id = $1
            ORDER BY m.name, mf.name
        `, [subscriptionId]);
        
        const purchasedFeaturesPrice = purchasedFeaturesResult.rows
            .filter(f => f.billing_cycle === billingCycle)
            .reduce((sum, f) => sum + (parseFloat(f.price_at_selection) || 0), 0);
        
        // Calculate total price
        const totalPrice = parseFloat(basePrice) + includedModulesPrice + includedFeaturesPrice + 
                          purchasedModulesPrice + purchasedFeaturesPrice;
        
        res.json({
            success: true,
            pricing: {
                billing_cycle: billingCycle,
                base_package_price: parseFloat(basePrice),
                included_modules_price: includedModulesPrice,
                included_features_price: includedFeaturesPrice,
                purchased_modules_price: purchasedModulesPrice,
                purchased_features_price: purchasedFeaturesPrice,
                total_price: totalPrice,
                breakdown: {
                    base_package: {
                        name: 'Base Package',
                        price: parseFloat(basePrice)
                    },
                    included_modules: includedModulesResult.rows.map(m => ({
                        id: m.id,
                        name: m.name,
                        slug: m.slug,
                        price: parseFloat(m.price) || 0,
                        type: 'included'
                    })),
                    included_features: includedFeaturesResult.rows.map(f => ({
                        id: f.id,
                        name: f.name,
                        slug: f.slug,
                        module_name: f.module_name,
                        module_slug: f.module_slug,
                        price: parseFloat(f.price) || 0,
                        type: 'included'
                    })),
                    purchased_modules: purchasedModulesResult.rows.map(m => ({
                        id: m.id,
                        name: m.name,
                        slug: m.slug,
                        price: parseFloat(m.price_at_selection) || 0,
                        billing_cycle: m.billing_cycle,
                        type: 'purchased'
                    })),
                    purchased_features: purchasedFeaturesResult.rows.map(f => ({
                        id: f.id,
                        name: f.name,
                        slug: f.slug,
                        module_name: f.module_name,
                        module_slug: f.module_slug,
                        price: parseFloat(f.price_at_selection) || 0,
                        billing_cycle: f.billing_cycle,
                        type: 'purchased'
                    }))
                }
            }
        });
        
    } catch (error) {
        logger.error('Calculate custom package pricing error:', error);
        res.status(500).json({
            error: 'Failed to calculate pricing',
            message: 'Could not calculate custom package pricing'
        });
    }
});

// GET /api/custom-packages/:subscriptionId/available - Get available upgradable items
router.get('/:subscriptionId/available', authenticate, validateUUID('subscriptionId'), verifySubscriptionOwnership, async (req, res) => {
    try {
        const { subscriptionId } = req.params;
        const packageId = req.subscription.package_id;
        
        // Get upgradable modules (status = 'upgradable')
        const upgradableModulesResult = await query(`
            SELECT 
                pm.module_id,
                pm.status,
                m.name,
                m.slug,
                m.description,
                m.icon,
                m.price_monthly,
                m.price_yearly,
                m.is_active
            FROM package_modules pm
            JOIN modules m ON m.id = pm.module_id
            WHERE pm.package_id = $1 
                AND pm.status = 'upgradable' 
                AND m.is_active = true
            ORDER BY m.name
        `, [packageId]);
        
        // Get modules that are included in the package (for checking feature accessibility)
        const includedModulesResult = await query(`
            SELECT pm.module_id
            FROM package_modules pm
            WHERE pm.package_id = $1 AND pm.status = 'included'
        `, [packageId]);
        
        const includedModuleIds = includedModulesResult.rows.map(row => row.module_id);
        
        // Get modules that have been purchased by the client
        const purchasedModulesResult = await query(`
            SELECT ccm.module_id
            FROM client_custom_modules ccm
            WHERE ccm.subscription_id = $1
        `, [subscriptionId]);
        
        const purchasedModuleIds = purchasedModulesResult.rows.map(row => row.module_id);
        
        // Combine included and purchased module IDs for checking feature accessibility
        const accessibleModuleIds = [...new Set([...includedModuleIds, ...purchasedModuleIds])];
        
        // Get upgradable features where parent module is accessible
        const upgradableFeaturesResult = await query(`
            SELECT 
                pf.feature_id,
                pf.status,
                pf.feature_value,
                mf.name,
                mf.slug,
                mf.description,
                mf.feature_type,
                mf.price_monthly,
                mf.price_yearly,
                m.id as module_id,
                m.name as module_name,
                m.slug as module_slug
            FROM package_features pf
            JOIN module_features mf ON mf.id = pf.feature_id
            JOIN modules m ON m.id = mf.module_id
            WHERE pf.package_id = $1 
                AND pf.status = 'upgradable' 
                AND mf.is_active = true
            ORDER BY m.name, mf.name
        `, [packageId]);
        
        // Filter features to only include those with accessible parent modules
        const accessibleUpgradableFeatures = upgradableFeaturesResult.rows.filter(feature => 
            accessibleModuleIds.includes(feature.module_id)
        );
        
        res.json({
            success: true,
            available: {
                modules: upgradableModulesResult.rows.map(m => ({
                    module_id: m.module_id,
                    name: m.name,
                    slug: m.slug,
                    description: m.description,
                    icon: m.icon,
                    price_monthly: parseFloat(m.price_monthly) || 0,
                    price_yearly: parseFloat(m.price_yearly) || 0,
                    status: m.status
                })),
                features: accessibleUpgradableFeatures.map(f => ({
                    feature_id: f.feature_id,
                    name: f.name,
                    slug: f.slug,
                    description: f.description,
                    feature_type: f.feature_type,
                    price_monthly: parseFloat(f.price_monthly) || 0,
                    price_yearly: parseFloat(f.price_yearly) || 0,
                    module_id: f.module_id,
                    module_name: f.module_name,
                    module_slug: f.module_slug,
                    status: f.status
                }))
            }
        });
        
    } catch (error) {
        logger.error('Get available upgradable items error:', error);
        res.status(500).json({
            error: 'Failed to retrieve available items',
            message: 'Could not load available upgradable items'
        });
    }
});

module.exports = router;
