/**
 * Tool Authentication Service
 * Handles registration, login, sessions, and password management for tool users
 */

const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const {
    generateToolAccessToken,
    generateToolRefreshToken,
    verifyToolRefreshToken,
    hashRefreshToken,
    logAuthEvent
} = require('../middleware/toolAuth');

const BCRYPT_ROUNDS = 12;
const EMAIL_VERIFY_EXPIRY = 24 * 60 * 60 * 1000; // 24 hours
const PASSWORD_RESET_EXPIRY = 60 * 60 * 1000; // 1 hour
const INVITE_EXPIRY = 7 * 24 * 60 * 60 * 1000; // 7 days

class ToolAuthService {
    /**
     * Register a new tool user (self-registration)
     */
    async register(toolId, userData, authSettings, req) {
        const { email, password, displayName } = userData;

        // Check if self-registration is allowed
        if (!authSettings.allow_self_registration) {
            throw new Error('Self-registration is not enabled for this tool');
        }

        // Validate password against policy
        this.validatePassword(password, authSettings);

        // Check if user already exists
        const existing = await query(
            'SELECT id FROM tool_users WHERE tool_id = $1 AND email = $2',
            [toolId, email.toLowerCase()]
        );

        if (existing.rows.length > 0) {
            throw new Error('An account with this email already exists');
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

        // Determine initial status
        let status = 'active';
        if (authSettings.email_verification_required) {
            status = 'pending';
        } else if (authSettings.registration_requires_approval) {
            status = 'pending_approval';
        }

        // Create user
        const result = await query(`
            INSERT INTO tool_users (tool_id, email, password_hash, display_name, status, registration_source)
            VALUES ($1, $2, $3, $4, $5, 'self_registration')
            RETURNING id, email, display_name, status, created_at
        `, [toolId, email.toLowerCase(), passwordHash, displayName || email.split('@')[0], status]);

        const user = result.rows[0];

        // Assign default role
        await this.assignDefaultRole(toolId, user.id);

        // Generate email verification token if required
        let verificationToken = null;
        if (authSettings.email_verification_required) {
            verificationToken = await this.generateEmailVerificationToken(user.id);
        }

        // Log event
        await logAuthEvent(toolId, user.id, 'register', { source: 'self_registration' }, req, true);

        return {
            user: {
                id: user.id,
                email: user.email,
                displayName: user.display_name,
                status: user.status
            },
            requiresVerification: authSettings.email_verification_required,
            requiresApproval: authSettings.registration_requires_approval && status === 'pending_approval',
            verificationToken // In production, this would be sent via email
        };
    }

    /**
     * Login a tool user
     */
    async login(toolId, email, password, authSettings, req) {
        // Find user
        const result = await query(`
            SELECT tu.*,
                   array_agg(DISTINCT tr.name) FILTER (WHERE tr.name IS NOT NULL) as roles,
                   array_agg(DISTINCT tr.is_admin) FILTER (WHERE tr.is_admin IS NOT NULL) as is_admin_roles
            FROM tool_users tu
            LEFT JOIN tool_user_roles tur ON tur.tool_user_id = tu.id
                AND (tur.expires_at IS NULL OR tur.expires_at > NOW())
            LEFT JOIN tool_roles tr ON tr.id = tur.role_id
            WHERE tu.tool_id = $1 AND tu.email = $2
            GROUP BY tu.id
        `, [toolId, email.toLowerCase()]);

        if (result.rows.length === 0) {
            await logAuthEvent(toolId, null, 'login_failed', { email, reason: 'user_not_found' }, req, false, 'Invalid credentials');
            throw new Error('Invalid email or password');
        }

        const user = result.rows[0];

        // Check password
        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) {
            // Increment failed login attempts
            await query(`
                UPDATE tool_users
                SET failed_login_attempts = failed_login_attempts + 1,
                    last_failed_login = NOW()
                WHERE id = $1
            `, [user.id]);

            await logAuthEvent(toolId, user.id, 'login_failed', { reason: 'invalid_password' }, req, false, 'Invalid password');
            throw new Error('Invalid email or password');
        }

        // Check user status
        if (user.status !== 'active') {
            await logAuthEvent(toolId, user.id, 'login_failed', { reason: 'inactive_account', status: user.status }, req, false, `Account is ${user.status}`);

            if (user.status === 'pending') {
                throw new Error('Please verify your email before logging in');
            } else if (user.status === 'pending_approval') {
                throw new Error('Your account is pending admin approval');
            } else if (user.status === 'suspended') {
                throw new Error('Your account has been suspended');
            } else if (user.status === 'banned') {
                throw new Error('Your account has been banned');
            }
            throw new Error('Your account is not active');
        }

        // Get user permissions
        const permResult = await query(
            'SELECT * FROM get_tool_user_permissions($1)',
            [user.id]
        );
        const permissions = permResult.rows.map(r => r.permission_key);

        // Generate tokens
        const accessToken = generateToolAccessToken(user, permissions, authSettings);
        const refreshToken = generateToolRefreshToken(user, authSettings);

        // Store refresh token hash in sessions table
        const refreshTokenHash = hashRefreshToken(refreshToken);
        const expiresAt = new Date(Date.now() + (authSettings.refresh_token_duration || 604800) * 1000);

        await query(`
            INSERT INTO tool_sessions (tool_id, tool_user_id, refresh_token_hash, expires_at, ip_address, user_agent)
            VALUES ($1, $2, $3, $4, $5, $6)
        `, [
            toolId,
            user.id,
            refreshTokenHash,
            expiresAt,
            req.ip || req.connection?.remoteAddress,
            req.headers['user-agent']
        ]);

        // Update last login
        await query(`
            UPDATE tool_users
            SET last_login = NOW(),
                failed_login_attempts = 0
            WHERE id = $1
        `, [user.id]);

        await logAuthEvent(toolId, user.id, 'login', {}, req, true);

        return {
            accessToken,
            refreshToken,
            user: {
                id: user.id,
                email: user.email,
                displayName: user.display_name,
                roles: user.roles || [],
                isAdmin: (user.is_admin_roles || []).includes(true),
                permissions
            }
        };
    }

