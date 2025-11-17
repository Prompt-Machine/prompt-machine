/**
 * Output Gallery Routes
 *
 * Public API for browsing, voting, and sharing tool outputs
 * Supports story/feed interface with trending, favorites, and discovery features
 */

const express = require('express');
const { query } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const outputGalleryService = require('../services/outputGalleryService');

const router = express.Router();

// Helper function to extract client IP
function getClientIp(req) {
    if (req.app.get('trust proxy')) {
        const forwarded = req.headers['x-forwarded-for'];
        if (forwarded) {
            return forwarded.split(',')[0].trim();
        }
        if (req.headers['x-real-ip']) {
            return req.headers['x-real-ip'];
        }
    }
    return req.socket.remoteAddress || req.connection.remoteAddress || null;
}

/**
 * GET /api/output-gallery/feed
 * Get gallery feed with pagination and filtering
 *
 * Query params:
 * - type: 'recent', 'trending', 'random' (default: 'recent')
 * - tool: Filter by tool slug (optional)
 * - limit: Results per page (default: 50, max: 100)
 * - offset: Pagination offset (default: 0)
 * - search: Full-text search query (optional)
 */
router.get('/feed', async (req, res) => {
    try {
        const {
            type = 'recent',
            tool = null,
            limit = 50,
            offset = 0,
            search = null
        } = req.query;

        // Validate parameters
        const parsedLimit = Math.min(parseInt(limit) || 50, 100);
        const parsedOffset = parseInt(offset) || 0;

        const result = await outputGalleryService.getFeed({
            feedType: type,
            toolSlug: tool,
            limit: parsedLimit,
            offset: parsedOffset,
            search: search
        });

        res.json({
            success: true,
            ...result
        });
    } catch (error) {
        logger.error('Error getting gallery feed:', error);
        res.status(500).json({
            error: 'Failed to load gallery',
            message: 'Could not retrieve gallery feed'
        });
    }
});

/**
 * GET /api/output-gallery/tool/:slug
 * Get all outputs from a specific tool
 *
 * Query params:
 * - limit: Results per page (default: 50)
 * - offset: Pagination offset (default: 0)
 */
router.get('/tool/:slug', async (req, res) => {
    try {
        const { slug } = req.params;
        const { limit = 50, offset = 0 } = req.query;

        const parsedLimit = Math.min(parseInt(limit) || 50, 100);
        const parsedOffset = parseInt(offset) || 0;

        const result = await outputGalleryService.getFeed({
            feedType: 'recent',
            toolSlug: slug,
            limit: parsedLimit,
            offset: parsedOffset
        });

        // Get tool info
        const toolResult = await query(
            'SELECT id, name, slug, description, icon_url FROM projects WHERE slug = $1',
            [slug]
        );

        res.json({
            success: true,
            tool: toolResult.rows[0] || null,
            ...result
        });
    } catch (error) {
        logger.error('Error getting tool outputs:', error);
        res.status(500).json({
            error: 'Failed to load tool outputs',
            message: 'Could not retrieve outputs for this tool'
        });
    }
});

/**
 * GET /api/output-gallery/output/:identifier
 * Get single output by ID or share token
 *
 * Query params:
 * - track_view: Whether to increment view count (default: true)
 */
router.get('/output/:identifier', async (req, res) => {
    try {
        const { identifier } = req.params;
        const trackView = req.query.track_view !== 'false';

        const output = await outputGalleryService.getOutput(
            identifier,
            trackView,
            getClientIp(req)
        );

        if (!output) {
            return res.status(404).json({
                error: 'Output not found',
                message: 'The requested output does not exist or has been removed'
            });
        }

        // Check if user has voted (if authenticated or has IP)
        const userId = req.user?.id || null;
        const ipAddress = getClientIp(req);
        const hasVoted = await outputGalleryService.hasVoted(output.id, userId, ipAddress);

        res.json({
            success: true,
            output: {
                ...output,
                user_has_voted: hasVoted
            }
        });
    } catch (error) {
        logger.error('Error getting output:', error);
        res.status(500).json({
            error: 'Failed to load output',
            message: 'Could not retrieve output details'
        });
    }
});

/**
 * POST /api/output-gallery/save
 * Save a tool execution result to the gallery (public endpoint for deployed tools)
 *
 * Body:
 * - tool_id: Tool/project ID (string)
 * - tool_slug: Tool slug (string)
 * - output: AI-generated output text (string)
 * - inputs: User inputs (optional, object)
 */
