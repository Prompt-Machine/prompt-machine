// User Routes
// Handles user management, profiles, and settings

const express = require('express');
const bcrypt = require('bcryptjs');
const { db, query } = require('../config/database');
const { authenticate, authorize, checkOwnership } = require('../middleware/auth');
const { validateRequest, schemas, validateUUID, validatePassword } = require('../middleware/validation');
const { invalidateCache } = require('../config/redis');
const { sendEmail } = require('../services/emailService');
const { logger } = require('../utils/logger');
const multer = require('multer');
const path = require('path');

const router = express.Router();

// Configure multer for avatar uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, path.join(__dirname, '../../../uploads/avatars'));
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, req.user.id + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
    fileFilter: function (req, file, cb) {
        const allowedTypes = /jpeg|jpg|png|gif/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('Only image files are allowed'));
        }
    }
});

// GET /api/users (admin only)
router.get('/', authorize('admin', 'superadmin'), async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            search,
            role,
            status,
            sort,
            order,
            sortBy,  // Alternative naming from frontend
            sortDir  // Alternative naming from frontend
        } = req.query;

        const offset = (page - 1) * limit;

        // Map frontend column names to actual database columns
        const sortColumnMap = {
            'name': 'u.first_name',
            'first_name': 'u.first_name',
            'last_name': 'u.last_name',
            'email': 'u.email',
            'role': 'u.role',
            'status': 'u.status',
            'email_verified': 'u.email_verified',
            'created_at': 'u.created_at',
            'last_login': 'u.last_login',
            'project_count': 'project_count'  // Alias from SELECT
        };

        // Use sortBy/sortDir if provided, otherwise use sort/order
        const requestedSort = sortBy || sort || 'created_at';
        const requestedOrder = sortDir || order || 'desc';

        // Validate and get the actual column to sort by (prevent SQL injection)
        const sortColumn = sortColumnMap[requestedSort] || 'u.created_at';
        const sortOrder = requestedOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

        let usersQuery = `
            SELECT
                u.*,
                COUNT(DISTINCT p.id) as project_count,
                s.plan_id,
                sp.name as plan_name
            FROM users u
            LEFT JOIN projects p ON p.user_id = u.id
            LEFT JOIN subscriptions s ON s.user_id = u.id AND s.status IN ('active', 'trialing')
            LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
        `;

        const conditions = [];
        const queryParams = [];
        let paramCount = 1;

        // Search filter
        if (search) {
            conditions.push(`(u.email ILIKE $${paramCount} OR u.first_name ILIKE $${paramCount} OR u.last_name ILIKE $${paramCount} OR u.company ILIKE $${paramCount})`);
            queryParams.push(`%${search}%`);
            paramCount++;
        }

        // Role filter
        if (role) {
            conditions.push(`u.role = $${paramCount}`);
            queryParams.push(role);
            paramCount++;
        }

        // Status filter
        if (status) {
            conditions.push(`u.status = $${paramCount}`);
            queryParams.push(status);
            paramCount++;
        }

        // Add WHERE clause
        if (conditions.length > 0) {
            usersQuery += ' WHERE ' + conditions.join(' AND ');
        }

        // Add GROUP BY and ORDER BY (using validated sort column)
        usersQuery += `
            GROUP BY u.id, s.plan_id, sp.name
            ORDER BY ${sortColumn} ${sortOrder}
            LIMIT $${paramCount} OFFSET $${paramCount + 1}
        `;
        
        queryParams.push(limit, offset);
        
        const result = await query(usersQuery, queryParams);
        
        // Get total count for pagination
        let countQuery = 'SELECT COUNT(*) FROM users';
        if (conditions.length > 0) {
            countQuery += ' WHERE ' + conditions.join(' AND ');
        }
        const countResult = await query(countQuery, queryParams.slice(0, -2)); // Remove limit and offset
        const totalCount = parseInt(countResult.rows[0].count);
        
        res.json({
            success: true,
            users: result.rows,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: totalCount,
                pages: Math.ceil(totalCount / limit)
            }
        });
        
    } catch (error) {
        logger.error('Get users error:', error);
        res.status(500).json({
            error: 'Failed to retrieve users',
            message: 'Could not load users list'
        });
    }
});