    /**
     * Refresh access token using refresh token
     */
    async refreshToken(toolId, refreshToken, authSettings, req) {
        // Verify refresh token
        let decoded;
        try {
            decoded = verifyToolRefreshToken(refreshToken);
        } catch (error) {
            throw new Error('Invalid or expired refresh token');
        }

        // Verify tool matches
        if (decoded.toolId !== toolId) {
            throw new Error('Token does not match tool');
        }

        // Check session exists and is valid
        const refreshTokenHash = hashRefreshToken(refreshToken);
        const sessionResult = await query(`
            SELECT ts.*, tu.status as user_status
            FROM tool_sessions ts
            JOIN tool_users tu ON tu.id = ts.tool_user_id
            WHERE ts.tool_id = $1
              AND ts.tool_user_id = $2
              AND ts.refresh_token_hash = $3
              AND ts.expires_at > NOW()
              AND ts.revoked = false
        `, [toolId, decoded.id, refreshTokenHash]);

        if (sessionResult.rows.length === 0) {
            throw new Error('Session expired or revoked');
        }

        const session = sessionResult.rows[0];

        // Check user is still active
        if (session.user_status !== 'active') {
            throw new Error('User account is no longer active');
        }

        // Get fresh user data
        const userResult = await query(`
            SELECT tu.*,
                   array_agg(DISTINCT tr.name) FILTER (WHERE tr.name IS NOT NULL) as roles,
                   array_agg(DISTINCT tr.is_admin) FILTER (WHERE tr.is_admin IS NOT NULL) as is_admin_roles
            FROM tool_users tu
            LEFT JOIN tool_user_roles tur ON tur.tool_user_id = tu.id
                AND (tur.expires_at IS NULL OR tur.expires_at > NOW())
            LEFT JOIN tool_roles tr ON tr.id = tur.role_id
            WHERE tu.id = $1
            GROUP BY tu.id
        `, [decoded.id]);

        const user = userResult.rows[0];

        // Get permissions
        const permResult = await query(
            'SELECT * FROM get_tool_user_permissions($1)',
            [user.id]
        );
        const permissions = permResult.rows.map(r => r.permission_key);

        // Generate new access token
        const accessToken = generateToolAccessToken(user, permissions, authSettings);

        // Update session activity
        await query(`
            UPDATE tool_sessions SET last_activity = NOW() WHERE id = $1
        `, [session.id]);

        return {
            accessToken,
            user: {
                id: user.id,
                email: user.email,
                displayName: user.display_name,
                roles: user.roles || [],
                isAdmin: (user.is_admin_roles || []).includes(true),
                permissions
            }
        };
    }

