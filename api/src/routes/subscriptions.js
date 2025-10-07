// Subscriptions Routes
// Handles subscription management and updates

const express = require('express');
const { db, query } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { validateUUID } = require('../middleware/validation');
const { logger } = require('../utils/logger');

const router = express.Router();

// GET /api/subscriptions/current
router.get('/current', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        
        const subscription = await query(`
            SELECT s.*, sp.* 
            FROM subscriptions s
            JOIN subscription_plans sp ON sp.id = s.plan_id
            WHERE s.user_id = $1 
            AND s.status IN ('active', 'trialing')
            ORDER BY s.created_at DESC
            LIMIT 1
        `, [userId]);
        
        if (subscription.rows.length === 0) {
            return res.json({
                success: true,
                subscription: null,
                message: 'No active subscription'
            });
        }
        
        res.json({
            success: true,
            subscription: subscription.rows[0]
        });
        
    } catch (error) {
        logger.error('Get current subscription error:', error);
        res.status(500).json({
            error: 'Failed to retrieve subscription',
            message: 'Could not load subscription'
        });
    }
});

// GET /api/subscriptions/plans - Available subscription plans
router.get('/plans', async (req, res) => {
    try {
        const { active_only = true } = req.query;
        
        let plansQuery = `
            SELECT 
                id,
                name,
                slug,
                description,
                price_monthly,
                price_yearly,
                currency,
                features,
                limits,
                trial_days,
                sort_order
            FROM subscription_plans
        `;
        
        if (active_only === 'true' || active_only === true) {
            plansQuery += ' WHERE is_active = true';
        }
        
        plansQuery += ' ORDER BY sort_order ASC, price_monthly ASC';
        
        const plans = await query(plansQuery);
        
        // Add computed annual savings
        const plansWithSavings = plans.rows.map(plan => ({
            ...plan,
            annual_savings: plan.price_monthly && plan.price_yearly ? 
                ((plan.price_monthly * 12) - plan.price_yearly).toFixed(2) : 0,
            monthly_equivalent: plan.price_yearly ? 
                (plan.price_yearly / 12).toFixed(2) : plan.price_monthly
        }));
        
        res.json({
            success: true,
            plans: plansWithSavings
        });
        
    } catch (error) {
        logger.error('Get subscription plans error:', error);
        res.status(500).json({
            error: 'Failed to retrieve plans',
            message: 'Could not load subscription plans'
        });
    }
});

