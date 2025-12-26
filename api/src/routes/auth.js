// Authentication Routes
// Complete implementation with registration, login, password reset, email verification

const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { body, validationResult } = require("express-validator");
const { db, query } = require("../config/database");
const {
    generateToken,
    generateRefreshToken,
    verifyToken,
    authenticate,
    authorize,
} = require("../middleware/auth");
const { sendEmail } = require("../services/emailService");
const { logger } = require("../utils/logger");

const router = express.Router();

// Input validation rules
const validationRules = {
    register: [
        body("email")
            .isEmail()
            .normalizeEmail()
            .withMessage("Valid email required"),
        body("password")
            .isLength({ min: 8 })
            .withMessage("Password must be at least 8 characters")
            .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
            .withMessage(
                "Password must contain uppercase, lowercase, and number",
            ),
        body("first_name")
            .trim()
            .isLength({ min: 1 })
            .withMessage("First name required"),
        body("last_name")
            .trim()
            .isLength({ min: 1 })
            .withMessage("Last name required"),
    ],
    login: [
        body("email")
            .isEmail()
            .normalizeEmail()
            .withMessage("Valid email required"),
        body("password").notEmpty().withMessage("Password required"),
    ],
    forgotPassword: [
        body("email")
            .isEmail()
            .normalizeEmail()
            .withMessage("Valid email required"),
    ],
    resetPassword: [
        body("token").notEmpty().withMessage("Reset token required"),
        body("password")
            .isLength({ min: 8 })
            .withMessage("Password must be at least 8 characters")
            .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
            .withMessage(
                "Password must contain uppercase, lowercase, and number",
            ),
    ],
};

// Helper to handle validation errors
function handleValidation(req, res, next) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            error: "Validation failed",
            errors: errors.array(),
        });
    }
    next();
}

// POST /api/auth/register
router.post(
    "/register",
    validationRules.register,
    handleValidation,
    async (req, res) => {
        try {
            const { email, password, first_name, last_name, company, phone,
                    _hp, _flt, _st, _recaptcha } = req.body;

            // Anti-bot protection checks
            const { detectBot, getBotErrorMessage, verifyRecaptcha } = require('../utils/antiBotProtection');
            const botCheck = detectBot({
                email,
                honeypot: _hp,
                formLoadTime: _flt,
                submitTime: _st
            });

            if (botCheck.isBot) {
                logger.warn(`Registration blocked - bot detected: ${botCheck.reason}`, { email, ip: req.ip });
                return res.status(400).json({
                    error: "Registration failed",
                    message: getBotErrorMessage(botCheck.reason)
                });
            }

            // Verify reCAPTCHA if configured
            const recaptchaResult = await verifyRecaptcha(_recaptcha, req.ip);
            if (!recaptchaResult.success) {
                logger.warn(`Registration blocked - reCAPTCHA failed`, { email, ip: req.ip, error: recaptchaResult.error });
                return res.status(400).json({
                    error: "Verification failed",
                    message: "Please complete the security verification and try again."
                });
            }

            // Check if registration is enabled
            const registrationEnabled = await db.getSetting(
                "registration_enabled",
            );
            if (registrationEnabled === false) {
                return res.status(403).json({
                    error: "Registration disabled",
                    message: "New registrations are currently disabled",
                });
            }

            // Check if user already exists
            const existingUser = await db.findUserByEmail(email);
            if (existingUser) {
                return res.status(409).json({
                    error: "User exists",
                    message: "An account with this email already exists",
                });
            }

            // Hash password
            const salt = await bcrypt.genSalt(
                parseInt(process.env.BCRYPT_ROUNDS) || 10,
            );
            const password_hash = await bcrypt.hash(password, salt);

            // Generate email verification token
            const email_verification_token = crypto
                .randomBytes(32)
                .toString("hex");

            // Create user
            const user = await db.createUser({
                email: email.toLowerCase(),
                password_hash,
                first_name,
                last_name,
                company,
                phone,
                email_verification_token,
                status: "pending",
            });

            // Send verification email
            const verificationUrl = `${process.env.APP_URL}/verify-email.html?token=${email_verification_token}`;

            await sendEmail({
                to: user.email,
                subject: "Welcome to Prompt Machine - Verify Your Email",
                template: "welcome",
                data: {
                    firstName: user.first_name,
                    verificationUrl,
                    siteUrl: process.env.APP_URL,
                },
            });

            // Generate tokens
            const token = generateToken(user);
            const refreshToken = generateRefreshToken(user);

            // Log registration
            logger.info(`New user registered: ${user.email}`);

            // Track analytics event
            await db.trackEvent({
                user_id: user.id,
                event_type: "user_registered",
                event_category: "auth",
                event_action: "register",
                metadata: { source: "web" },
            });

            res.status(201).json({
                success: true,
                message:
                    "Registration successful. Please check your email to verify your account.",
                user: {
                    id: user.id,
                    email: user.email,
                    first_name: user.first_name,
                    last_name: user.last_name,
                    role: user.role,
                    status: user.status,
                },
                token,
                refreshToken,
            });
        } catch (error) {
            logger.error("Registration error:", error);
            res.status(500).json({
                error: "Registration failed",
                message: "Could not create user account",
            });
        }
    },
);

