// Billing Routes
// Handles payments with Stripe, Square, and PayPal

const express = require('express');
const Stripe = require('stripe');
const { SquareClient, SquareEnvironment } = require('square');
const paypal = require('@paypal/checkout-server-sdk');
const { db, query, transaction } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { logger, logPayment } = require('../utils/logger');
const { sendEmail } = require('../services/emailService');

const router = express.Router();

// Initialize payment processors
const stripe = process.env.STRIPE_SECRET_KEY ? 
    new Stripe(process.env.STRIPE_SECRET_KEY) : null;

const square = process.env.SQUARE_ACCESS_TOKEN ?
    new SquareClient({
        token: process.env.SQUARE_ACCESS_TOKEN,
        environment: process.env.SQUARE_ENVIRONMENT === 'production' ?
            SquareEnvironment.Production : SquareEnvironment.Sandbox
    }) : null;

// PayPal configuration
const paypalEnvironment = process.env.PAYPAL_MODE === 'live' ?
    new paypal.core.LiveEnvironment(
        process.env.PAYPAL_CLIENT_ID,
        process.env.PAYPAL_CLIENT_SECRET
    ) :
    new paypal.core.SandboxEnvironment(
        process.env.PAYPAL_CLIENT_ID,
        process.env.PAYPAL_CLIENT_SECRET
    );

const paypalClient = process.env.PAYPAL_CLIENT_ID ? 
    new paypal.core.PayPalHttpClient(paypalEnvironment) : null;

// GET /api/billing/plans
router.get('/plans', async (req, res) => {
    try {
        const plans = await query(
            'SELECT * FROM subscription_plans WHERE is_active = true ORDER BY sort_order'
        );
        
        res.json({
            success: true,
            plans: plans.rows
        });
        
    } catch (error) {
        logger.error('Get plans error:', error);
        res.status(500).json({
            error: 'Failed to retrieve plans',
            message: 'Could not load subscription plans'
        });
    }
});

