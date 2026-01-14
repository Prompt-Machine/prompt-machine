/**
 * Tool Authentication Routes
 * Public endpoints for tool user authentication
 */

const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const toolAuthService = require('../services/toolAuthService');
const {
    resolveToolFromSlug,
    authenticateToolUser,
    optionalToolAuth,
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
 * GET /api/tool-auth/:slug/info
 * Get public tool info and auth configuration
 */
router.get('/:slug/info', async (req, res) => {
    try {
        const tool = req.tool;

        // Get basic public info
        const response = {
            toolId: tool.id,
            name: tool.name,
            slug: tool.slug,
            description: tool.description,
            authEnabled: req.toolAuthEnabled,
            authConfig: null
        };

        // If auth enabled, include public config
        if (req.toolAuthEnabled) {
            response.authConfig = {
                mode: req.toolAuthSettings.auth_mode,
                allowSelfRegistration: req.toolAuthSettings.allow_self_registration,
                emailVerificationRequired: req.toolAuthSettings.email_verification_required,
                passwordPolicy: {
                    minLength: req.toolAuthSettings.min_password_length || 8,
                    requireUppercase: req.toolAuthSettings.require_uppercase !== false,
                    requireNumbers: req.toolAuthSettings.require_numbers !== false,
                    requireSpecialChars: req.toolAuthSettings.require_special_chars || false
                }
            };
        }

        res.json(response);
    } catch (error) {
        logger.error('Error getting tool auth info:', error);
        res.status(500).json({ error: 'Failed to get tool info' });
    }
});

/**
 * POST /api/tool-auth/:slug/register
 * Register a new tool user
 */
router.post('/:slug/register', async (req, res) => {
    try {
        if (!req.toolAuthEnabled) {
            return res.status(400).json({
                error: 'Auth not enabled',
                message: 'This tool does not have authentication enabled'
            });
        }

        const { email, password, displayName } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: 'Missing fields',
                message: 'Email and password are required'
            });
        }

        // Email format validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({
                error: 'Invalid email',
                message: 'Please provide a valid email address'
            });
        }

        const result = await toolAuthService.register(
            req.toolId,
            { email, password, displayName },
            req.toolAuthSettings,
            req
        );

        res.status(201).json({
            success: true,
            message: result.requiresVerification
                ? 'Registration successful. Please check your email to verify your account.'
                : result.requiresApproval
                    ? 'Registration successful. Your account is pending admin approval.'
                    : 'Registration successful.',
            user: result.user,
            requiresVerification: result.requiresVerification,
            requiresApproval: result.requiresApproval
        });
    } catch (error) {
        logger.error('Registration error:', error);
        res.status(400).json({
            error: 'Registration failed',
            message: error.message
        });
    }
});

/**
 * POST /api/tool-auth/:slug/login
 * Login to a tool
 */
router.post('/:slug/login', async (req, res) => {
    try {
        if (!req.toolAuthEnabled) {
            return res.status(400).json({
                error: 'Auth not enabled',
                message: 'This tool does not have authentication enabled'
            });
        }

        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: 'Missing fields',
                message: 'Email and password are required'
            });
        }

        const result = await toolAuthService.login(
            req.toolId,
            email,
            password,
            req.toolAuthSettings,
            req
        );

        res.json({
            success: true,
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
            user: result.user
        });
    } catch (error) {
        logger.error('Login error:', error);
        res.status(401).json({
            error: 'Login failed',
            message: error.message
        });
    }
});

/**
 * POST /api/tool-auth/:slug/logout
 * Logout from a tool (invalidate refresh token)
 */
router.post('/:slug/logout', authenticateToolUser, async (req, res) => {
    try {
        const { refreshToken } = req.body;

        await toolAuthService.logout(
            req.toolId,
            req.toolUser.id,
            refreshToken,
            req
        );

        res.json({
            success: true,
            message: 'Logged out successfully'
        });
    } catch (error) {
        logger.error('Logout error:', error);
        res.status(500).json({
            error: 'Logout failed',
            message: error.message
        });
    }
});

/**
 * POST /api/tool-auth/:slug/refresh
 * Refresh access token
 */
