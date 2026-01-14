/**
 * Tool Role Management Routes
 * Admin endpoints for managing tool roles and permissions
 */

const express = require('express');
const router = express.Router();
const { logger } = require('../utils/logger');
const toolRoleService = require('../services/toolRoleService');
const toolAuthService = require('../services/toolAuthService');
const {
    resolveToolFromSlug,
    authenticateToolUser,
    requireToolAdmin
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
 * GET /api/tool-admin/:slug/roles
 * List all roles for a tool
 */
router.get('/:slug/roles', async (req, res) => {
    try {
        const roles = await toolRoleService.listRoles(req.toolId);
        res.json({ roles });
    } catch (error) {
        logger.error('List roles error:', error);
        res.status(500).json({ error: 'Failed to list roles' });
    }
});

/**
 * GET /api/tool-admin/:slug/roles/stats
 * Get role statistics
 */
router.get('/:slug/roles/stats', async (req, res) => {
    try {
        const stats = await toolRoleService.getRoleStats(req.toolId);
        res.json({ stats });
    } catch (error) {
        logger.error('Get role stats error:', error);
        res.status(500).json({ error: 'Failed to get stats' });
    }
});

/**
 * GET /api/tool-admin/:slug/permissions
 * Get all available permissions (grouped by category)
 */
router.get('/:slug/permissions', async (req, res) => {
    try {
        const permissions = await toolRoleService.getAllPermissions();
        res.json({ permissions });
    } catch (error) {
        logger.error('Get permissions error:', error);
        res.status(500).json({ error: 'Failed to get permissions' });
    }
});

/**
 * POST /api/tool-admin/:slug/roles
 * Create a new role
 */
router.post('/:slug/roles', async (req, res) => {
    try {
        const { name, description, isAdmin, isDefault, priority, color, permissions } = req.body;

        if (!name) {
            return res.status(400).json({
                error: 'Missing name',
                message: 'Role name is required'
            });
        }

        const role = await toolRoleService.createRole(
            req.toolId,
            { name, description, isAdmin, isDefault, priority, color, permissions },
            req.toolUser?.id || req.pmAdmin?.userId
        );

        res.status(201).json({
            success: true,
            role
        });
    } catch (error) {
        logger.error('Create role error:', error);
        res.status(400).json({
            error: 'Create role failed',
            message: error.message
        });
    }
});

/**
 * GET /api/tool-admin/:slug/roles/:roleId
 * Get a specific role
 */
router.get('/:slug/roles/:roleId', async (req, res) => {
    try {
        const role = await toolRoleService.getRole(req.toolId, req.params.roleId);

        if (!role) {
            return res.status(404).json({ error: 'Role not found' });
        }

        res.json(role);
    } catch (error) {
        logger.error('Get role error:', error);
        res.status(500).json({ error: 'Failed to get role' });
    }
});

/**
 * PUT /api/tool-admin/:slug/roles/:roleId
 * Update a role
 */
router.put('/:slug/roles/:roleId', async (req, res) => {
    try {
        const { name, description, isAdmin, isDefault, priority, color } = req.body;

        const role = await toolRoleService.updateRole(
            req.toolId,
            req.params.roleId,
            { name, description, isAdmin, isDefault, priority, color }
        );

        res.json({
            success: true,
            role
        });
    } catch (error) {
        logger.error('Update role error:', error);
        res.status(400).json({
            error: 'Update role failed',
            message: error.message
        });
    }
});

/**
 * DELETE /api/tool-admin/:slug/roles/:roleId
 * Delete a role
 */
router.delete('/:slug/roles/:roleId', async (req, res) => {
    try {
        await toolRoleService.deleteRole(req.toolId, req.params.roleId);

        res.json({
            success: true,
            message: 'Role deleted successfully'
        });
    } catch (error) {
        logger.error('Delete role error:', error);
        res.status(400).json({
            error: 'Delete role failed',
            message: error.message
        });
    }
});

/**
 * PUT /api/tool-admin/:slug/roles/:roleId/permissions
 * Set permissions for a role
 */
router.put('/:slug/roles/:roleId/permissions', async (req, res) => {
    try {
        const { permissions } = req.body;

        if (!Array.isArray(permissions)) {
            return res.status(400).json({
                error: 'Invalid permissions',
                message: 'permissions must be an array of permission keys'
            });
        }

        const role = await toolRoleService.setRolePermissions(
            req.toolId,
            req.params.roleId,
            permissions
        );

        res.json({
            success: true,
            role
        });
    } catch (error) {
        logger.error('Set permissions error:', error);
        res.status(400).json({
            error: 'Set permissions failed',
            message: error.message
        });
    }
});

/**
 * POST /api/tool-admin/:slug/roles/:roleId/permissions/:permissionKey
 * Add a single permission to a role
 */
router.post('/:slug/roles/:roleId/permissions/:permissionKey', async (req, res) => {
    try {
        await toolRoleService.addRolePermission(
            req.toolId,
            req.params.roleId,
            req.params.permissionKey
        );

        res.json({
            success: true,
            message: 'Permission added'
        });
    } catch (error) {
        logger.error('Add permission error:', error);
        res.status(400).json({
            error: 'Add permission failed',
            message: error.message
        });
    }
});

/**
 * DELETE /api/tool-admin/:slug/roles/:roleId/permissions/:permissionKey
 * Remove a permission from a role
 */
router.delete('/:slug/roles/:roleId/permissions/:permissionKey', async (req, res) => {
    try {
        await toolRoleService.removeRolePermission(
            req.toolId,
            req.params.roleId,
            req.params.permissionKey
        );

        res.json({
            success: true,
            message: 'Permission removed'
        });
    } catch (error) {
        logger.error('Remove permission error:', error);
        res.status(400).json({
            error: 'Remove permission failed',
            message: error.message
        });
    }
});

/**
 * POST /api/tool-admin/:slug/roles/:roleId/clone
 * Clone a role
 */
router.post('/:slug/roles/:roleId/clone', async (req, res) => {
    try {
        const { name } = req.body;

        if (!name) {
            return res.status(400).json({
                error: 'Missing name',
                message: 'New role name is required'
            });
        }

        const role = await toolRoleService.cloneRole(
            req.toolId,
            req.params.roleId,
            name
        );

        res.status(201).json({
            success: true,
            role
        });
    } catch (error) {
        logger.error('Clone role error:', error);
        res.status(400).json({
            error: 'Clone role failed',
            message: error.message
        });
    }
});

/**
 * GET /api/tool-admin/:slug/settings/auth
 * Get auth settings
 */
router.get('/:slug/settings/auth', async (req, res) => {
    try {
        const settings = await toolAuthService.getAuthSettings(req.toolId);

        if (!settings) {
            return res.json({
                authEnabled: false,
                settings: null
            });
        }

        res.json({
            authEnabled: settings.auth_enabled,
            settings: {
                authMode: settings.auth_mode,
                dataScopeMode: settings.data_scope_mode,
                allowSelfRegistration: settings.allow_self_registration,
                registrationRequiresApproval: settings.registration_requires_approval,
                emailVerificationRequired: settings.email_verification_required,
                sessionDuration: settings.session_duration,
                refreshTokenDuration: settings.refresh_token_duration,
                minPasswordLength: settings.min_password_length,
                requireUppercase: settings.require_uppercase,
                requireNumbers: settings.require_numbers,
                requireSpecialChars: settings.require_special_chars
            }
        });
    } catch (error) {
        logger.error('Get auth settings error:', error);
        res.status(500).json({ error: 'Failed to get auth settings' });
    }
});

/**
 * PUT /api/tool-admin/:slug/settings/auth
 * Update auth settings
 */
router.put('/:slug/settings/auth', async (req, res) => {
    try {
        const settings = await toolAuthService.updateAuthSettings(req.toolId, req.body);

        res.json({
            success: true,
            settings: {
                authMode: settings.auth_mode,
                dataScopeMode: settings.data_scope_mode,
                allowSelfRegistration: settings.allow_self_registration,
                registrationRequiresApproval: settings.registration_requires_approval,
                emailVerificationRequired: settings.email_verification_required,
                sessionDuration: settings.session_duration,
                refreshTokenDuration: settings.refresh_token_duration,
                minPasswordLength: settings.min_password_length,
                requireUppercase: settings.require_uppercase,
                requireNumbers: settings.require_numbers,
                requireSpecialChars: settings.require_special_chars
            }
        });
    } catch (error) {
        logger.error('Update auth settings error:', error);
        res.status(400).json({
            error: 'Update settings failed',
            message: error.message
        });
    }
});

/**
 * POST /api/tool-admin/:slug/settings/auth/enable
 * Enable auth for a tool
 */
router.post('/:slug/settings/auth/enable', async (req, res) => {
    try {
        // Get PM user ID from admin link or current user
        const pmUserId = req.pmAdmin?.userId;

        if (!pmUserId) {
            return res.status(400).json({
                error: 'PM user required',
                message: 'Must be authenticated as a PM user to enable auth'
            });
        }

        const settings = await toolAuthService.enableAuth(req.toolId, pmUserId);

        res.json({
            success: true,
            message: 'Authentication enabled for this tool',
            settings: {
                authEnabled: settings.auth_enabled,
                authMode: settings.auth_mode,
                dataScopeMode: settings.data_scope_mode
            }
        });
    } catch (error) {
        logger.error('Enable auth error:', error);
        res.status(400).json({
            error: 'Enable auth failed',
            message: error.message
        });
    }
});

module.exports = router;