// GET /api/users/profile
router.get('/profile', async (req, res) => {
    try {
        const user = await db.findUserById(req.user.id);
        
        if (!user) {
            return res.status(404).json({
                error: 'User not found',
                message: 'User profile not found'
            });
        }
        
        // Get subscription info
        const subscription = await db.findActiveSubscription(user.id);
        
        // Get usage statistics
        const stats = await query(`
            SELECT 
                COUNT(DISTINCT p.id) as total_projects,
                COUNT(DISTINCT d.id) as active_deployments,
                COUNT(DISTINCT c.id) as total_clients
            FROM users u
            LEFT JOIN projects p ON p.user_id = u.id
            LEFT JOIN deployments d ON d.project_id = p.id AND d.status = 'active'
            LEFT JOIN clients c ON c.owner_id = u.id
            WHERE u.id = $1
        `, [user.id]);
        
        res.json({
            success: true,
            user: {
                id: user.id,
                email: user.email,
                first_name: user.first_name,
                last_name: user.last_name,
                full_name: `${user.first_name} ${user.last_name}`,
                role: user.role,
                status: user.status,
                email_verified: user.email_verified,
                two_factor_enabled: user.two_factor_enabled,
                avatar_url: user.avatar_url,
                company: user.company,
                phone: user.phone,
                bio: user.bio,
                timezone: user.timezone,
                language: user.language,
                created_at: user.created_at,
                last_login: user.last_login,
                metadata: user.metadata
            },
            subscription: subscription ? {
                plan: subscription.name,
                status: subscription.status,
                billing_cycle: subscription.billing_cycle,
                current_period_end: subscription.current_period_end,
                limits: subscription.limits
            } : null,
            stats: stats.rows[0]
        });
        
    } catch (error) {
        logger.error('Get profile error:', error);
        res.status(500).json({
            error: 'Failed to retrieve profile',
            message: 'Could not load user profile'
        });
    }
});

// PUT /api/users/profile
router.put('/profile', validateRequest(schemas.userUpdate), invalidateCache(['users:*']), async (req, res) => {
    try {
        const userId = req.user.id;
        const updates = req.body;
        
        // Don't allow role or status updates through profile endpoint
        delete updates.role;
        delete updates.status;
        delete updates.email; // Email change requires verification
        
        const user = await db.updateUser(userId, updates);
        
        // Track event
        await db.trackEvent({
            user_id: userId,
            event_type: 'profile_updated',
            event_category: 'users',
            event_action: 'update',
            metadata: { fields_updated: Object.keys(updates) }
        });
        
        logger.info(`Profile updated for user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Profile updated successfully',
            user: {
                id: user.id,
                email: user.email,
                first_name: user.first_name,
                last_name: user.last_name,
                company: user.company,
                phone: user.phone,
                bio: user.bio,
                timezone: user.timezone,
                language: user.language,
                avatar_url: user.avatar_url
            }
        });
        
    } catch (error) {
        logger.error('Update profile error:', error);
        res.status(500).json({
            error: 'Failed to update profile',
            message: 'Could not update user profile'
        });
    }
});

// POST /api/users/avatar
router.post('/avatar', upload.single('avatar'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                error: 'No file uploaded',
                message: 'Please select an image file'
            });
        }
        
        const avatarUrl = `/uploads/avatars/${req.file.filename}`;
        
        // Update user avatar
        await db.updateUser(req.user.id, { avatar_url: avatarUrl });
        
        logger.info(`Avatar updated for user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Avatar uploaded successfully',
            avatar_url: avatarUrl
        });
        
    } catch (error) {
        logger.error('Avatar upload error:', error);
        res.status(500).json({
            error: 'Failed to upload avatar',
            message: 'Could not upload avatar image'
        });
    }
});

// PUT /api/users/password
router.put('/password', async (req, res) => {
    try {
        const userId = req.user.id;
        const { current_password, new_password } = req.body;
        
        // Validate new password
        const passwordValidation = validatePassword(new_password);
        if (!passwordValidation.isValid) {
            return res.status(400).json({
                error: 'Invalid password',
                message: 'New password does not meet requirements',
                requirements: passwordValidation.checks
            });
        }
        
        // Get user
        const user = await db.findUserById(userId);
        
        // Verify current password
        const validPassword = await bcrypt.compare(current_password, user.password_hash);
        
        if (!validPassword) {
            return res.status(401).json({
                error: 'Invalid password',
                message: 'Current password is incorrect'
            });
        }
        
        // Hash new password
        const salt = await bcrypt.genSalt(parseInt(process.env.BCRYPT_ROUNDS) || 10);
        const password_hash = await bcrypt.hash(new_password, salt);
        
        // Update password
        await db.updateUser(userId, { password_hash });
        
        // Send confirmation email
        await sendEmail({
            to: user.email,
            subject: 'Password Changed Successfully',
            html: `<p>Hi ${user.first_name},</p><p>Your password has been changed successfully. If you didn't make this change, please contact support immediately.</p>`,
            text: `Hi ${user.first_name}, Your password has been changed successfully. If you didn't make this change, please contact support immediately.`
        });
        
        // Track event
        await db.trackEvent({
            user_id: userId,
            event_type: 'password_changed',
            event_category: 'security',
            event_action: 'update'
        });
        
        logger.info(`Password changed for user ${user.email}`);
        
        res.json({
            success: true,
            message: 'Password changed successfully'
        });
        
    } catch (error) {
        logger.error('Change password error:', error);
        res.status(500).json({
            error: 'Failed to change password',
            message: 'Could not update password'
        });
    }
});