    /**
     * Logout - invalidate refresh token
     */
    async logout(toolId, toolUserId, refreshToken, req) {
        if (refreshToken) {
            const refreshTokenHash = hashRefreshToken(refreshToken);
            await query(`
                UPDATE tool_sessions
                SET revoked = true
                WHERE tool_id = $1 AND tool_user_id = $2 AND refresh_token_hash = $3
            `, [toolId, toolUserId, refreshTokenHash]);
        } else {
            // Logout all sessions for user
            await query(`
                UPDATE tool_sessions
                SET revoked = true
                WHERE tool_id = $1 AND tool_user_id = $2
            `, [toolId, toolUserId]);
        }

        await logAuthEvent(toolId, toolUserId, 'logout', {}, req, true);
    }

    /**
     * Invite a user to the tool
     */
    async inviteUser(toolId, email, roleIds, invitedByUserId, req) {
        // Check if user already exists
        const existing = await query(
            'SELECT id, status FROM tool_users WHERE tool_id = $1 AND email = $2',
            [toolId, email.toLowerCase()]
        );

        if (existing.rows.length > 0) {
            throw new Error('A user with this email already exists for this tool');
        }

        // Generate invite token
        const inviteToken = crypto.randomBytes(32).toString('hex');
        const inviteTokenHash = crypto.createHash('sha256').update(inviteToken).digest('hex');
        const expiresAt = new Date(Date.now() + INVITE_EXPIRY);

        // Create pending user with invite
        const result = await query(`
            INSERT INTO tool_users (
                tool_id, email, password_hash, status,
                registration_source, invite_token_hash, invite_expires_at, invited_by
            )
            VALUES ($1, $2, '', 'invited', 'admin_invite', $3, $4, $5)
            RETURNING id, email, status
        `, [toolId, email.toLowerCase(), inviteTokenHash, expiresAt, invitedByUserId]);

        const user = result.rows[0];

        // Assign specified roles
        if (roleIds && roleIds.length > 0) {
            for (const roleId of roleIds) {
                await query(`
                    INSERT INTO tool_user_roles (tool_user_id, role_id, assigned_by)
                    VALUES ($1, $2, $3)
                    ON CONFLICT DO NOTHING
                `, [user.id, roleId, invitedByUserId]);
            }
        } else {
            // Assign default role
            await this.assignDefaultRole(toolId, user.id);
        }

        await logAuthEvent(toolId, user.id, 'invite_sent', { invited_by: invitedByUserId }, req, true);

        return {
            userId: user.id,
            email: user.email,
            inviteToken, // In production, send this via email
            expiresAt
        };
    }

    /**
     * Accept an invitation
     */
    async acceptInvite(toolId, inviteToken, password, displayName, authSettings, req) {
        // Hash token to find user
        const inviteTokenHash = crypto.createHash('sha256').update(inviteToken).digest('hex');

        const result = await query(`
            SELECT * FROM tool_users
            WHERE tool_id = $1
              AND invite_token_hash = $2
              AND status = 'invited'
              AND invite_expires_at > NOW()
        `, [toolId, inviteTokenHash]);

        if (result.rows.length === 0) {
            throw new Error('Invalid or expired invitation');
        }

        const user = result.rows[0];

        // Validate password
        this.validatePassword(password, authSettings);

        // Hash password
        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

        // Update user
        await query(`
            UPDATE tool_users
            SET password_hash = $1,
                display_name = $2,
                status = 'active',
                email_verified = true,
                invite_token_hash = NULL,
                invite_expires_at = NULL
            WHERE id = $3
        `, [passwordHash, displayName || user.email.split('@')[0], user.id]);

        await logAuthEvent(toolId, user.id, 'invite_accepted', {}, req, true);

        // Auto-login
        return this.login(toolId, user.email, password, authSettings, req);
    }

    /**
     * Generate email verification token
     */
    async generateEmailVerificationToken(toolUserId) {
        const token = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        const expiresAt = new Date(Date.now() + EMAIL_VERIFY_EXPIRY);

        await query(`
            UPDATE tool_users
            SET email_verification_token = $1,
                email_verification_expires = $2
            WHERE id = $3
        `, [tokenHash, expiresAt, toolUserId]);

        return token;
    }

