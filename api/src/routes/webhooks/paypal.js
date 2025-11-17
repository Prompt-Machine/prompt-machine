// PayPal Webhook Handler

const express = require('express');
const { logger } = require('../../utils/logger');

const router = express.Router();

router.post('/', async (req, res) => {
    try {
        const event = req.body;
        
        logger.info('PayPal webhook received:', event.event_type);
        
        // Handle PayPal webhooks
        switch (event.event_type) {
            case 'PAYMENT.SALE.COMPLETED':
                // Handle payment completion
                break;
                
            case 'BILLING.SUBSCRIPTION.ACTIVATED':
            case 'BILLING.SUBSCRIPTION.UPDATED':
                // Handle subscription events
                break;
                
            case 'BILLING.SUBSCRIPTION.CANCELLED':
                // Handle cancellation
                break;
        }
        
        res.json({ received: true });
        
    } catch (error) {
        logger.error('PayPal webhook error:', error);
        res.status(500).json({ error: 'Webhook processing failed' });
    }
});

module.exports = router;
