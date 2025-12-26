// Payment Gateway Routes
// Handles payment gateway settings management and payment processing
// Supports Stripe, PayPal, and Square

const express = require('express');
const { query } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const paymentSettingsService = require('../services/paymentSettingsService');

const router = express.Router();

// ============================================
// Public Endpoints (for checkout flow)
// ============================================

// GET /api/payments/gateways - Get enabled payment gateways for checkout
router.get('/gateways', async (req, res) => {
    try {
        const gateways = await paymentSettingsService.getEnabledGateways();
        const defaultGateway = await paymentSettingsService.getDefaultGateway();
        const currency = await paymentSettingsService.getPaymentCurrency();

        res.json({
            success: true,
            gateways,
            defaultGateway,
            currency
        });
    } catch (error) {
        logger.error('Get payment gateways error:', error);
        res.status(500).json({
            error: 'Failed to load payment gateways',
            message: 'Could not retrieve payment gateway configuration'
        });
    }
});

// ============================================
// Admin Settings Endpoints (superadmin only)
// ============================================

// All admin routes require superadmin access
router.use('/settings', authenticate, authorize('superadmin'));

// GET /api/payments/settings - Get all payment gateway settings
router.get('/settings', async (req, res) => {
    try {
        const settings = await paymentSettingsService.getAllPaymentSettings();

        res.json({
            success: true,
            settings
        });
    } catch (error) {
        logger.error('Get payment settings error:', error);
        res.status(500).json({
            error: 'Failed to load payment settings',
            message: 'Could not retrieve payment gateway settings'
        });
    }
});

// PUT /api/payments/settings/general - Update general payment settings
router.put('/settings/general', async (req, res) => {
    try {
        const { default_payment_gateway, payment_currency, allow_multiple_gateways } = req.body;

        await paymentSettingsService.saveGeneralPaymentSettings({
            default_payment_gateway,
            payment_currency,
            allow_multiple_gateways
        });

        logger.info(`General payment settings updated by ${req.user.email}`);

        res.json({
            success: true,
            message: 'General payment settings saved successfully'
        });
    } catch (error) {
        logger.error('Update general payment settings error:', error);
        res.status(500).json({
            error: 'Failed to save payment settings',
            message: error.message
        });
    }
});

// PUT /api/payments/settings/stripe - Update Stripe settings
router.put('/settings/stripe', async (req, res) => {
    try {
        const {
            stripe_enabled,
            stripe_mode,
            stripe_publishable_key,
            stripe_secret_key,
            stripe_webhook_secret
        } = req.body;

        await paymentSettingsService.saveStripeSettings({
            stripe_enabled,
            stripe_mode,
            stripe_publishable_key,
            stripe_secret_key,
            stripe_webhook_secret
        });

        logger.info(`Stripe settings updated by ${req.user.email}`);

        res.json({
            success: true,
            message: 'Stripe settings saved successfully'
        });
    } catch (error) {
        logger.error('Update Stripe settings error:', error);
        res.status(500).json({
            error: 'Failed to save Stripe settings',
            message: error.message
        });
    }
});

// PUT /api/payments/settings/paypal - Update PayPal settings
router.put('/settings/paypal', async (req, res) => {
    try {
        const {
            paypal_enabled,
            paypal_mode,
            paypal_client_id,
            paypal_client_secret,
            paypal_webhook_id
        } = req.body;

        await paymentSettingsService.savePaypalSettings({
            paypal_enabled,
            paypal_mode,
            paypal_client_id,
            paypal_client_secret,
            paypal_webhook_id
        });

        logger.info(`PayPal settings updated by ${req.user.email}`);

        res.json({
            success: true,
            message: 'PayPal settings saved successfully'
        });
    } catch (error) {
        logger.error('Update PayPal settings error:', error);
        res.status(500).json({
            error: 'Failed to save PayPal settings',
            message: error.message
        });
    }
});