// POST /api/users/2fa/enable
router.post('/2fa/enable', async (req, res) => {
    try {
        const userId = req.user.id;
        const speakeasy = require('speakeasy');
        const qrcode = require('qrcode');
        
        // Generate secret
        const secret = speakeasy.generateSecret({
            name: `Prompt Machine (${req.user.email})`,
            issuer: 'Prompt Machine'
        });
        
        // Generate QR code
        const qrCodeUrl = await qrcode.toDataURL(secret.otpauth_url);
        
        // Save secret (not enabled yet)
        await query(
            'UPDATE users SET two_factor_secret = $1 WHERE id = $2',
            [secret.base32, userId]
        );
        
        res.json({
            success: true,
            secret: secret.base32,
            qr_code: qrCodeUrl,
            message: 'Scan the QR code with your authenticator app and verify with the code'
        });
        
    } catch (error) {
        logger.error('Enable 2FA error:', error);
        res.status(500).json({
            error: 'Failed to enable 2FA',
            message: 'Could not generate 2FA secret'
        });
    }
});

// POST /api/users/2fa/verify
router.post('/2fa/verify', async (req, res) => {
    try {
        const userId = req.user.id;
        const { token } = req.body;
        const speakeasy = require('speakeasy');
        
        if (!token) {
            return res.status(400).json({
                error: 'Token required',
                message: 'Please provide the verification code'
            });
        }
        
        // Get user's secret
        const user = await db.findUserById(userId);
        
        if (!user.two_factor_secret) {
            return res.status(400).json({
                error: 'No secret found',
                message: 'Please generate a 2FA secret first'
            });
        }
        
        // Verify token
        const verified = speakeasy.totp.verify({
            secret: user.two_factor_secret,
            encoding: 'base32',
            token: token,
            window: 2
        });
        
        if (!verified) {
            return res.status(400).json({
                error: 'Invalid code',
                message: 'The verification code is invalid'
            });
        }
        
        // Enable 2FA
        await db.updateUser(userId, { two_factor_enabled: true });
        
        // Generate backup codes
        const backupCodes = [];
        for (let i = 0; i < 10; i++) {
            backupCodes.push(Math.random().toString(36).substring(2, 10).toUpperCase());
        }
        
        // Save backup codes (hashed)
        const hashedCodes = backupCodes.map(code => 
            require('crypto').createHash('sha256').update(code).digest('hex')
        );
        
        await query(
            'UPDATE users SET metadata = jsonb_set(metadata, \'{backup_codes}\', $1) WHERE id = $2',
            [JSON.stringify(hashedCodes), userId]
        );
        
        logger.info(`2FA enabled for user ${req.user.email}`);
        
        res.json({
            success: true,
            message: '2FA enabled successfully',
            backup_codes: backupCodes
        });
        
    } catch (error) {
        logger.error('Verify 2FA error:', error);
        res.status(500).json({
            error: 'Failed to verify 2FA',
            message: 'Could not enable two-factor authentication'
        });
    }
});

// POST /api/users/2fa/disable
router.post('/2fa/disable', async (req, res) => {
    try {
        const userId = req.user.id;
        const { password } = req.body;
        
        if (!password) {
            return res.status(400).json({
                error: 'Password required',
                message: 'Please provide your password to disable 2FA'
            });
        }
        
        // Verify password
        const user = await db.findUserById(userId);
        const validPassword = await bcrypt.compare(password, user.password_hash);
        
        if (!validPassword) {
            return res.status(401).json({
                error: 'Invalid password',
                message: 'Password is incorrect'
            });
        }
        
        // Disable 2FA
        await db.updateUser(userId, {
            two_factor_enabled: false,
            two_factor_secret: null
        });
        
        logger.info(`2FA disabled for user ${req.user.email}`);
        
        res.json({
            success: true,
            message: '2FA disabled successfully'
        });
        
    } catch (error) {
        logger.error('Disable 2FA error:', error);
        res.status(500).json({
            error: 'Failed to disable 2FA',
            message: 'Could not disable two-factor authentication'
        });
    }
});

