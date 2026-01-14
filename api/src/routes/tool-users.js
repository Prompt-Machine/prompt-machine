/**
 * Tool User Management Routes
 * Admin endpoints for managing tool users
 */

const express = require('express');
const router = express.Router();
const { logger } = require('../utils/logger');
const toolUserService = require('../services/toolUserService');
const toolAuthService = require('../services/toolAuthService');
const {
    resolveToolFromSlug,
    authenticateToolUser,
    requireToolAdmin,
    authorizeToolPermission,
    logAuthEvent
} = require('../middleware/toolAuth');

/**
 * Apply tool resolution to all routes
 */
router.param('slug', async (req, res, next, slug) => {
    req.params.slug = slug;
    await resolveToolFromSlug(req, res, next);
});

/**
 * Middleware: require admin access for all routes
 */
router.use('/:slug', authenticateToolUser, requireToolAdmin);

/**
 * GET /api/tool-admin/:slug/users
 * List all users for a tool
 */
router.get('/:slug/users', async (req, res) => {
    try {
        const { page, limit, status, role, search, sortBy, sortOrder } = req.query;

        const result = await toolUserService.listUsers(req.toolId, {
            page: parseInt(page) || 1,
            limit: parseInt(limit) || 20,
            status,
            role,
            search,
            sortBy,
            sortOrder
        });

        res.json(result);
    } catch (error) {
        logger.error('List users error:', error);
        res.status(500).json({ error: 'Failed to list users' });
    }
});

/**
 * GET /api/tool-admin/:slug/users/stats
 * Get user statistics
 */
router.get('/:slug/users/stats', async (req, res) => {
    try {
        const stats = await toolUserService.getUserStats(req.toolId);
        res.json(stats);
    } catch (error) {
        logger.error('Get user stats error:', error);
        res.status(500).json({ error: 'Failed to get stats' });
    }
});

/**
 * GET /api/tool-admin/:slug/users/pending
 * Get users pending approval
 */
router.get('/:slug/users/pending', async (req, res) => {
    try {
        const users = await toolUserService.getPendingApprovals(req.toolId);
        res.json({ users });
    } catch (error) {
        logger.error('Get pending approvals error:', error);
        res.status(500).json({ error: 'Failed to get pending approvals' });
    }
});

/**
 * POST /api/tool-admin/:slug/users/invite
 * Invite a new user
 */
router.post('/:slug/users/invite', async (req, res) => {
    try {
        const { email, roleIds } = req.body;

        if (!email) {
            return res.status(400).json({
                error: 'Missing email',
                message: 'Email is required'
            });
        }

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({
                error: 'Invalid email',
                message: 'Please provide a valid email address'
            });
        }

        const result = await toolAuthService.inviteUser(
            req.toolId,
            email,
            roleIds || [],
            req.toolUser?.id || req.pmAdmin?.userId,
            req
        );

        res.status(201).json({
            success: true,
            message: 'Invitation sent successfully',
            userId: result.userId,
            email: result.email,
            expiresAt: result.expiresAt
        });
    } catch (error) {
        logger.error('Invite user error:', error);
        res.status(400).json({
            error: 'Invite failed',
            message: error.message
        });
    }
});

/**
 * GET /api/tool-admin/:slug/users/:userId
 * Get a specific user
 */
router.get('/:slug/users/:userId', async (req, res) => {
    try {
        const user = await toolUserService.getUser(req.toolId, req.params.userId);

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json(user);
    } catch (error) {
        logger.error('Get user error:', error);
        res.status(500).json({ error: 'Failed to get user' });
    }
});

/**
 * PUT /api/tool-admin/:slug/users/:userId
 * Update a user
 */
router.put('/:slug/users/:userId', async (req, res) => {
    try {
        const { displayName, status, profileData } = req.body;

        const updatedUser = await toolUserService.updateUser(
            req.toolId,
            req.params.userId,
            { displayName, status, profileData },
            req.toolUser?.id || req.pmAdmin?.userId
        );

        await logAuthEvent(
            req.toolId,
            req.params.userId,
            'user_updated',
            { updatedBy: req.toolUser?.id || req.pmAdmin?.userId, fields: Object.keys(req.body) },
            req,
            true
        );

        res.json({
            success: true,
            user: updatedUser
        });
    } catch (error) {
        logger.error('Update user error:', error);
        res.status(400).json({
            error: 'Update failed',
            message: error.message
        });
    }
});