// POST /api/auth/login
router.post(
    "/login",
    validationRules.login,
    handleValidation,
    async (req, res) => {
        try {
            const { email, password, remember_me } = req.body;
            
            logger.info(`Login attempt for email: ${email}`);
            logger.info(`Password received length: ${password ? password.length : 'null'}, actual: '${password}'`);

            // Find user
            const user = await db.findUserByEmail(email);

            if (!user) {
                logger.warn(`Login failed - user not found: ${email}`);
                return res.status(401).json({
                    error: "Invalid credentials",
                    message: "Email or password is incorrect",
                });
            }
            
            logger.info(`User found: ${user.email}, verifying credentials...`);

            // Check password
            const validPassword = await bcrypt.compare(
                password,
                user.password_hash,
            );

            if (!validPassword) {
                // Track failed login attempt
                await db.trackEvent({
                    user_id: user.id,
                    event_type: "login_failed",
                    event_category: "auth",
                    event_action: "login",
                    metadata: { reason: "invalid_password" },
                });

                logger.warn(`Login failed - invalid password for: ${email}`);
                return res.status(401).json({
                    error: "Invalid credentials",
                    message: "Email or password is incorrect",
                });
            }

            // Check account status
            if (user.status === "suspended") {
                return res.status(403).json({
                    error: "Account suspended",
                    message:
                        "Your account has been suspended. Please contact support.",
                });
            }

            if (user.status === "inactive") {
                return res.status(403).json({
                    error: "Account inactive",
                    message:
                        "Your account is inactive. Please contact support.",
                });
            }

            // Check email verification
            const emailVerificationRequired = await db.getSetting(
                "email_verification_required",
            );
            if (emailVerificationRequired && !user.email_verified) {
                return res.status(403).json({
                    error: "Email not verified",
                    message:
                        "Please verify your email address before logging in.",
                    email_verification_required: true,
                });
            }

            // Update last login
            await db.updateUser(user.id, {
                last_login: new Date(),
                status: user.status === "pending" ? "active" : user.status,
            });

            // Generate tokens
            const token = generateToken(user);
            const refreshToken = generateRefreshToken(user);

            // Get user's subscription
            const subscription = await db.findActiveSubscription(user.id);

            // Track login event
            await db.trackEvent({
                user_id: user.id,
                event_type: "user_login",
                event_category: "auth",
                event_action: "login",
                metadata: {
                    remember_me: remember_me || false,
                    has_2fa: user.two_factor_enabled,
                },
            });

            logger.info(`User logged in: ${user.email}`);

            res.json({
                success: true,
                message: "Login successful",
                user: {
                    id: user.id,
                    email: user.email,
                    first_name: user.first_name,
                    last_name: user.last_name,
                    role: user.role,
                    status: user.status === "pending" ? "active" : user.status,
                    email_verified: user.email_verified,
                    two_factor_enabled: user.two_factor_enabled,
                    avatar_url: user.avatar_url,
                    company: user.company,
                },
                subscription: subscription
                    ? {
                          plan: subscription.name,
                          status: subscription.status,
                          expires_at: subscription.current_period_end,
                      }
                    : null,
                token,
                refreshToken,
                require_2fa: user.two_factor_enabled,
            });
        } catch (error) {
            logger.error("Login error:", error);
            res.status(500).json({
                error: "Login failed",
                message: "An error occurred during login",
            });
        }
    },
);