// PUT /api/payments/settings/square - Update Square settings
router.put('/settings/square', async (req, res) => {
    try {
        const {
            square_enabled,
            square_mode,
            square_application_id,
            square_access_token,
            square_location_id,
            square_webhook_signature_key
        } = req.body;

        await paymentSettingsService.saveSquareSettings({
            square_enabled,
            square_mode,
            square_application_id,
            square_access_token,
            square_location_id,
            square_webhook_signature_key
        });

        logger.info(`Square settings updated by ${req.user.email}`);

        res.json({
            success: true,
            message: 'Square settings saved successfully'
        });
    } catch (error) {
        logger.error('Update Square settings error:', error);
        res.status(500).json({
            error: 'Failed to save Square settings',
            message: error.message
        });
    }
});

// POST /api/payments/settings/test/stripe - Test Stripe connection
router.post('/settings/test/stripe', async (req, res) => {
    try {
        const credentials = await paymentSettingsService.getStripeCredentials();

        if (!credentials.isConfigured) {
            return res.status(400).json({
                success: false,
                error: 'Stripe not configured',
                message: 'Please configure Stripe API keys first'
            });
        }

        // Test Stripe connection by fetching account info
        const stripe = require('stripe')(credentials.secretKey);
        const account = await stripe.accounts.retrieve();

        res.json({
            success: true,
            message: 'Stripe connection successful',
            account: {
                id: account.id,
                business_profile: account.business_profile,
                capabilities: account.capabilities,
                payouts_enabled: account.payouts_enabled,
                charges_enabled: account.charges_enabled
            }
        });
    } catch (error) {
        logger.error('Stripe test connection error:', error);
        res.status(500).json({
            success: false,
            error: 'Stripe connection failed',
            message: error.message
        });
    }
});

// POST /api/payments/settings/test/paypal - Test PayPal connection
router.post('/settings/test/paypal', async (req, res) => {
    try {
        const credentials = await paymentSettingsService.getPaypalCredentials();

        if (!credentials.isConfigured) {
            return res.status(400).json({
                success: false,
                error: 'PayPal not configured',
                message: 'Please configure PayPal API credentials first'
            });
        }

        // Get PayPal access token to test connection
        const axios = require('axios');
        const baseUrl = credentials.mode === 'live'
            ? 'https://api-m.paypal.com'
            : 'https://api-m.sandbox.paypal.com';

        const auth = Buffer.from(`${credentials.clientId}:${credentials.clientSecret}`).toString('base64');

        const tokenResponse = await axios.post(
            `${baseUrl}/v1/oauth2/token`,
            'grant_type=client_credentials',
            {
                headers: {
                    'Authorization': `Basic ${auth}`,
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            }
        );

        res.json({
            success: true,
            message: 'PayPal connection successful',
            details: {
                mode: credentials.mode,
                scope: tokenResponse.data.scope,
                app_id: tokenResponse.data.app_id
            }
        });
    } catch (error) {
        logger.error('PayPal test connection error:', error);
        res.status(500).json({
            success: false,
            error: 'PayPal connection failed',
            message: error.response?.data?.error_description || error.message
        });
    }
});

// POST /api/payments/settings/test/square - Test Square connection
router.post('/settings/test/square', async (req, res) => {
    try {
        const credentials = await paymentSettingsService.getSquareCredentials();

        if (!credentials.isConfigured) {
            return res.status(400).json({
                success: false,
                error: 'Square not configured',
                message: 'Please configure Square API credentials first'
            });
        }

        // Test Square connection by fetching locations
        const { SquareClient, SquareEnvironment } = require('square');

        const client = new SquareClient({
            token: credentials.accessToken,
            environment: credentials.mode === 'production' ? SquareEnvironment.Production : SquareEnvironment.Sandbox
        });

        const { result } = await client.locations.list();

        res.json({
            success: true,
            message: 'Square connection successful',
            details: {
                mode: credentials.mode,
                locations: result.locations?.map(loc => ({
                    id: loc.id,
                    name: loc.name,
                    status: loc.status
                })) || []
            }
        });
    } catch (error) {
        logger.error('Square test connection error:', error);
        res.status(500).json({
            success: false,
            error: 'Square connection failed',
            message: error.message
        });
    }
});

// ============================================
// Payment Processing Endpoints (authenticated users)
// ============================================

// All payment processing routes require authentication
router.use(authenticate);

// POST /api/payments/create-checkout-session - Create a checkout session
router.post('/create-checkout-session', async (req, res) => {
    try {
        const { package_id, billing_cycle, gateway = 'stripe', success_url, cancel_url } = req.body;

        if (!package_id) {
            return res.status(400).json({
                error: 'Missing package ID',
                message: 'Please specify a package to purchase'
            });
        }

        // Get package details
        const packageResult = await query(
            `SELECT * FROM monetization_packages WHERE id = $1 AND is_active = true`,
            [package_id]
        );

        if (packageResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Package not found',
                message: 'The selected package does not exist or is not available'
            });
        }

        const pkg = packageResult.rows[0];
        const amount = billing_cycle === 'yearly' ? pkg.price_yearly : pkg.price_monthly;

        if (!amount || amount <= 0) {
            return res.status(400).json({
                error: 'Invalid package price',
                message: 'This package does not have a valid price configured'
            });
        }

        // Route to appropriate gateway
        switch (gateway) {
            case 'stripe':
                return await createStripeCheckout(req, res, pkg, amount, billing_cycle, success_url, cancel_url);
            case 'paypal':
                return await createPaypalCheckout(req, res, pkg, amount, billing_cycle, success_url, cancel_url);
            case 'square':
                return await createSquareCheckout(req, res, pkg, amount, billing_cycle, success_url, cancel_url);
            default:
                return res.status(400).json({
                    error: 'Invalid gateway',
                    message: 'Please select a valid payment gateway'
                });
        }
    } catch (error) {
        logger.error('Create checkout session error:', error);
        res.status(500).json({
            error: 'Failed to create checkout session',
            message: error.message
        });
    }
});

