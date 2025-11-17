// Stripe Webhook Handler

const express = require('express');
const { query } = require('../../config/database');
const { logger } = require('../../utils/logger');

const router = express.Router();

// Stripe webhook endpoint
router.post('/', express.raw({ type: 'application/json' }), async (req, res) => {
    const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    
    let event;
    
    try {
        event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err) {
        logger.error('Stripe webhook signature verification failed:', err);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }
    
    // Handle the event
    try {
        switch (event.type) {
            case 'payment_intent.succeeded':
                await handlePaymentSuccess(event.data.object);
                break;
                
            case 'customer.subscription.created':
            case 'customer.subscription.updated':
                await handleSubscriptionUpdate(event.data.object);
                break;
                
            case 'customer.subscription.deleted':
                await handleSubscriptionCancelled(event.data.object);
                break;
                
            case 'invoice.payment_failed':
                await handlePaymentFailed(event.data.object);
                break;
                
            default:
                logger.info(`Unhandled Stripe event type ${event.type}`);
        }
        
        res.json({ received: true });
        
    } catch (error) {
        logger.error('Stripe webhook processing error:', error);
        res.status(500).json({ error: 'Webhook processing failed' });
    }
});

async function handlePaymentSuccess(paymentIntent) {
    logger.info('Stripe payment succeeded:', paymentIntent.id);
    // Update invoice status
}

async function handleSubscriptionUpdate(subscription) {
    logger.info('Stripe subscription updated:', subscription.id);
    // Update subscription in database
}

async function handleSubscriptionCancelled(subscription) {
    logger.info('Stripe subscription cancelled:', subscription.id);
    // Update subscription status
}

async function handlePaymentFailed(invoice) {
    logger.info('Stripe payment failed:', invoice.id);
    // Handle failed payment
}

module.exports = router;