// POST /api/auth/logout
router.post("/logout", authenticate, async (req, res) => {
    try {
        // Track logout event
        await db.trackEvent({
            user_id: req.user.id,
            event_type: "user_logout",
            event_category: "auth",
            event_action: "logout",
        });

        logger.info(`User logged out: ${req.user.email}`);

        res.json({
            success: true,
            message: "Logged out successfully",
        });
    } catch (error) {
        logger.error("Logout error:", error);
        res.status(500).json({
            error: "Logout failed",
            message: "An error occurred during logout",
        });
    }
});

// POST /api/auth/refresh
router.post("/refresh", async (req, res) => {
    try {
        const { refreshToken } = req.body;

        if (!refreshToken) {
            return res.status(400).json({
                error: "Token required",
                message: "Refresh token is required",
            });
        }

        // Verify refresh token
        const decoded = verifyToken(refreshToken);

        if (decoded.type !== "refresh") {
            return res.status(401).json({
                error: "Invalid token",
                message: "Invalid refresh token",
            });
        }

        // Get user
        const user = await db.findUserById(decoded.id);

        if (!user || user.status !== "active") {
            return res.status(401).json({
                error: "User not found",
                message: "User not found or inactive",
            });
        }

        // Generate new tokens
        const newToken = generateToken(user);
        const newRefreshToken = generateRefreshToken(user);

        res.json({
            success: true,
            token: newToken,
            refreshToken: newRefreshToken,
        });
    } catch (error) {
        logger.error("Token refresh error:", error);
        res.status(401).json({
            error: "Token refresh failed",
            message: "Could not refresh token",
        });
    }
});

// POST /api/auth/forgot-password
router.post(
    "/forgot-password",
    validationRules.forgotPassword,
    handleValidation,
    async (req, res) => {
        try {
            const { email } = req.body;

            // Find user
            const user = await db.findUserByEmail(email);

            // Always return success to prevent email enumeration
            if (!user) {
                return res.json({
                    success: true,
                    message:
                        "If an account exists with that email, a password reset link has been sent.",
                });
            }

            // Generate reset token
            const resetToken = crypto.randomBytes(32).toString("hex");
            const resetExpires = new Date(Date.now() + 3600000); // 1 hour

            // Save reset token
            await db.updateUser(user.id, {
                password_reset_token: resetToken,
                password_reset_expires: resetExpires,
            });

            // Send reset email
            const resetUrl = `${process.env.APP_URL}/reset-password/${resetToken}`;

            await sendEmail({
                to: user.email,
                subject: "Reset Your Prompt Machine Password",
                template: "password_reset",
                data: {
                    firstName: user.first_name,
                    resetUrl,
                    siteUrl: process.env.APP_URL,
                },
            });

            // Track event
            await db.trackEvent({
                user_id: user.id,
                event_type: "password_reset_requested",
                event_category: "auth",
                event_action: "forgot_password",
            });

            logger.info(`Password reset requested for: ${user.email}`);

            res.json({
                success: true,
                message:
                    "If an account exists with that email, a password reset link has been sent.",
            });
        } catch (error) {
            logger.error("Forgot password error:", error);
            res.status(500).json({
                error: "Request failed",
                message: "Could not process password reset request",
            });
        }
    },
);

// POST /api/auth/reset-password
router.post(
    "/reset-password",
    validationRules.resetPassword,
    handleValidation,
    async (req, res) => {
        try {
            const { token, password } = req.body;

            // Find user by reset token
            const result = await query(
                "SELECT * FROM users WHERE password_reset_token = $1 AND password_reset_expires > NOW()",
                [token],
            );

            if (result.rows.length === 0) {
                return res.status(400).json({
                    error: "Invalid token",
                    message: "Password reset token is invalid or has expired",
                });
            }

            const user = result.rows[0];

            // Hash new password
            const salt = await bcrypt.genSalt(
                parseInt(process.env.BCRYPT_ROUNDS) || 10,
            );
            const password_hash = await bcrypt.hash(password, salt);

            // Update password and clear reset token
            await db.updateUser(user.id, {
                password_hash,
                password_reset_token: null,
                password_reset_expires: null,
            });

            // Send confirmation email
            await sendEmail({
                to: user.email,
                subject: "Your Password Has Been Reset",
                html: `<p>Hi ${user.first_name},</p><p>Your password has been successfully reset. If you didn't make this change, please contact support immediately.</p>`,
                text: `Hi ${user.first_name}, Your password has been successfully reset. If you didn't make this change, please contact support immediately.`,
            });

            // Track event
            await db.trackEvent({
                user_id: user.id,
                event_type: "password_reset_completed",
                event_category: "auth",
                event_action: "reset_password",
            });

            logger.info(`Password reset completed for: ${user.email}`);

            res.json({
                success: true,
                message: "Password has been reset successfully",
            });
        } catch (error) {
            logger.error("Reset password error:", error);
            res.status(500).json({
                error: "Reset failed",
                message: "Could not reset password",
            });
        }
    },
);