// Helper: Create Stripe checkout session
async function createStripeCheckout(req, res, pkg, amount, billingCycle, successUrl, cancelUrl) {
    const credentials = await paymentSettingsService.getStripeCredentials();

    if (!credentials.isConfigured || !credentials.enabled) {
        return res.status(400).json({
            error: 'Stripe not available',
            message: 'Stripe payment gateway is not configured'
        });
    }

    const stripe = require('stripe')(credentials.secretKey);
    const currency = await paymentSettingsService.getPaymentCurrency();

    // Create or get Stripe customer
    let customerId;
    const existingCustomer = await query(
        `SELECT customer_id FROM payment_processor_customers WHERE user_id = $1 AND processor = 'stripe'`,
        [req.user.id]
    );

    if (existingCustomer.rows.length > 0) {
        customerId = existingCustomer.rows[0].customer_id;
    } else {
        const customer = await stripe.customers.create({
            email: req.user.email,
            name: `${req.user.first_name || ''} ${req.user.last_name || ''}`.trim() || req.user.email,
            metadata: {
                user_id: req.user.id
            }
        });
        customerId = customer.id;

        await query(
            `INSERT INTO payment_processor_customers (user_id, processor, customer_id)
             VALUES ($1, 'stripe', $2)`,
            [req.user.id, customerId]
        );
    }

    // Create checkout session
    const session = await stripe.checkout.sessions.create({
        customer: customerId,
        payment_method_types: ['card'],
        mode: 'subscription',
        line_items: [{
            price_data: {
                currency: currency.toLowerCase(),
                product_data: {
                    name: pkg.name,
                    description: pkg.description || `${pkg.name} subscription`
                },
                unit_amount: Math.round(amount * 100), // Stripe uses cents
                recurring: {
                    interval: billingCycle === 'yearly' ? 'year' : 'month'
                }
            },
            quantity: 1
        }],
        success_url: successUrl || `${process.env.APP_URL || 'https://prompt-machine.com'}/billing?success=true&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: cancelUrl || `${process.env.APP_URL || 'https://prompt-machine.com'}/billing?canceled=true`,
        metadata: {
            user_id: req.user.id,
            package_id: pkg.id,
            package_slug: pkg.slug,
            billing_cycle: billingCycle
        }
    });

    res.json({
        success: true,
        gateway: 'stripe',
        sessionId: session.id,
        url: session.url
    });
}

// Helper: Create PayPal checkout
async function createPaypalCheckout(req, res, pkg, amount, billingCycle, successUrl, cancelUrl) {
    const credentials = await paymentSettingsService.getPaypalCredentials();

    if (!credentials.isConfigured || !credentials.enabled) {
        return res.status(400).json({
            error: 'PayPal not available',
            message: 'PayPal payment gateway is not configured'
        });
    }

    const axios = require('axios');
    const baseUrl = credentials.mode === 'live'
        ? 'https://api-m.paypal.com'
        : 'https://api-m.sandbox.paypal.com';

    const currency = await paymentSettingsService.getPaymentCurrency();

    // Get access token
    const auth = Buffer.from(`${credentials.clientId}:${credentials.clientSecret}`).toString('base64');
    const tokenResponse = await axios.post(
        `${baseUrl}/v1/oauth2/token`,
        'grant_type=client_credentials',
        {
            headers: {
                'Authorization': `Basic ${auth}`,
                'Content-Type': 'application/x-www-form-urlencoded'
            }
        }
    );

    const accessToken = tokenResponse.data.access_token;

    // Create order
    const orderResponse = await axios.post(
        `${baseUrl}/v2/checkout/orders`,
        {
            intent: 'CAPTURE',
            purchase_units: [{
                reference_id: `${pkg.id}-${req.user.id}`,
                description: `${pkg.name} - ${billingCycle === 'yearly' ? 'Annual' : 'Monthly'} subscription`,
                amount: {
                    currency_code: currency,
                    value: amount.toFixed(2)
                },
                custom_id: JSON.stringify({
                    user_id: req.user.id,
                    package_id: pkg.id,
                    billing_cycle: billingCycle
                })
            }],
            application_context: {
                return_url: successUrl || `${process.env.APP_URL || 'https://prompt-machine.com'}/billing?success=true&gateway=paypal`,
                cancel_url: cancelUrl || `${process.env.APP_URL || 'https://prompt-machine.com'}/billing?canceled=true`
            }
        },
        {
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        }
    );

    const approvalLink = orderResponse.data.links.find(link => link.rel === 'approve');

    res.json({
        success: true,
        gateway: 'paypal',
        orderId: orderResponse.data.id,
        url: approvalLink?.href
    });
}

// Helper: Create Square checkout
async function createSquareCheckout(req, res, pkg, amount, billingCycle, successUrl, cancelUrl) {
    const credentials = await paymentSettingsService.getSquareCredentials();

    if (!credentials.isConfigured || !credentials.enabled) {
        return res.status(400).json({
            error: 'Square not available',
            message: 'Square payment gateway is not configured'
        });
    }

    const { SquareClient, SquareEnvironment } = require('square');
    const { v4: uuidv4 } = require('uuid');
    const currency = await paymentSettingsService.getPaymentCurrency();

    const client = new SquareClient({
        token: credentials.accessToken,
        environment: credentials.mode === 'production' ? SquareEnvironment.Production : SquareEnvironment.Sandbox
    });

    const { result } = await client.checkout.paymentLinks.create({
        idempotencyKey: uuidv4(),
        order: {
            locationId: credentials.locationId,
            lineItems: [{
                name: `${pkg.name} - ${billingCycle === 'yearly' ? 'Annual' : 'Monthly'}`,
                quantity: '1',
                basePriceMoney: {
                    amount: BigInt(Math.round(amount * 100)),
                    currency: currency
                }
            }],
            metadata: {
                user_id: req.user.id,
                package_id: pkg.id,
                billing_cycle: billingCycle
            }
        },
        checkoutOptions: {
            redirectUrl: successUrl || `${process.env.APP_URL || 'https://prompt-machine.com'}/billing?success=true&gateway=square`
        }
    });

    res.json({
        success: true,
        gateway: 'square',
        orderId: result.paymentLink.orderId,
        url: result.paymentLink.url
    });
}

module.exports = router;