// POST /api/subscriptions/upgrade - Upgrade subscription
router.post('/upgrade', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { plan_id, billing_cycle = 'monthly', payment_method_id } = req.body;
        
        // Validate plan exists
        const planQuery = await query(
            'SELECT * FROM subscription_plans WHERE id = $1 AND is_active = true',
            [plan_id]
        );
        
        if (planQuery.rows.length === 0) {
            return res.status(400).json({
                error: 'Invalid plan',
                message: 'The selected plan is not available'
            });
        }
        
        const plan = planQuery.rows[0];
        
        // Check for existing subscription
        const existingSubQuery = await query(
            'SELECT * FROM subscriptions WHERE user_id = $1 AND status IN ($2, $3)',
            [userId, 'active', 'trialing']
        );
        
        if (existingSubQuery.rows.length > 0) {
            const currentSub = existingSubQuery.rows[0];
            
            // If same plan, just update billing cycle if different
            if (currentSub.plan_id === plan_id && currentSub.billing_cycle === billing_cycle) {
                return res.status(400).json({
                    error: 'Already subscribed',
                    message: 'You are already subscribed to this plan'
                });
            }
            
            // Update existing subscription
            const updateQuery = `
                UPDATE subscriptions 
                SET 
                    plan_id = $1,
                    billing_cycle = $2,
                    updated_at = NOW()
                WHERE id = $3
                RETURNING *
            `;
            
            const updated = await query(updateQuery, [plan_id, billing_cycle, currentSub.id]);
            
            // Log the upgrade
            await query(`
                INSERT INTO analytics_events (user_id, event_type, event_category, event_action, metadata)
                VALUES ($1, 'subscription_upgrade', 'billing', 'upgrade', $2)
            `, [userId, JSON.stringify({ 
                from_plan: currentSub.plan_id, 
                to_plan: plan_id,
                billing_cycle 
            })]);
            
            res.json({
                success: true,
                message: 'Subscription upgraded successfully',
                subscription: updated.rows[0]
            });
            
        } else {
            // Create new subscription
            const createQuery = `
                INSERT INTO subscriptions (
                    user_id,
                    plan_id,
                    status,
                    billing_cycle,
                    current_period_start,
                    current_period_end,
                    trial_end
                ) VALUES (
                    $1, $2, $3, $4, NOW(),
                    NOW() + INTERVAL '1 ${billing_cycle === 'yearly' ? 'year' : 'month'}',
                    ${plan.trial_days > 0 ? `NOW() + INTERVAL '${plan.trial_days} days'` : 'NULL'}
                ) RETURNING *
            `;
            
            const status = plan.trial_days > 0 ? 'trialing' : 'active';
            const created = await query(createQuery, [userId, plan_id, status, billing_cycle]);
            
            // Log the new subscription
            await query(`
                INSERT INTO analytics_events (user_id, event_type, event_category, event_action, metadata)
                VALUES ($1, 'subscription_created', 'billing', 'subscribe', $2)
            `, [userId, JSON.stringify({ 
                plan_id,
                billing_cycle,
                trial_days: plan.trial_days 
            })]);
            
            res.json({
                success: true,
                message: plan.trial_days > 0 ? 
                    `Subscription started with ${plan.trial_days} day trial` : 
                    'Subscription created successfully',
                subscription: created.rows[0]
            });
        }
        
    } catch (error) {
        logger.error('Subscription upgrade error:', error);
        res.status(500).json({
            error: 'Upgrade failed',
            message: 'Could not upgrade subscription'
        });
    }
});

// POST /api/subscriptions/cancel - Cancel subscription
router.post('/cancel', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { reason, feedback, immediate = false } = req.body;
        
        // Get current subscription
        const subQuery = await query(
            'SELECT * FROM subscriptions WHERE user_id = $1 AND status IN ($2, $3)',
            [userId, 'active', 'trialing']
        );
        
        if (subQuery.rows.length === 0) {
            return res.status(400).json({
                error: 'No active subscription',
                message: 'No active subscription found to cancel'
            });
        }
        
        const subscription = subQuery.rows[0];
        
        // Update subscription status
        let updateQuery;
        let message;
        
        if (immediate) {
            // Cancel immediately
            updateQuery = `
                UPDATE subscriptions 
                SET 
                    status = 'cancelled',
                    cancelled_at = NOW(),
                    cancellation_reason = $1,
                    cancellation_feedback = $2,
                    updated_at = NOW()
                WHERE id = $3
                RETURNING *
            `;
            message = 'Subscription cancelled immediately';
        } else {
            // Cancel at end of billing period
            updateQuery = `
                UPDATE subscriptions 
                SET 
                    cancel_at_period_end = true,
                    cancellation_reason = $1,
                    cancellation_feedback = $2,
                    updated_at = NOW()
                WHERE id = $3
                RETURNING *
            `;
            message = 'Subscription will be cancelled at the end of the current billing period';
        }
        
        const cancelled = await query(updateQuery, [reason, feedback, subscription.id]);
        
        // Log cancellation
        await query(`
            INSERT INTO analytics_events (user_id, event_type, event_category, event_action, metadata)
            VALUES ($1, 'subscription_cancelled', 'billing', 'cancel', $2)
        `, [userId, JSON.stringify({ 
            plan_id: subscription.plan_id,
            reason,
            feedback,
            immediate
        })]);
        
        // Send cancellation email (using email service)
        // This would normally trigger an email notification
        
        res.json({
            success: true,
            message,
            subscription: cancelled.rows[0],
            effective_date: immediate ? 
                new Date().toISOString() : 
                subscription.current_period_end
        });
        
    } catch (error) {
        logger.error('Subscription cancel error:', error);
        res.status(500).json({
            error: 'Cancellation failed',
            message: 'Could not cancel subscription'
        });
    }
});

module.exports = router;