// GET /api/user/settings
router.get('/settings', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        
        const user = await db.findUserById(userId);
        
        if (!user) {
            return res.status(404).json({
                error: 'User not found',
                message: 'User not found'
            });
        }
        
        const metadata = user.metadata || {};
        const notifications = metadata.notifications || {
            email: true,
            deployment_alerts: true,
            marketing: false,
            weekly_reports: true
        };
        const privacy = metadata.privacy || {
            profile_visible: true,
            show_online: false,
            share_analytics: true
        };
        
        res.json({
            success: true,
            settings: {
                notifications,
                privacy,
                timezone: user.timezone || 'UTC',
                language: user.language || 'en'
            }
        });
        
    } catch (error) {
        logger.error('Get settings error:', error);
        res.status(500).json({
            error: 'Failed to retrieve settings',
            message: 'Could not load user settings'
        });
    }
});

// PUT /api/user/settings
router.put('/settings', authenticate, invalidateCache(['users:*']), async (req, res) => {
    try {
        const userId = req.user.id;
        const { notifications, privacy, timezone, language } = req.body;
        
        const user = await db.findUserById(userId);
        
        if (!user) {
            return res.status(404).json({
                error: 'User not found',
                message: 'User not found'
            });
        }
        
        const metadata = user.metadata || {};
        
        if (notifications) {
            metadata.notifications = notifications;
        }
        
        if (privacy) {
            metadata.privacy = privacy;
        }
        
        const updates = { metadata };
        
        if (timezone) {
            updates.timezone = timezone;
        }
        
        if (language) {
            updates.language = language;
        }
        
        await db.updateUser(userId, updates);
        
        await db.trackEvent({
            user_id: userId,
            event_type: 'settings_updated',
            event_category: 'users',
            event_action: 'update',
            metadata: { updated_fields: Object.keys(req.body) }
        });
        
        logger.info(`Settings updated for user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Settings updated successfully',
            settings: {
                notifications: metadata.notifications,
                privacy: metadata.privacy,
                timezone: updates.timezone || user.timezone,
                language: updates.language || user.language
            }
        });
        
    } catch (error) {
        logger.error('Update settings error:', error);
        res.status(500).json({
            error: 'Failed to update settings',
            message: 'Could not update user settings'
        });
    }
});

// GET /api/user/api-keys
router.get('/api-keys', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        
        const result = await query(
            'SELECT id, name, key_prefix, last_used_at, expires_at, is_active, created_at FROM api_keys WHERE user_id = $1 ORDER BY created_at DESC',
            [userId]
        );
        
        res.json({
            success: true,
            api_keys: result.rows
        });
        
    } catch (error) {
        logger.error('Get API keys error:', error);
        res.status(500).json({
            error: 'Failed to retrieve API keys',
            message: 'Could not load API keys'
        });
    }
});

// POST /api/user/api-keys
router.post('/api-keys', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { name = 'Default API Key' } = req.body;
        
        const crypto = require('crypto');
        const randomBytes = crypto.randomBytes(16).toString('hex');
        const apiKey = `pm_sk_${randomBytes}`;
        const keyPrefix = apiKey.substring(0, 10);
        
        const salt = await bcrypt.genSalt(parseInt(process.env.BCRYPT_ROUNDS) || 10);
        const keyHash = await bcrypt.hash(apiKey, salt);
        
        const result = await query(
            'INSERT INTO api_keys (user_id, name, key_hash, key_prefix, is_active) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, key_prefix, is_active, created_at',
            [userId, name, keyHash, keyPrefix, true]
        );
        
        await db.trackEvent({
            user_id: userId,
            event_type: 'api_key_created',
            event_category: 'security',
            event_action: 'create',
            metadata: { key_prefix: keyPrefix }
        });
        
        logger.info(`API key created for user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'API key generated successfully',
            api_key: apiKey,
            key_data: result.rows[0]
        });
        
    } catch (error) {
        logger.error('Create API key error:', error);
        res.status(500).json({
            error: 'Failed to create API key',
            message: 'Could not generate API key'
        });
    }
});