router.post('/:slug/refresh', async (req, res) => {
    try {
        if (!req.toolAuthEnabled) {
            return res.status(400).json({
                error: 'Auth not enabled',
                message: 'This tool does not have authentication enabled'
            });
        }

        const { refreshToken } = req.body;

        if (!refreshToken) {
            return res.status(400).json({
                error: 'Missing token',
                message: 'Refresh token is required'
            });
        }

        const result = await toolAuthService.refreshToken(
            req.toolId,
            refreshToken,
            req.toolAuthSettings,
            req
        );

        res.json({
            success: true,
            accessToken: result.accessToken,
            user: result.user
        });
    } catch (error) {
        logger.error('Token refresh error:', error);
        res.status(401).json({
            error: 'Refresh failed',
            message: error.message
        });
    }
});

/**
 * POST /api/tool-auth/:slug/forgot-password
 * Request password reset email
 */
router.post('/:slug/forgot-password', async (req, res) => {
    try {
        if (!req.toolAuthEnabled) {
            return res.status(400).json({
                error: 'Auth not enabled',
                message: 'This tool does not have authentication enabled'
            });
        }

        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                error: 'Missing email',
                message: 'Email is required'
            });
        }

        await toolAuthService.requestPasswordReset(req.toolId, email, req);

        // Always return success to prevent email enumeration
        res.json({
            success: true,
            message: 'If an account exists with this email, a password reset link has been sent.'
        });
    } catch (error) {
        logger.error('Password reset request error:', error);
        // Still return success to prevent enumeration
        res.json({
            success: true,
            message: 'If an account exists with this email, a password reset link has been sent.'
        });
    }
});

/**
 * POST /api/tool-auth/:slug/reset-password
 * Reset password with token
 */
router.post('/:slug/reset-password', async (req, res) => {
    try {
        if (!req.toolAuthEnabled) {
            return res.status(400).json({
                error: 'Auth not enabled',
                message: 'This tool does not have authentication enabled'
            });
        }

        const { token, password } = req.body;

        if (!token || !password) {
            return res.status(400).json({
                error: 'Missing fields',
                message: 'Token and new password are required'
            });
        }

        await toolAuthService.resetPassword(
            req.toolId,
            token,
            password,
            req.toolAuthSettings,
            req
        );

        res.json({
            success: true,
            message: 'Password has been reset successfully. You can now log in with your new password.'
        });
    } catch (error) {
        logger.error('Password reset error:', error);
        res.status(400).json({
            error: 'Reset failed',
            message: error.message
        });
    }
});

/**
 * GET /api/tool-auth/:slug/verify-email/:token
 * Verify email address
 */
router.get('/:slug/verify-email/:token', async (req, res) => {
    try {
        if (!req.toolAuthEnabled) {
            return res.status(400).json({
                error: 'Auth not enabled',
                message: 'This tool does not have authentication enabled'
            });
        }

        const result = await toolAuthService.verifyEmail(
            req.toolId,
            req.params.token,
            req
        );

        res.json({
            success: true,
            message: result.requiresApproval
                ? 'Email verified successfully. Your account is pending admin approval.'
                : 'Email verified successfully. You can now log in.',
            status: result.status
        });
    } catch (error) {
        logger.error('Email verification error:', error);
        res.status(400).json({
            error: 'Verification failed',
            message: error.message
        });
    }
});

/**
 * POST /api/tool-auth/:slug/accept-invite/:token
 * Accept an invitation and set password
 */
router.post('/:slug/accept-invite/:token', async (req, res) => {
    try {
        if (!req.toolAuthEnabled) {
            return res.status(400).json({
                error: 'Auth not enabled',
                message: 'This tool does not have authentication enabled'
            });
        }

        const { password, displayName } = req.body;

        if (!password) {
            return res.status(400).json({
                error: 'Missing password',
                message: 'Password is required'
            });
        }

        const result = await toolAuthService.acceptInvite(
            req.toolId,
            req.params.token,
            password,
            displayName,
            req.toolAuthSettings,
            req
        );

        res.json({
            success: true,
            message: 'Invitation accepted successfully.',
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
            user: result.user
        });
    } catch (error) {
        logger.error('Accept invite error:', error);
        res.status(400).json({
            error: 'Accept invite failed',
            message: error.message
        });
    }
});

/**
 * GET /api/tool-auth/:slug/me
 * Get current user profile
 */