// GET /api/auth/verify-email/:token
router.get("/verify-email/:token", async (req, res) => {
    try {
        const { token } = req.params;

        // Find user by verification token
        const result = await query(
            "SELECT * FROM users WHERE email_verification_token = $1",
            [token],
        );

        if (result.rows.length === 0) {
            return res.status(400).json({
                error: "Invalid token",
                message: "Email verification token is invalid",
            });
        }

        const user = result.rows[0];

        // Update user
        await db.updateUser(user.id, {
            email_verified: true,
            email_verification_token: null,
            status: user.status === "pending" ? "active" : user.status,
        });

        // Send welcome email
        await sendEmail({
            to: user.email,
            subject: "Email Verified - Welcome to Prompt Machine!",
            html: `<p>Hi ${user.first_name},</p><p>Your email has been verified successfully. You can now log in and start creating AI tools!</p>`,
            text: `Hi ${user.first_name}, Your email has been verified successfully. You can now log in and start creating AI tools!`,
        });

        // Track event
        await db.trackEvent({
            user_id: user.id,
            event_type: "email_verified",
            event_category: "auth",
            event_action: "verify_email",
        });

        logger.info(`Email verified for: ${user.email}`);

        res.json({
            success: true,
            message: "Email verified successfully",
        });
    } catch (error) {
        logger.error("Email verification error:", error);
        res.status(500).json({
            error: "Verification failed",
            message: "Could not verify email",
        });
    }
});

// GET /api/auth/me
router.get("/me", authenticate, async (req, res) => {
    try {
        const user = await db.findUserById(req.user.id);
        const subscription = await db.findActiveSubscription(req.user.id);

        res.json({
            user: {
                id: user.id,
                email: user.email,
                first_name: user.first_name,
                last_name: user.last_name,
                role: user.role,
                status: user.status,
                email_verified: user.email_verified,
                two_factor_enabled: user.two_factor_enabled,
                avatar_url: user.avatar_url,
                company: user.company,
                phone: user.phone,
                timezone: user.timezone,
                language: user.language,
                created_at: user.created_at,
                last_login: user.last_login,
            },
            subscription: subscription
                ? {
                      plan: subscription.name,
                      status: subscription.status,
                      billing_cycle: subscription.billing_cycle,
                      current_period_start: subscription.current_period_start,
                      current_period_end: subscription.current_period_end,
                      cancel_at: subscription.cancel_at,
                  }
                : null,
        });
    } catch (error) {
        logger.error("Get user error:", error);
        res.status(500).json({
            error: "Failed to get user",
            message: "Could not retrieve user information",
        });
    }
});

// POST /api/auth/resend-verification
router.post("/resend-verification", authenticate, async (req, res) => {
    try {
        const user = await db.findUserById(req.user.id);

        if (user.email_verified) {
            return res.json({
                success: true,
                message: "Email is already verified",
            });
        }

        // Generate new verification token
        const email_verification_token = crypto.randomBytes(32).toString("hex");

        // Update user
        await db.updateUser(user.id, { email_verification_token });

        // Send verification email
        const verificationUrl = `${process.env.APP_URL}/verify-email.html?token=${email_verification_token}`;

        await sendEmail({
            to: user.email,
            subject: "Verify Your Email - Prompt Machine",
            template: "email_verification",
            data: {
                firstName: user.first_name,
                verificationUrl,
                siteUrl: process.env.APP_URL,
            },
        });

        res.json({
            success: true,
            message: "Verification email sent",
        });
    } catch (error) {
        logger.error("Resend verification error:", error);
        res.status(500).json({
            error: "Failed to resend",
            message: "Could not send verification email",
        });
    }
});