    /**
     * Verify email with token
     */
    async verifyEmail(toolId, token, req) {
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

        const result = await query(`
            SELECT * FROM tool_users
            WHERE tool_id = $1
              AND email_verification_token = $2
              AND email_verification_expires > NOW()
        `, [toolId, tokenHash]);

        if (result.rows.length === 0) {
            throw new Error('Invalid or expired verification token');
        }

        const user = result.rows[0];

        // Check if user needs approval after verification
        const settingsResult = await query(
            'SELECT registration_requires_approval FROM tool_auth_settings WHERE tool_id = $1',
            [toolId]
        );
        const requiresApproval = settingsResult.rows[0]?.registration_requires_approval;

        const newStatus = requiresApproval ? 'pending_approval' : 'active';

        await query(`
            UPDATE tool_users
            SET email_verified = true,
                email_verification_token = NULL,
                email_verification_expires = NULL,
                status = $1
            WHERE id = $2
        `, [newStatus, user.id]);

        await logAuthEvent(toolId, user.id, 'email_verified', {}, req, true);

        return {
            verified: true,
            requiresApproval,
            status: newStatus
        };
    }

    /**
     * Request password reset
     */
    async requestPasswordReset(toolId, email, req) {
        const result = await query(
            'SELECT id FROM tool_users WHERE tool_id = $1 AND email = $2',
            [toolId, email.toLowerCase()]
        );

        // Always return success to prevent email enumeration
        if (result.rows.length === 0) {
            return { success: true };
        }

        const user = result.rows[0];

        // Generate reset token
        const token = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        const expiresAt = new Date(Date.now() + PASSWORD_RESET_EXPIRY);

        await query(`
            UPDATE tool_users
            SET password_reset_token = $1,
                password_reset_expires = $2
            WHERE id = $3
        `, [tokenHash, expiresAt, user.id]);

        await logAuthEvent(toolId, user.id, 'password_reset_requested', {}, req, true);

        return {
            success: true,
            resetToken: token // In production, send via email
        };
    }

    /**
     * Reset password with token
     */
    async resetPassword(toolId, token, newPassword, authSettings, req) {
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

        const result = await query(`
            SELECT * FROM tool_users
            WHERE tool_id = $1
              AND password_reset_token = $2
              AND password_reset_expires > NOW()
        `, [toolId, tokenHash]);

        if (result.rows.length === 0) {
            throw new Error('Invalid or expired reset token');
        }

        const user = result.rows[0];

        // Validate new password
        this.validatePassword(newPassword, authSettings);

        // Hash new password
        const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

        await query(`
            UPDATE tool_users
            SET password_hash = $1,
                password_reset_token = NULL,
                password_reset_expires = NULL,
                password_changed_at = NOW()
            WHERE id = $2
        `, [passwordHash, user.id]);

        // Invalidate all sessions
        await query(`
            UPDATE tool_sessions SET revoked = true WHERE tool_user_id = $1
        `, [user.id]);

        await logAuthEvent(toolId, user.id, 'password_reset', {}, req, true);

        return { success: true };
    }

    /**
     * Change password (authenticated)
     */
    async changePassword(toolId, toolUserId, currentPassword, newPassword, authSettings, req) {
        // Get user
        const result = await query(
            'SELECT password_hash FROM tool_users WHERE id = $1 AND tool_id = $2',
            [toolUserId, toolId]
        );

        if (result.rows.length === 0) {
            throw new Error('User not found');
        }

        // Verify current password
        const validPassword = await bcrypt.compare(currentPassword, result.rows[0].password_hash);
        if (!validPassword) {
            await logAuthEvent(toolId, toolUserId, 'password_change_failed', { reason: 'invalid_current_password' }, req, false);
            throw new Error('Current password is incorrect');
        }

        // Validate new password
        this.validatePassword(newPassword, authSettings);

        // Hash new password
        const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

        await query(`
            UPDATE tool_users
            SET password_hash = $1, password_changed_at = NOW()
            WHERE id = $2
        `, [passwordHash, toolUserId]);

        // Invalidate all other sessions
        await query(`
            UPDATE tool_sessions SET revoked = true WHERE tool_user_id = $1
        `, [toolUserId]);

        await logAuthEvent(toolId, toolUserId, 'password_changed', {}, req, true);

        return { success: true };
    }