/**
 * DELETE /api/tool-admin/:slug/users/:userId
 * Delete a user
 */
router.delete('/:slug/users/:userId', async (req, res) => {
    try {
        const deleted = await toolUserService.deleteUser(req.toolId, req.params.userId);

        if (!deleted) {
            return res.status(404).json({ error: 'User not found' });
        }

        await logAuthEvent(
            req.toolId,
            req.params.userId,
            'user_deleted',
            { deletedBy: req.toolUser?.id || req.pmAdmin?.userId },
            req,
            true
        );

        res.json({
            success: true,
            message: 'User deleted successfully'
        });
    } catch (error) {
        logger.error('Delete user error:', error);
        res.status(500).json({ error: 'Failed to delete user' });
    }
});

/**
 * POST /api/tool-admin/:slug/users/:userId/approve
 * Approve a pending user
 */
router.post('/:slug/users/:userId/approve', async (req, res) => {
    try {
        const user = await toolUserService.approveUser(
            req.toolId,
            req.params.userId,
            req.toolUser?.id || req.pmAdmin?.userId
        );

        await logAuthEvent(
            req.toolId,
            req.params.userId,
            'user_approved',
            { approvedBy: req.toolUser?.id || req.pmAdmin?.userId },
            req,
            true
        );

        res.json({
            success: true,
            message: 'User approved successfully',
            user
        });
    } catch (error) {
        logger.error('Approve user error:', error);
        res.status(400).json({
            error: 'Approval failed',
            message: error.message
        });
    }
});

/**
 * POST /api/tool-admin/:slug/users/:userId/reject
 * Reject a pending user
 */
router.post('/:slug/users/:userId/reject', async (req, res) => {
    try {
        const { reason } = req.body;

        const user = await toolUserService.rejectUser(
            req.toolId,
            req.params.userId,
            reason
        );

        await logAuthEvent(
            req.toolId,
            req.params.userId,
            'user_rejected',
            { rejectedBy: req.toolUser?.id || req.pmAdmin?.userId, reason },
            req,
            true
        );

        res.json({
            success: true,
            message: 'User rejected successfully',
            user
        });
    } catch (error) {
        logger.error('Reject user error:', error);
        res.status(400).json({
            error: 'Rejection failed',
            message: error.message
        });
    }
});

/**
 * PUT /api/tool-admin/:slug/users/:userId/roles
 * Set roles for a user
 */
router.put('/:slug/users/:userId/roles', async (req, res) => {
    try {
        const { roleIds } = req.body;

        if (!Array.isArray(roleIds)) {
            return res.status(400).json({
                error: 'Invalid roles',
                message: 'roleIds must be an array'
            });
        }

        const user = await toolUserService.assignRoles(
            req.toolId,
            req.params.userId,
            roleIds,
            req.toolUser?.id || req.pmAdmin?.userId
        );

        await logAuthEvent(
            req.toolId,
            req.params.userId,
            'roles_updated',
            { assignedBy: req.toolUser?.id || req.pmAdmin?.userId, roleIds },
            req,
            true
        );

        res.json({
            success: true,
            user
        });
    } catch (error) {
        logger.error('Assign roles error:', error);
        res.status(400).json({
            error: 'Role assignment failed',
            message: error.message
        });
    }
});

/**
 * POST /api/tool-admin/:slug/users/:userId/force-logout
 * Force logout a user (revoke all sessions)
 */
router.post('/:slug/users/:userId/force-logout', async (req, res) => {
    try {
        await toolUserService.forceLogout(req.toolId, req.params.userId);

        await logAuthEvent(
            req.toolId,
            req.params.userId,
            'forced_logout',
            { forcedBy: req.toolUser?.id || req.pmAdmin?.userId },
            req,
            true
        );

        res.json({
            success: true,
            message: 'User logged out from all sessions'
        });
    } catch (error) {
        logger.error('Force logout error:', error);
        res.status(500).json({ error: 'Failed to force logout' });
    }
});

/**
 * POST /api/tool-admin/:slug/users/:userId/resend-verification
 * Resend email verification
 */
router.post('/:slug/users/:userId/resend-verification', async (req, res) => {
    try {
        const result = await toolUserService.resendVerification(req.toolId, req.params.userId);

        res.json({
            success: true,
            message: 'Verification email sent'
        });
    } catch (error) {
        logger.error('Resend verification error:', error);
        res.status(500).json({ error: 'Failed to resend verification' });
    }
});

module.exports = router;
