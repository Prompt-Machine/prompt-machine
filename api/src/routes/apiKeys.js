/**
 * API Keys Routes
 *
 * Manages programmatic API access with key generation, validation, and usage tracking.
 *
 * @module routes/apiKeys
 */

const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const apiKeyService = require('../services/apiKeyService');
const logger = require('../utils/logger');

/**
 * Generate a new API key
 * POST /api/api-keys
 */
router.post('/', authenticate, async (req, res) => {
    try {
        const { name, permissions, expiresInDays, rateLimit } = req.body;

        if (!name || name.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'API key name is required'
            });
        }

        const options = {};

        if (expiresInDays) {
            const expiresAt = new Date();
            expiresAt.setDate(expiresAt.getDate() + parseInt(expiresInDays));
            options.expiresAt = expiresAt;
        }

        if (rateLimit) {
            options.rateLimit = {
                requestsPerHour: rateLimit.requestsPerHour || 1000,
                requestsPerDay: rateLimit.requestsPerDay || 10000
            };
        }

        const result = await apiKeyService.generateApiKey(
            req.user.id,
            name.trim(),
            permissions || ['tools:execute'],
            options
        );

        res.json({
            success: true,
            data: result,
            message: 'API key generated successfully. Save the key now - it will not be shown again.'
        });
    } catch (error) {
        logger.error('Error generating API key:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: error.message
        });
    }
});

/**
 * List user's API keys
 * GET /api/api-keys
 */
router.get('/', authenticate, async (req, res) => {
    try {
        const { includeRevoked } = req.query;

        const apiKeys = await apiKeyService.listApiKeys(
            req.user.id,
            { includeRevoked: includeRevoked === 'true' }
        );

        res.json({
            success: true,
            data: apiKeys
        });
    } catch (error) {
        logger.error('Error listing API keys:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Get API key details and stats
 * GET /api/api-keys/:keyId
 */
router.get('/:keyId', authenticate, async (req, res) => {
    try {
        const { keyId } = req.params;
        const { days = 30 } = req.query;

        const stats = await apiKeyService.getApiKeyStats(
            keyId,
            req.user.id,
            { days: parseInt(days) }
        );

        res.json({
            success: true,
            data: stats
        });
    } catch (error) {
        logger.error('Error getting API key stats:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Update API key
 * PUT /api/api-keys/:keyId
 */
router.put('/:keyId', authenticate, async (req, res) => {
    try {
        const { keyId } = req.params;
        const { name, permissions, rateLimit } = req.body;

        const updates = {};

        if (name) updates.name = name.trim();
        if (permissions) updates.permissions = permissions;
        if (rateLimit) updates.rateLimit = rateLimit;

        const result = await apiKeyService.updateApiKey(
            keyId,
            req.user.id,
            updates
        );

        res.json({
            success: true,
            data: result,
            message: 'API key updated successfully'
        });
    } catch (error) {
        logger.error('Error updating API key:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Revoke API key
 * DELETE /api/api-keys/:keyId
 */
router.delete('/:keyId', authenticate, async (req, res) => {
    try {
        const { keyId } = req.params;

        await apiKeyService.revokeApiKey(keyId, req.user.id);

        res.json({
            success: true,
            message: 'API key revoked successfully'
        });
    } catch (error) {
        logger.error('Error revoking API key:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Validate API key (for testing)
 * POST /api/api-keys/validate
 */
router.post('/validate', async (req, res) => {
    try {
        const { apiKey } = req.body;

        if (!apiKey) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'API key is required'
            });
        }

        const result = await apiKeyService.validateApiKey(apiKey);

        res.json({
            success: true,
            data: {
                valid: result.valid,
                keyId: result.keyId,
                userId: result.userId,
                permissions: result.permissions
            }
        });
    } catch (error) {
        logger.error('Error validating API key:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: error.message
        });
    }
});

/**
 * Get API usage logs
 * GET /api/api-keys/:keyId/usage
 */
router.get('/:keyId/usage', authenticate, async (req, res) => {
    try {
        const { keyId } = req.params;
        const { limit = 100, offset = 0 } = req.query;

        const usage = await apiKeyService.getApiKeyUsage(
            keyId,
            req.user.id,
            { limit: parseInt(limit), offset: parseInt(offset) }
        );

        res.json({
            success: true,
            data: usage
        });
    } catch (error) {
        logger.error('Error getting API key usage:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            success: false,
            error: error.message.includes('not found') ? 'Not found' : 'Internal server error',
            message: error.message
        });
    }
});

module.exports = router;