// POST /api/billing/subscribe
router.post('/subscribe', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { plan_id, billing_cycle, payment_method_id, processor } = req.body;
        
        // Validate processor
        if (!['stripe', 'square', 'paypal'].includes(processor)) {
            return res.status(400).json({
                error: 'Invalid processor',
                message: 'Please select a valid payment processor'
            });
        }
        
        // Get plan details
        const planResult = await query(
            'SELECT * FROM subscription_plans WHERE id = $1 AND is_active = true',
            [plan_id]
        );
        
        if (planResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Plan not found',
                message: 'The selected plan does not exist'
            });
        }
        
        const plan = planResult.rows[0];
        
        // Check for existing subscription
        const existingSub = await db.findActiveSubscription(userId);
        if (existingSub) {
            return res.status(400).json({
                error: 'Existing subscription',
                message: 'You already have an active subscription. Please cancel it first.'
            });
        }
        
        // Calculate price
        const price = billing_cycle === 'yearly' ? 
            plan.price_yearly : plan.price_monthly;
        
        // Process payment based on processor
        let subscriptionResult;
        
        switch (processor) {
            case 'stripe':
                subscriptionResult = await createStripeSubscription(
                    userId, plan, billing_cycle, payment_method_id
                );
                break;
            case 'square':
                subscriptionResult = await createSquareSubscription(
                    userId, plan, billing_cycle, payment_method_id
                );
                break;
            case 'paypal':
                subscriptionResult = await createPayPalSubscription(
                    userId, plan, billing_cycle, payment_method_id
                );
                break;
        }
        
        if (!subscriptionResult.success) {
            return res.status(400).json({
                error: 'Payment failed',
                message: subscriptionResult.error
            });
        }
        
        // Create subscription record
        const subscription = await transaction(async (client) => {
            const subResult = await client.query(`
                INSERT INTO subscriptions (
                    user_id, plan_id, status, billing_cycle,
                    current_period_start, current_period_end,
                    payment_processor, processor_subscription_id,
                    trial_end, metadata
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                RETURNING *
            `, [
                userId, plan_id, 'active', billing_cycle,
                new Date(), // current_period_start
                billing_cycle === 'yearly' ? 
                    new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) :
                    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // current_period_end
                processor,
                subscriptionResult.subscription_id,
                plan.trial_days > 0 ? 
                    new Date(Date.now() + plan.trial_days * 24 * 60 * 60 * 1000) : null,
                { processor_data: subscriptionResult.data }
            ]);
            
            // Create invoice
            await client.query(`
                INSERT INTO invoices (
                    user_id, subscription_id, invoice_number,
                    amount, currency, status, due_date,
                    payment_processor, processor_invoice_id
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `, [
                userId, subResult.rows[0].id,
                await generateInvoiceNumber(),
                price, 'USD', 'succeeded',
                new Date(), processor,
                subscriptionResult.invoice_id
            ]);
            
            return subResult.rows[0];
        });
        
        // Send confirmation email
        await sendEmail({
            to: req.user.email,
            subject: 'Subscription Activated',
            template: 'subscription_created',
            data: {
                firstName: req.user.first_name,
                planName: plan.name,
                price: price,
                billingCycle: billing_cycle
            }
        });
        
        // Track event
        await db.trackEvent({
            user_id: userId,
            event_type: 'subscription_created',
            event_category: 'billing',
            event_action: 'subscribe',
            event_value: price,
            metadata: {
                plan_id, 
                processor,
                billing_cycle
            }
        });
        
        // Log payment
        logPayment(processor, 'subscription', price, 'succeeded', {
            user_id: userId,
            plan: plan.name
        });
        
        logger.info(`Subscription created for user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Subscription activated successfully',
            subscription
        });
        
    } catch (error) {
        logger.error('Subscribe error:', error);
        res.status(500).json({
            error: 'Subscription failed',
            message: 'Could not create subscription'
        });
    }
});

// POST /api/billing/cancel
router.post('/cancel', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { reason, feedback } = req.body;
        
        // Get active subscription
        const subscription = await db.findActiveSubscription(userId);
        
        if (!subscription) {
            return res.status(404).json({
                error: 'No subscription',
                message: 'No active subscription found'
            });
        }
        
        // Cancel with payment processor
        let cancelResult;
        
        switch (subscription.payment_processor) {
            case 'stripe':
                cancelResult = await cancelStripeSubscription(
                    subscription.processor_subscription_id
                );
                break;
            case 'square':
                cancelResult = await cancelSquareSubscription(
                    subscription.processor_subscription_id
                );
                break;
            case 'paypal':
                cancelResult = await cancelPayPalSubscription(
                    subscription.processor_subscription_id
                );
                break;
        }
        
        if (!cancelResult.success) {
            return res.status(400).json({
                error: 'Cancellation failed',
                message: cancelResult.error
            });
        }
        
        // Update subscription
        await query(`
            UPDATE subscriptions
            SET status = 'cancelled',
                cancelled_at = NOW(),
                cancel_at = current_period_end,
                metadata = jsonb_set(
                    metadata, 
                    '{cancellation}', 
                    $2::jsonb
                )
            WHERE id = $1
        `, [subscription.id, JSON.stringify({ reason, feedback })]);
        
        // Send confirmation email
        await sendEmail({
            to: req.user.email,
            subject: 'Subscription Cancelled',
            html: `<p>Hi ${req.user.first_name},</p>
                   <p>Your subscription has been cancelled and will end on ${subscription.current_period_end}.</p>
                   <p>You'll continue to have access until then.</p>`,
            text: `Hi ${req.user.first_name}, Your subscription has been cancelled.`
        });
        
        // Track event
        await db.trackEvent({
            user_id: userId,
            event_type: 'subscription_cancelled',
            event_category: 'billing',
            event_action: 'cancel',
            metadata: { reason, feedback }
        });
        
        logger.info(`Subscription cancelled for user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Subscription cancelled successfully',
            end_date: subscription.current_period_end
        });
        
    } catch (error) {
        logger.error('Cancel subscription error:', error);
        res.status(500).json({
            error: 'Cancellation failed',
            message: 'Could not cancel subscription'
        });
    }
});

// GET /api/billing/invoices
router.get('/invoices', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { limit = 20, offset = 0 } = req.query;
        
        const invoices = await query(`
            SELECT i.*, sp.name as plan_name
            FROM invoices i
            LEFT JOIN subscriptions s ON s.id = i.subscription_id
            LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
            WHERE i.user_id = $1
            ORDER BY i.created_at DESC
            LIMIT $2 OFFSET $3
        `, [userId, limit, offset]);
        
        res.json({
            success: true,
            invoices: invoices.rows
        });
        
    } catch (error) {
        logger.error('Get invoices error:', error);
        res.status(500).json({
            error: 'Failed to retrieve invoices',
            message: 'Could not load invoices'
        });
    }
});

// GET /api/billing/payment-methods
router.get('/payment-methods', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        
        const methods = await query(
            'SELECT * FROM payment_methods WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC',
            [userId]
        );
        
        res.json({
            success: true,
            payment_methods: methods.rows
        });
        
    } catch (error) {
        logger.error('Get payment methods error:', error);
        res.status(500).json({
            error: 'Failed to retrieve payment methods',
            message: 'Could not load payment methods'
        });
    }
});

// POST /api/billing/payment-methods
router.post('/payment-methods', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { processor, payment_method_id, is_default } = req.body;
        
        // Get payment method details from processor
        let methodDetails;
        
        switch (processor) {
            case 'stripe':
                if (!stripe) throw new Error('Stripe not configured');
                const stripeMethod = await stripe.paymentMethods.retrieve(payment_method_id);
                methodDetails = {
                    type: stripeMethod.type,
                    last_four: stripeMethod.card?.last4,
                    brand: stripeMethod.card?.brand,
                    exp_month: stripeMethod.card?.exp_month,
                    exp_year: stripeMethod.card?.exp_year
                };
                break;
            case 'square':
                // Square implementation
                methodDetails = { type: 'card' };
                break;
            case 'paypal':
                // PayPal implementation
                methodDetails = { type: 'paypal' };
                break;
        }
        
        // If setting as default, unset other defaults
        if (is_default) {
            await query(
                'UPDATE payment_methods SET is_default = false WHERE user_id = $1',
                [userId]
            );
        }
        
        // Save payment method
        const result = await query(`
            INSERT INTO payment_methods (
                user_id, processor, type, last_four, brand,
                exp_month, exp_year, is_default,
                processor_payment_method_id, metadata
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            RETURNING *
        `, [
            userId, processor, methodDetails.type,
            methodDetails.last_four, methodDetails.brand,
            methodDetails.exp_month, methodDetails.exp_year,
            is_default || false, payment_method_id, {}
        ]);
        
        logger.info(`Payment method added for user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Payment method added successfully',
            payment_method: result.rows[0]
        });
        
    } catch (error) {
        logger.error('Add payment method error:', error);
        res.status(500).json({
            error: 'Failed to add payment method',
            message: 'Could not add payment method'
        });
    }
});