router.get('/:slug/me', authenticateToolUser, async (req, res) => {
    try {
        // Get full user profile
        const result = await query(`
            SELECT tu.id, tu.email, tu.display_name, tu.status, tu.email_verified,
                   tu.created_at, tu.last_login, tu.profile_data,
                   array_agg(DISTINCT tr.name) FILTER (WHERE tr.name IS NOT NULL) as roles
            FROM tool_users tu
            LEFT JOIN tool_user_roles tur ON tur.tool_user_id = tu.id
                AND (tur.expires_at IS NULL OR tur.expires_at > NOW())
            LEFT JOIN tool_roles tr ON tr.id = tur.role_id
            WHERE tu.id = $1
            GROUP BY tu.id
        `, [req.toolUser.id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        const user = result.rows[0];

        res.json({
            id: user.id,
            email: user.email,
            displayName: user.display_name,
            status: user.status,
            emailVerified: user.email_verified,
            roles: user.roles || [],
            isAdmin: req.toolUser.isAdmin,
            permissions: req.toolUser.permissions,
            profileData: user.profile_data,
            createdAt: user.created_at,
            lastLogin: user.last_login
        });
    } catch (error) {
        logger.error('Get profile error:', error);
        res.status(500).json({ error: 'Failed to get profile' });
    }
});

/**
 * PUT /api/tool-auth/:slug/me
 * Update current user profile
 */
router.put('/:slug/me', authenticateToolUser, async (req, res) => {
    try {
        const { displayName, profileData } = req.body;

        const updates = [];
        const values = [];
        let paramIndex = 1;

        if (displayName !== undefined) {
            updates.push(`display_name = $${paramIndex++}`);
            values.push(displayName);
        }

        if (profileData !== undefined) {
            updates.push(`profile_data = $${paramIndex++}`);
            values.push(JSON.stringify(profileData));
        }

        if (updates.length === 0) {
            return res.status(400).json({
                error: 'No updates',
                message: 'No valid fields provided to update'
            });
        }

        values.push(req.toolUser.id);
        await query(`
            UPDATE tool_users SET ${updates.join(', ')}, updated_at = NOW()
            WHERE id = $${paramIndex}
        `, values);

        await logAuthEvent(req.toolId, req.toolUser.id, 'profile_updated', { fields: Object.keys(req.body) }, req, true);

        res.json({
            success: true,
            message: 'Profile updated successfully'
        });
    } catch (error) {
        logger.error('Update profile error:', error);
        res.status(500).json({ error: 'Failed to update profile' });
    }
});

/**
 * POST /api/tool-auth/:slug/change-password
 * Change password (authenticated)
 */
router.post('/:slug/change-password', authenticateToolUser, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                error: 'Missing fields',
                message: 'Current password and new password are required'
            });
        }

        await toolAuthService.changePassword(
            req.toolId,
            req.toolUser.id,
            currentPassword,
            newPassword,
            req.toolAuthSettings,
            req
        );

        res.json({
            success: true,
            message: 'Password changed successfully. Please log in again with your new password.'
        });
    } catch (error) {
        logger.error('Change password error:', error);
        res.status(400).json({
            error: 'Change password failed',
            message: error.message
        });
    }
});

/**
 * GET /api/tool-auth/:slug/sessions
 * Get current user's active sessions
 */
router.get('/:slug/sessions', authenticateToolUser, async (req, res) => {
    try {
        const sessions = await toolAuthService.getUserSessions(req.toolId, req.toolUser.id);

        res.json({
            sessions: sessions.map(s => ({
                id: s.id,
                createdAt: s.created_at,
                lastActivity: s.last_activity,
                ipAddress: s.ip_address,
                userAgent: s.user_agent,
                expiresAt: s.expires_at
            }))
        });
    } catch (error) {
        logger.error('Get sessions error:', error);
        res.status(500).json({ error: 'Failed to get sessions' });
    }
});

/**
 * DELETE /api/tool-auth/:slug/sessions/:sessionId
 * Revoke a specific session
 */
router.delete('/:slug/sessions/:sessionId', authenticateToolUser, async (req, res) => {
    try {
        await toolAuthService.revokeSession(
            req.toolId,
            req.toolUser.id,
            req.params.sessionId,
            req
        );

        res.json({
            success: true,
            message: 'Session revoked successfully'
        });
    } catch (error) {
        logger.error('Revoke session error:', error);
        res.status(500).json({ error: 'Failed to revoke session' });
    }
});

module.exports = router;