router.post('/save', async (req, res) => {
    try {
        const { tool_id, tool_slug, output, inputs = {} } = req.body;

        // Validate required fields
        if (!tool_id || !output) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'tool_id and output are required'
            });
        }

        // Get project info to verify it exists
        const projectResult = await query(
            'SELECT id, name, slug FROM projects WHERE id = $1',
            [tool_id]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'The specified tool does not exist'
            });
        }

        // Save output to gallery
        const savedOutput = await outputGalleryService.saveOutput({
            projectId: tool_id,
            userId: null, // Anonymous from public tool
            sessionId: null,
            inputs: inputs,
            output: output,
            tokensUsed: {},
            modelUsed: null,
            cost: 0,
            generationTimeMs: null,
            ipAddress: getClientIp(req),
            userAgent: req.headers['user-agent'] || null,
            isPublic: true
        });

        res.json({
            success: true,
            output: {
                id: savedOutput.id,
                share_token: savedOutput.share_token,
                created_at: savedOutput.created_at
            },
            duplicate: savedOutput.duplicate || false
        });
    } catch (error) {
        logger.error('Error saving output to gallery:', error);
        res.status(500).json({
            error: 'Save failed',
            message: 'Could not save output to gallery'
        });
    }
});

/**
 * POST /api/output-gallery/vote/:id
 * Toggle vote/like on an output (anonymous or authenticated)
 *
 * Body: (empty)
 */
router.post('/vote/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user?.id || null;
        const ipAddress = getClientIp(req);

        const result = await outputGalleryService.toggleVote(id, userId, ipAddress);

        res.json({
            success: true,
            ...result
        });
    } catch (error) {
        logger.error('Error toggling vote:', error);
        res.status(500).json({
            error: 'Vote failed',
            message: 'Could not process your vote'
        });
    }
});

/**
 * POST /api/output-gallery/favorite/:id
 * Toggle favorite status (requires authentication)
 *
 * Body:
 * - collection: Collection name (optional)
 */
router.post('/favorite/:id', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const { collection = null } = req.body;
        const userId = req.user.id;

        const result = await outputGalleryService.toggleFavorite(id, userId, collection);

        res.json({
            success: true,
            ...result
        });
    } catch (error) {
        logger.error('Error toggling favorite:', error);
        res.status(500).json({
            error: 'Favorite failed',
            message: 'Could not update favorite status'
        });
    }
});

/**
 * GET /api/output-gallery/favorites
 * Get user's favorited outputs (requires authentication)
 *
 * Query params:
 * - collection: Filter by collection name (optional)
 */
router.get('/favorites', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { collection = null } = req.query;

        const favorites = await outputGalleryService.getUserFavorites(userId, collection);

        res.json({
            success: true,
            favorites: favorites,
            total: favorites.length
        });
    } catch (error) {
        logger.error('Error getting favorites:', error);
        res.status(500).json({
            error: 'Failed to load favorites',
            message: 'Could not retrieve your favorites'
        });
    }
});

/**
 * POST /api/output-gallery/share/:id
 * Track a share event
 *
 * Body:
 * - platform: 'twitter', 'facebook', 'linkedin', 'whatsapp', 'direct', etc.
 */
router.post('/share/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { platform = 'direct' } = req.body;

        await outputGalleryService.trackShare(id, platform);

        res.json({
            success: true,
            message: 'Share tracked'
        });
    } catch (error) {
        logger.error('Error tracking share:', error);
        // Don't fail the request for tracking errors
        res.json({
            success: true,
            message: 'Share tracking failed but that\'s ok'
        });
    }
});

/**
 * POST /api/output-gallery/flag/:id
 * Flag an output for moderation
 *
 * Body:
 * - reason: 'spam', 'inappropriate', 'offensive', 'copyright', 'other'
 * - description: Additional details (optional)
 */
router.post('/flag/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { reason, description = null } = req.body;
        const userId = req.user?.id || null;
        const ipAddress = getClientIp(req);

        if (!reason) {
            return res.status(400).json({
                error: 'Missing required field',
                message: 'Reason is required'
            });
        }

        const validReasons = ['spam', 'inappropriate', 'offensive', 'copyright', 'other'];
        if (!validReasons.includes(reason)) {
            return res.status(400).json({
                error: 'Invalid reason',
                message: 'Reason must be one of: ' + validReasons.join(', ')
            });
        }

        const result = await outputGalleryService.flagOutput(
            id,
            reason,
            userId,
            ipAddress,
            description
        );

        res.json({
            success: true,
            ...result
        });
    } catch (error) {
        logger.error('Error flagging output:', error);
        res.status(500).json({
            error: 'Flag failed',
            message: 'Could not report this output'
        });
    }
});