// DELETE /api/user/api-keys/:id
router.delete('/api-keys/:id', authenticate, validateUUID('id'), async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        
        const keyResult = await query(
            'SELECT * FROM api_keys WHERE id = $1 AND user_id = $2',
            [id, userId]
        );
        
        if (keyResult.rows.length === 0) {
            return res.status(404).json({
                error: 'API key not found',
                message: 'The requested API key does not exist'
            });
        }
        
        await query('DELETE FROM api_keys WHERE id = $1', [id]);
        
        await db.trackEvent({
            user_id: userId,
            event_type: 'api_key_deleted',
            event_category: 'security',
            event_action: 'delete',
            metadata: { key_prefix: keyResult.rows[0].key_prefix }
        });
        
        logger.info(`API key deleted for user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'API key deleted successfully'
        });
        
    } catch (error) {
        logger.error('Delete API key error:', error);
        res.status(500).json({
            error: 'Failed to delete API key',
            message: 'Could not delete API key'
        });
    }
});

// GET /api/users/:id (admin only)
router.get('/:id', validateUUID('id'), authorize('admin', 'superadmin'), async (req, res) => {
    try {
        const { id } = req.params;
        
        const user = await db.findUserById(id);
        
        if (!user) {
            return res.status(404).json({
                error: 'User not found',
                message: 'The requested user does not exist'
            });
        }
        
        // Get additional user data
        const additionalData = await query(`
            SELECT 
                COUNT(DISTINCT p.id) as project_count,
                COUNT(DISTINCT c.id) as client_count,
                s.plan_id,
                sp.name as plan_name,
                s.status as subscription_status
            FROM users u
            LEFT JOIN projects p ON p.user_id = u.id
            LEFT JOIN clients c ON c.owner_id = u.id
            LEFT JOIN subscriptions s ON s.user_id = u.id AND s.status IN ('active', 'trialing')
            LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
            WHERE u.id = $1
            GROUP BY u.id, s.plan_id, sp.name, s.status
        `, [id]);
        
        res.json({
            success: true,
            user: {
                ...user,
                ...additionalData.rows[0]
            }
        });
        
    } catch (error) {
        logger.error('Get user error:', error);
        res.status(500).json({
            error: 'Failed to retrieve user',
            message: 'Could not load user details'
        });
    }
});

// PUT /api/users/:id (admin only)
router.put('/:id', validateUUID('id'), authorize('admin', 'superadmin'), 
    invalidateCache(['users:*']), async (req, res) => {
    try {
        const { id } = req.params;
        const updates = req.body;
        
        // Check if user exists
        const existingUser = await db.findUserById(id);
        
        if (!existingUser) {
            return res.status(404).json({
                error: 'User not found',
                message: 'The requested user does not exist'
            });
        }
        
        // Don't allow changing superadmin role unless requester is superadmin
        if (existingUser.role === 'superadmin' && req.user.role !== 'superadmin') {
            return res.status(403).json({
                error: 'Permission denied',
                message: 'Only superadmins can modify superadmin accounts'
            });
        }
        
        // Update user
        const user = await db.updateUser(id, updates);
        
        logger.info(`User ${id} updated by admin ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'User updated successfully',
            user
        });
        
    } catch (error) {
        logger.error('Update user error:', error);
        res.status(500).json({
            error: 'Failed to update user',
            message: 'Could not update user'
        });
    }
});

// DELETE /api/users/:id (admin only)
router.delete('/:id', validateUUID('id'), authorize('superadmin'), 
    invalidateCache(['users:*']), async (req, res) => {
    try {
        const { id } = req.params;
        
        // Check if user exists
        const user = await db.findUserById(id);
        
        if (!user) {
            return res.status(404).json({
                error: 'User not found',
                message: 'The requested user does not exist'
            });
        }
        
        // Don't allow deleting superadmin accounts
        if (user.role === 'superadmin') {
            return res.status(403).json({
                error: 'Cannot delete',
                message: 'Superadmin accounts cannot be deleted'
            });
        }
        
        // Delete user (cascades to related records)
        await query('DELETE FROM users WHERE id = $1', [id]);
        
        logger.info(`User ${id} deleted by admin ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'User deleted successfully'
        });
        
    } catch (error) {
        logger.error('Delete user error:', error);
        res.status(500).json({
            error: 'Failed to delete user',
            message: 'Could not delete user'
        });
    }
});

module.exports = router;
