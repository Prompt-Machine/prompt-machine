// Square Webhook Handler

const express = require('express');
const { logger } = require('../../utils/logger');

const router = express.Router();

router.post('/', async (req, res) => {
    try {
        const event = req.body;
        
        logger.info('Square webhook received:', event.type);
        
        // Handle Square webhooks
        switch (event.type) {
            case 'payment.created':
            case 'payment.updated':
                // Handle payment events
                break;
                
            case 'subscription.created':
            case 'subscription.updated':
                // Handle subscription events
                break;
        }
        
        res.json({ received: true });
        
    } catch (error) {
        logger.error('Square webhook error:', error);
        res.status(500).json({ error: 'Webhook processing failed' });
    }
});

module.exports = router;