/**
 * GET /api/output-gallery/stats/tool/:projectId
 * Get gallery statistics for a tool (authenticated users only)
 */
router.get('/stats/tool/:projectId', authenticate, async (req, res) => {
    try {
        const { projectId } = req.params;

        // Check if user owns this tool or is admin
        const toolResult = await query(
            'SELECT user_id FROM projects WHERE id = $1',
            [projectId]
        );

        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'The specified tool does not exist'
            });
        }

        const tool = toolResult.rows[0];
        const isOwner = tool.user_id === req.user.id;
        const isAdmin = ['admin', 'superadmin'].includes(req.user.role);

        if (!isOwner && !isAdmin) {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'You do not have permission to view these statistics'
            });
        }

        const stats = await outputGalleryService.getToolStats(projectId);

        res.json({
            success: true,
            stats: stats
        });
    } catch (error) {
        logger.error('Error getting tool stats:', error);
        res.status(500).json({
            error: 'Failed to load statistics',
            message: 'Could not retrieve gallery statistics'
        });
    }
});

/**
 * GET /api/output-gallery/trending
 * Get trending outputs (shortcut for feed with type=trending)
 */
router.get('/trending', async (req, res) => {
    try {
        const { limit = 50, hours = 48 } = req.query;

        const parsedLimit = Math.min(parseInt(limit) || 50, 100);

        const result = await outputGalleryService.getFeed({
            feedType: 'trending',
            limit: parsedLimit,
            offset: 0
        });

        res.json({
            success: true,
            ...result
        });
    } catch (error) {
        logger.error('Error getting trending outputs:', error);
        res.status(500).json({
            error: 'Failed to load trending',
            message: 'Could not retrieve trending outputs'
        });
    }
});

/**
 * GET /api/output-gallery/random
 * Get a random output (for "I'm Feeling Lucky" feature)
 */
router.get('/random', async (req, res) => {
    try {
        const result = await outputGalleryService.getFeed({
            feedType: 'random',
            limit: 1,
            offset: 0
        });

        if (result.outputs.length === 0) {
            return res.status(404).json({
                error: 'No outputs found',
                message: 'The gallery is empty'
            });
        }

        res.json({
            success: true,
            output: result.outputs[0]
        });
    } catch (error) {
        logger.error('Error getting random output:', error);
        res.status(500).json({
            error: 'Failed to load random output',
            message: 'Could not retrieve a random output'
        });
    }
});

/**
 * GET /api/output-gallery/manage/tool/:projectId
 * Get all outputs for a tool for management purposes (tool creator only)
 *
 * Query params:
 * - limit: Results per page (default: 50)
 * - offset: Pagination offset (default: 0)
 */
router.get('/manage/tool/:projectId', authenticate, async (req, res) => {
    try {
        const { projectId } = req.params;
        const { limit = 50, offset = 0 } = req.query;

        const parsedLimit = Math.min(parseInt(limit) || 50, 100);
        const parsedOffset = parseInt(offset) || 0;

        const result = await outputGalleryService.getToolOutputs(
            projectId,
            req.user.id,
            parsedLimit,
            parsedOffset
        );

        res.json({
            success: true,
            ...result
        });
    } catch (error) {
        logger.error('Error getting tool outputs for management:', error);

        if (error.message.includes('Unauthorized')) {
            return res.status(403).json({
                error: 'Forbidden',
                message: error.message
            });
        }

        if (error.message.includes('not found')) {
            return res.status(404).json({
                error: 'Not found',
                message: error.message
            });
        }

        res.status(500).json({
            error: 'Failed to load outputs',
            message: 'Could not retrieve outputs for management'
        });
    }
});

/**
 * DELETE /api/output-gallery/output/:id
 * Delete an output result (tool creator only)
 */
router.delete('/output/:id', authenticate, async (req, res) => {
    try {
        const { id } = req.params;

        const result = await outputGalleryService.deleteOutput(id, req.user.id);

        if (!result.success) {
            if (result.authorized === false) {
                return res.status(403).json({
                    error: 'Forbidden',
                    message: result.message
                });
            }

            return res.status(404).json({
                error: 'Not found',
                message: result.message
            });
        }

        res.json({
            success: true,
            message: result.message
        });
    } catch (error) {
        logger.error('Error deleting output:', error);
        res.status(500).json({
            error: 'Delete failed',
            message: 'Could not delete output'
        });
    }
});

module.exports = router;