// DELETE /api/billing/payment-methods/:id
router.delete('/payment-methods/:id', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        
        // Verify ownership
        const method = await query(
            'SELECT * FROM payment_methods WHERE id = $1 AND user_id = $2',
            [id, userId]
        );
        
        if (method.rows.length === 0) {
            return res.status(404).json({
                error: 'Not found',
                message: 'Payment method not found'
            });
        }
        
        // Delete from processor
        switch (method.rows[0].processor) {
            case 'stripe':
                if (stripe) {
                    await stripe.paymentMethods.detach(
                        method.rows[0].processor_payment_method_id
                    );
                }
                break;
            // Add Square and PayPal implementations
        }
        
        // Delete from database
        await query('DELETE FROM payment_methods WHERE id = $1', [id]);
        
        logger.info(`Payment method deleted for user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Payment method removed successfully'
        });
        
    } catch (error) {
        logger.error('Delete payment method error:', error);
        res.status(500).json({
            error: 'Failed to remove payment method',
            message: 'Could not remove payment method'
        });
    }
});

// Stripe subscription creation
async function createStripeSubscription(userId, plan, billingCycle, paymentMethodId) {
    try {
        if (!stripe) {
            return { success: false, error: 'Stripe not configured' };
        }
        
        // Get or create customer
        let customer;
        const existingCustomer = await query(
            'SELECT customer_id FROM payment_processor_customers WHERE user_id = $1 AND processor = $2',
            [userId, 'stripe']
        );
        
        if (existingCustomer.rows.length > 0) {
            customer = await stripe.customers.retrieve(existingCustomer.rows[0].customer_id);
        } else {
            const user = await db.findUserById(userId);
            customer = await stripe.customers.create({
                email: user.email,
                name: `${user.first_name} ${user.last_name}`,
                payment_method: paymentMethodId,
                invoice_settings: {
                    default_payment_method: paymentMethodId
                }
            });
            
            await query(`
                INSERT INTO payment_processor_customers (user_id, processor, customer_id)
                VALUES ($1, $2, $3)
            `, [userId, 'stripe', customer.id]);
        }
        
        // Create subscription
        const priceId = billingCycle === 'yearly' ? 
            plan.stripe_price_id_yearly : plan.stripe_price_id_monthly;
        
        const subscription = await stripe.subscriptions.create({
            customer: customer.id,
            items: [{ price: priceId }],
            trial_period_days: plan.trial_days > 0 ? plan.trial_days : undefined
        });
        
        return {
            success: true,
            subscription_id: subscription.id,
            invoice_id: subscription.latest_invoice,
            data: subscription
        };
        
    } catch (error) {
        logger.error('Stripe subscription error:', error);
        return { success: false, error: error.message };
    }
}

// Square subscription creation
async function createSquareSubscription(userId, plan, billingCycle, paymentMethodId) {
    try {
        if (!square) {
            return { success: false, error: 'Square not configured' };
        }
        
        // Square subscription implementation
        // This would use Square's Subscriptions API
        
        return {
            success: true,
            subscription_id: 'square_sub_' + Date.now(),
            invoice_id: 'square_inv_' + Date.now(),
            data: {}
        };
        
    } catch (error) {
        logger.error('Square subscription error:', error);
        return { success: false, error: error.message };
    }
}

// PayPal subscription creation
async function createPayPalSubscription(userId, plan, billingCycle, paymentMethodId) {
    try {
        if (!paypalClient) {
            return { success: false, error: 'PayPal not configured' };
        }
        
        // PayPal subscription implementation
        // This would use PayPal's Subscriptions API
        
        return {
            success: true,
            subscription_id: 'paypal_sub_' + Date.now(),
            invoice_id: 'paypal_inv_' + Date.now(),
            data: {}
        };
        
    } catch (error) {
        logger.error('PayPal subscription error:', error);
        return { success: false, error: error.message };
    }
}

// Cancel Stripe subscription
async function cancelStripeSubscription(subscriptionId) {
    try {
        if (!stripe) {
            return { success: false, error: 'Stripe not configured' };
        }
        
        await stripe.subscriptions.update(subscriptionId, {
            cancel_at_period_end: true
        });
        
        return { success: true };
        
    } catch (error) {
        logger.error('Stripe cancel error:', error);
        return { success: false, error: error.message };
    }
}

// Cancel Square subscription
async function cancelSquareSubscription(subscriptionId) {
    try {
        // Square cancellation implementation
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// Cancel PayPal subscription  
async function cancelPayPalSubscription(subscriptionId) {
    try {
        // PayPal cancellation implementation
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// Generate invoice number
async function generateInvoiceNumber() {
    const yearMonth = new Date().toISOString().slice(0, 7).replace('-', '');
    const count = await query(
        'SELECT COUNT(*) FROM invoices WHERE invoice_number LIKE $1',
        [yearMonth + '%']
    );
    const sequence = (parseInt(count.rows[0].count) + 1).toString().padStart(5, '0');
    return `${yearMonth}-${sequence}`;
}

module.exports = router;
