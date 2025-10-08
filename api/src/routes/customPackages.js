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
        
        // Get selected custom modules
        const modulesResult = await query(`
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
        
        // Get selected custom features
        const featuresResult = await query(`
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
                    is_customizable: req.subscription.is_customizable,
                    allow_module_selection: req.subscription.allow_module_selection,
                    allow_feature_selection: req.subscription.allow_feature_selection,
                    base_price_monthly: req.subscription.base_price_monthly,
                    base_price_yearly: req.subscription.base_price_yearly
                },
                custom_modules: modulesResult.rows,
                custom_features: featuresResult.rows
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
        
        // Get module details and current price
        const moduleResult = await query(`
            SELECT id, name, slug, price_monthly, price_yearly, is_active
            FROM modules
            WHERE id = $1
        `, [moduleId]);
        
        if (moduleResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Module not found',
                message: 'The requested module does not exist'
            });
        }
        
        const module = moduleResult.rows[0];
        
        if (!module.is_active) {
            return res.status(400).json({
                error: 'Module not available',
                message: 'This module is not currently available'
            });
        }
        
        // Get price at selection
        const priceAtSelection = billingCycle === 'yearly' ? 
            module.price_yearly : module.price_monthly;
        
        if (priceAtSelection === null || priceAtSelection === undefined) {
            return res.status(400).json({
                error: 'Module pricing not available',
                message: 'This module does not have pricing configured for the selected billing cycle'
            });
        }
        
        // Check if module already added
        const existingModule = await query(`
            SELECT id FROM client_custom_modules
            WHERE subscription_id = $1 AND module_id = $2
        `, [subscriptionId, moduleId]);
        
        if (existingModule.rows.length > 0) {
            return res.status(409).json({
                error: 'Module already added',
                message: 'This module has already been added to your custom package'
            });
        }
        
        // Add module to custom package
        const result = await query(`
            INSERT INTO client_custom_modules (
                subscription_id, module_id, billing_cycle, price_at_selection
            ) VALUES ($1, $2, $3, $4)
            RETURNING *
        `, [subscriptionId, moduleId, billingCycle, priceAtSelection]);
        
        logger.info(`Module ${module.slug} added to subscription ${subscriptionId}`);
        
        res.status(201).json({
            success: true,
            message: 'Module added to custom package',
            module: {
                ...result.rows[0],
                name: module.name,
                slug: module.slug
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
        
        // Get feature details and current price
        const featureResult = await query(`
            SELECT 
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
            FROM module_features mf
            JOIN modules m ON m.id = mf.module_id
            WHERE mf.id = $1
        `, [featureId]);
        
        if (featureResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Feature not found',
                message: 'The requested feature does not exist'
            });
        }
        
        const feature = featureResult.rows[0];
        
        if (!feature.is_active) {
            return res.status(400).json({
                error: 'Feature not available',
                message: 'This feature is not currently available'
            });
        }
        
        // Get price at selection
        const priceAtSelection = billingCycle === 'yearly' ? 
            feature.price_yearly : feature.price_monthly;
        
        if (priceAtSelection === null || priceAtSelection === undefined) {
            return res.status(400).json({
                error: 'Feature pricing not available',
                message: 'This feature does not have pricing configured for the selected billing cycle'
            });
        }
        
        // Check if feature already added
        const existingFeature = await query(`
            SELECT id FROM client_custom_features
            WHERE subscription_id = $1 AND feature_id = $2
        `, [subscriptionId, featureId]);
        
        if (existingFeature.rows.length > 0) {
            return res.status(409).json({
                error: 'Feature already added',
                message: 'This feature has already been added to your custom package'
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
        
        logger.info(`Feature ${feature.slug} added to subscription ${subscriptionId}`);
        
        res.status(201).json({
            success: true,
            message: 'Feature added to custom package',
            feature: {
                ...result.rows[0],
                name: feature.name,
                slug: feature.slug,
                module_name: feature.module_name,
                module_slug: feature.module_slug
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
        
        // Validate billing cycle
        if (!['monthly', 'yearly'].includes(billingCycle)) {
            return res.status(400).json({
                error: 'Invalid billing cycle',
                message: 'billingCycle must be either "monthly" or "yearly"'
            });
        }
        
        // Get base package price
        const basePrice = billingCycle === 'yearly' ? 
            req.subscription.base_price_yearly || req.subscription.price_yearly || 0 :
            req.subscription.base_price_monthly || req.subscription.price_monthly || 0;
        
        // Calculate total module prices
        const modulesResult = await query(`
            SELECT 
                SUM(CASE 
                    WHEN billing_cycle = $2 THEN price_at_selection
                    ELSE 0
                END) as total_module_price
            FROM client_custom_modules
            WHERE subscription_id = $1
        `, [subscriptionId, billingCycle]);
        
        const totalModulePrice = parseFloat(modulesResult.rows[0].total_module_price) || 0;
        
        // Calculate total feature prices
        const featuresResult = await query(`
            SELECT 
                SUM(CASE 
                    WHEN billing_cycle = $2 THEN price_at_selection
                    ELSE 0
                END) as total_feature_price
            FROM client_custom_features
            WHERE subscription_id = $1
        `, [subscriptionId, billingCycle]);
        
        const totalFeaturePrice = parseFloat(featuresResult.rows[0].total_feature_price) || 0;
        
        // Calculate total price
        const totalPrice = basePrice + totalModulePrice + totalFeaturePrice;
        
        // Get itemized breakdown
        const modules = await query(`
            SELECT 
                m.name,
                m.slug,
                ccm.price_at_selection,
                ccm.billing_cycle
            FROM client_custom_modules ccm
            JOIN modules m ON m.id = ccm.module_id
            WHERE ccm.subscription_id = $1
            ORDER BY m.name
        `, [subscriptionId]);
        
        const features = await query(`
            SELECT 
                mf.name,
                mf.slug,
                m.name as module_name,
                ccf.price_at_selection,
                ccf.billing_cycle
            FROM client_custom_features ccf
            JOIN module_features mf ON mf.id = ccf.feature_id
            JOIN modules m ON m.id = mf.module_id
            WHERE ccf.subscription_id = $1
            ORDER BY m.name, mf.name
        `, [subscriptionId]);
        
        res.json({
            success: true,
            pricing: {
                billing_cycle: billingCycle,
                base_package_price: parseFloat(basePrice),
                total_module_price: totalModulePrice,
                total_feature_price: totalFeaturePrice,
                total_price: totalPrice,
                breakdown: {
                    base_package: {
                        name: 'Base Package',
                        price: parseFloat(basePrice)
                    },
                    modules: modules.rows.map(m => ({
                        name: m.name,
                        slug: m.slug,
                        price: parseFloat(m.price_at_selection),
                        billing_cycle: m.billing_cycle
                    })),
                    features: features.rows.map(f => ({
                        name: f.name,
                        slug: f.slug,
                        module_name: f.module_name,
                        price: parseFloat(f.price_at_selection),
                        billing_cycle: f.billing_cycle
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

module.exports = router;