// POST /api/auth/admin/resend-verification - Admin endpoint to resend verification to any user
router.post("/admin/resend-verification", authenticate, authorize('admin', 'superadmin', 'client'), async (req, res) => {
    try {
        const { user_id, email } = req.body;

        // Find user by ID or email
        let user;
        if (user_id) {
            user = await db.findUserById(user_id);
        } else if (email) {
            user = await db.findUserByEmail(email);
        } else {
            return res.status(400).json({
                success: false,
                error: "Missing parameter",
                message: "Please provide user_id or email"
            });
        }

        if (!user) {
            return res.status(404).json({
                success: false,
                error: "User not found",
                message: "No user found with that ID or email"
            });
        }

        if (user.email_verified) {
            return res.json({
                success: true,
                message: `User ${user.email} is already verified`,
                already_verified: true
            });
        }

        // Generate new verification token
        const email_verification_token = crypto.randomBytes(32).toString("hex");

        // Update user with new token
        await db.updateUser(user.id, { email_verification_token });

        // Send verification email
        const verificationUrl = `${process.env.APP_URL}/verify-email.html?token=${email_verification_token}`;

        await sendEmail({
            to: user.email,
            subject: "Verify Your Email - Prompt Machine",
            template: "email_verification",
            data: {
                firstName: user.first_name || 'User',
                verificationUrl,
                siteUrl: process.env.APP_URL,
            },
        });

        logger.info(`Verification email resent to ${user.email} by admin ${req.user.email}`);

        res.json({
            success: true,
            message: `Verification email sent to ${user.email}`,
            sent_to: user.email
        });
    } catch (error) {
        logger.error("Admin resend verification error:", error);
        res.status(500).json({
            success: false,
            error: "Failed to send verification email",
            message: error.message || "Could not send verification email"
        });
    }
});

// GET /api/auth/csrf-token
router.get("/csrf-token", (req, res) => {
    const { getCSRFToken } = require('../middleware/csrf');
    getCSRFToken(req, res);
});

// POST /api/auth/change-password
router.post("/change-password", authenticate, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const userId = req.user.id;

        // Validate input
        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'Current password and new password are required'
            });
        }

        if (newPassword.length < 8) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'New password must be at least 8 characters'
            });
        }

        // Get user from database
        const result = await query(
            'SELECT id, email, password_hash FROM users WHERE id = $1',
            [userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Not found',
                message: 'User not found'
            });
        }

        const user = result.rows[0];

        // Verify current password
        const isValidPassword = await bcrypt.compare(currentPassword, user.password_hash);
        if (!isValidPassword) {
            logger.warn(`Failed password change attempt for user: ${user.email}`);
            return res.status(401).json({
                success: false,
                error: 'Authentication error',
                message: 'Current password is incorrect'
            });
        }

        // Hash new password
        const newPasswordHash = await bcrypt.hash(newPassword, 10);

        // Update password
        await query(
            'UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [newPasswordHash, userId]
        );

        logger.info(`Password changed successfully for user: ${user.email}`);

        res.json({
            success: true,
            message: 'Password changed successfully'
        });

    } catch (error) {
        logger.error('Change password error:', error);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
            message: 'Failed to change password'
        });
    }
});

/**
 * GET /api/auth/tier-info
 * Get user's tier and feature access information
 */
router.get('/tier-info',
    authenticate,
    async (req, res) => {
        try {
            const tierService = require('../services/tierService');

            // Get tier info for InstaVibe module (can be made dynamic later)
            const moduleSlug = req.query.module || 'instavibe';
            const tierInfo = await tierService.getUserTierInfo(req.user.id, moduleSlug);

            res.json({
                success: true,
                tierInfo: {
                    tier: tierInfo.tier,
                    package: tierInfo.package?.package_name || 'Free',
                    packageSlug: tierInfo.package?.package_slug || 'free',
                    features: tierInfo.features
                }
            });

        } catch (error) {
            logger.error('Get tier info error:', error);
            res.status(500).json({
                success: false,
                error: 'Internal server error',
                message: 'Failed to get tier information'
            });
        }
    }
);

module.exports = router;