    /**
     * Validate password against tool's policy
     */
    validatePassword(password, authSettings) {
        const minLength = authSettings.min_password_length || 8;
        const requireUppercase = authSettings.require_uppercase !== false;
        const requireNumbers = authSettings.require_numbers !== false;
        const requireSpecial = authSettings.require_special_chars || false;

        const errors = [];

        if (password.length < minLength) {
            errors.push(`Password must be at least ${minLength} characters`);
        }

        if (requireUppercase && !/[A-Z]/.test(password)) {
            errors.push('Password must contain at least one uppercase letter');
        }

        if (requireNumbers && !/[0-9]/.test(password)) {
            errors.push('Password must contain at least one number');
        }

        if (requireSpecial && !/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
            errors.push('Password must contain at least one special character');
        }

        if (errors.length > 0) {
            throw new Error(errors.join('. '));
        }
    }

    /**
     * Assign default role to new user
     */
    async assignDefaultRole(toolId, toolUserId) {
        const roleResult = await query(`
            SELECT id FROM tool_roles
            WHERE tool_id = $1 AND is_default = true
            LIMIT 1
        `, [toolId]);

        if (roleResult.rows.length > 0) {
            await query(`
                INSERT INTO tool_user_roles (tool_user_id, role_id)
                VALUES ($1, $2)
                ON CONFLICT DO NOTHING
            `, [toolUserId, roleResult.rows[0].id]);
        }
    }

    /**
     * Get user's current sessions
     */
    async getUserSessions(toolId, toolUserId) {
        const result = await query(`
            SELECT id, created_at, last_activity, ip_address, user_agent, expires_at
            FROM tool_sessions
            WHERE tool_id = $1 AND tool_user_id = $2 AND revoked = false AND expires_at > NOW()
            ORDER BY last_activity DESC
        `, [toolId, toolUserId]);

        return result.rows;
    }

    /**
     * Revoke a specific session
     */
    async revokeSession(toolId, toolUserId, sessionId, req) {
        await query(`
            UPDATE tool_sessions
            SET revoked = true
            WHERE id = $1 AND tool_id = $2 AND tool_user_id = $3
        `, [sessionId, toolId, toolUserId]);

        await logAuthEvent(toolId, toolUserId, 'session_revoked', { sessionId }, req, true);
    }

    /**
     * Get auth settings for a tool
     */
    async getAuthSettings(toolId) {
        const result = await query(`
            SELECT * FROM tool_auth_settings WHERE tool_id = $1
        `, [toolId]);

        if (result.rows.length === 0) {
            return null;
        }

        return result.rows[0];
    }

    /**
     * Update auth settings for a tool
     */
    async updateAuthSettings(toolId, settings) {
        const {
            authMode,
            dataScopeMode,
            allowSelfRegistration,
            registrationRequiresApproval,
            emailVerificationRequired,
            sessionDuration,
            refreshTokenDuration,
            minPasswordLength,
            requireUppercase,
            requireNumbers,
            requireSpecialChars
        } = settings;

        await query(`
            UPDATE tool_auth_settings SET
                auth_mode = COALESCE($2, auth_mode),
                data_scope_mode = COALESCE($3, data_scope_mode),
                allow_self_registration = COALESCE($4, allow_self_registration),
                registration_requires_approval = COALESCE($5, registration_requires_approval),
                email_verification_required = COALESCE($6, email_verification_required),
                session_duration = COALESCE($7, session_duration),
                refresh_token_duration = COALESCE($8, refresh_token_duration),
                min_password_length = COALESCE($9, min_password_length),
                require_uppercase = COALESCE($10, require_uppercase),
                require_numbers = COALESCE($11, require_numbers),
                require_special_chars = COALESCE($12, require_special_chars),
                updated_at = NOW()
            WHERE tool_id = $1
        `, [
            toolId,
            authMode,
            dataScopeMode,
            allowSelfRegistration,
            registrationRequiresApproval,
            emailVerificationRequired,
            sessionDuration,
            refreshTokenDuration,
            minPasswordLength,
            requireUppercase,
            requireNumbers,
            requireSpecialChars
        ]);

        return this.getAuthSettings(toolId);
    }

    /**
     * Enable auth for a tool (creates settings if not exist)
     */
    async enableAuth(toolId, pmUserId) {
        // Use the database function
        await query('SELECT enable_tool_auth($1, $2)', [toolId, pmUserId]);
        return this.getAuthSettings(toolId);
    }
}

module.exports = new ToolAuthService();
