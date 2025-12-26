// Settings Routes
// Handles system settings (admin only)

const express = require('express');
const { db, query } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { cacheMiddleware } = require('../config/redis');
const { logger } = require('../utils/logger');
const domainSettings = require('../services/domainSettings');
const emailSettingsService = require('../services/emailSettingsService');

const router = express.Router();

// PUBLIC endpoint for frontend to get domain configuration
// This must be BEFORE the authorize middleware
router.get('/public', cacheMiddleware('settings:public', 600), async (req, res) => {
    try {
        const settings = await domainSettings.getPublicSettings();

        // Add reCAPTCHA public settings from database (site key only - never expose secret key!)
        const securitySettings = require('../services/securitySettingsService');
        const recaptchaPublic = await securitySettings.getPublicSecuritySettings();
        settings.recaptcha_enabled = recaptchaPublic.recaptcha_enabled;
        settings.recaptcha_site_key = recaptchaPublic.recaptcha_site_key;
        settings.recaptcha_version = recaptchaPublic.recaptcha_version;

        res.json({
            success: true,
            settings
        });

    } catch (error) {
        logger.error('Get public settings error:', error);
        res.status(500).json({
            error: 'Failed to load public settings',
            message: 'Could not retrieve public settings'
        });
    }
});

// All other settings routes require authentication AND admin access
router.use(authenticate);
router.use(authorize('admin', 'superadmin'));

// GET /api/settings
router.get('/', async (req, res) => {
    try {
        const settings = await db.getAllSettings();
        
        res.json({
            success: true,
            settings
        });
        
    } catch (error) {
        logger.error('Get settings error:', error);
        res.status(500).json({
            error: 'Failed to load settings',
            message: 'Could not retrieve system settings'
        });
    }
});

// GET /api/settings/domains - Get all domain settings
router.get('/domains', async (req, res) => {
    try {
        const settings = await domainSettings.getAllDomainSettings();

        res.json({
            success: true,
            settings
        });

    } catch (error) {
        logger.error('Get domain settings error:', error);
        res.status(500).json({
            error: 'Failed to load domain settings',
            message: 'Could not retrieve domain settings'
        });
    }
});

// PUT /api/settings/:key
// NOTE: This generic route MUST exclude keys that have dedicated routes (like 'email')
// Otherwise it will catch those requests before they reach their specific handlers
router.put('/:key', async (req, res, next) => {
    try {
        const { key } = req.params;
        const { value, type = 'string' } = req.body;

        // Skip keys that have dedicated routes - pass to next handler
        // 'email' and 'security' have their own routes defined later
        if (key === 'email' || key === 'security') {
            return next('route');
        }

        // Use domainSettings service for domain-related settings
        if (key.includes('domain') || key === 'use_ssl' || key === 'tool_base_url_protocol' || key === 'tool_wildcard_domain') {
            await domainSettings.updateSetting(key, value);

            logger.info(`Domain setting ${key} updated to ${value} by admin ${req.user.email}`);

            res.json({
                success: true,
                message: 'Setting updated successfully',
                setting: { key, value, type }
            });
        } else {
            // Use regular db method for other settings
            const setting = await db.setSetting(key, value, type);

            logger.info(`Setting ${key} updated by admin ${req.user.email}`);

            res.json({
                success: true,
                setting
            });
        }

    } catch (error) {
        logger.error('Update setting error:', error);
        res.status(500).json({
            error: 'Failed to update setting',
            message: 'Could not update system setting'
        });
    }
});

// POST /api/settings/refresh-cache - Refresh domain settings cache
router.post('/refresh-cache', async (req, res) => {
    try {
        domainSettings.refreshCache();

        logger.info(`Domain settings cache refreshed by admin ${req.user.email}`);

        res.json({
            success: true,
            message: 'Settings cache refreshed successfully'
        });

    } catch (error) {
        logger.error('Refresh cache error:', error);
        res.status(500).json({
            error: 'Failed to refresh cache',
            message: 'Could not refresh settings cache'
        });
    }
});

// POST /api/settings/domains/refresh-cache - Refresh domain settings cache (alias)
router.post('/domains/refresh-cache', async (req, res) => {
    try {
        domainSettings.refreshCache();

        logger.info(`Domain settings cache refreshed by admin ${req.user.email}`);

        res.json({
            success: true,
            message: 'Domain settings cache refreshed successfully'
        });

    } catch (error) {
        logger.error('Refresh cache error:', error);
        res.status(500).json({
            error: 'Failed to refresh cache',
            message: 'Could not refresh domain settings cache'
        });
    }
});

// GET /api/settings/email - Get email configuration
// Now reads from database with encrypted password storage
router.get('/email', async (req, res) => {
    try {
        // Get email settings from database service (handles encryption/decryption)
        const emailSettings = await emailSettingsService.getAllEmailSettings();

        res.json({
            success: true,
            settings: emailSettings
        });

    } catch (error) {
        logger.error('Get email settings error:', error);
        res.status(500).json({
            error: 'Failed to load email settings',
            message: 'Could not retrieve email configuration'
        });
    }
});

// PUT /api/settings/email - Update email configuration
// COMPLETELY REWRITTEN: Now stores all settings in database with encrypted password
// NO MORE .env file manipulation - this was causing CSRF and permission issues
router.put('/email', async (req, res) => {
    try {
        const {
            email_enabled,
            email_verification_required,
            smtp_host,
            smtp_port,
            smtp_secure,
            smtp_user,
            smtp_password,
            email_from_name,
            email_from_address
        } = req.body;

        logger.info('PUT /settings/email - Received request body:', JSON.stringify(req.body, null, 2));

        // Save all settings to database using the new service
        // Password is encrypted before storage
        await emailSettingsService.saveEmailSettings({
            email_enabled: email_enabled === true || email_enabled === 'true',
            email_verification_required: email_verification_required === true || email_verification_required === 'true',
            smtp_host: smtp_host || '',
            smtp_port: parseInt(smtp_port) || 587,
            smtp_secure: smtp_secure === true || smtp_secure === 'true',
            smtp_user: smtp_user || '',
            smtp_password: smtp_password || '', // Will only update if non-empty
            email_from_name: email_from_name || '',
            email_from_address: email_from_address || ''
        });

        // Reinitialize email transporter with new settings
        try {
            const { reinitializeEmailTransport } = require('../services/emailService');
            if (typeof reinitializeEmailTransport === 'function') {
                await reinitializeEmailTransport();
                logger.info('Email transporter reinitialized with new settings');
            }
        } catch (reinitError) {
            logger.warn('Could not reinitialize email transporter:', reinitError.message);
            // Non-fatal - settings are saved, transporter will use new settings on next restart
        }

        logger.info(`Email settings updated by admin ${req.user.email} - stored in database`);

        res.json({
            success: true,
            message: 'Email settings saved successfully to database. Changes take effect immediately.'
        });

    } catch (error) {
        logger.error('Update email settings error:', error);
        res.status(500).json({
            error: 'Failed to update email settings',
            message: error.message || 'Could not save email configuration'
        });
    }
});

// POST /api/settings/email/test - Send test email with detailed feedback
router.post('/email/test', async (req, res) => {
    const steps = [];
    const addStep = (step, status, detail = null) => {
        const entry = { step, status, timestamp: new Date().toISOString() };
        if (detail) entry.detail = detail;
        steps.push(entry);
        logger.info(`Email test - ${step}: ${status}${detail ? ' - ' + detail : ''}`);
    };

    try {
        const { test_email } = req.body;
        const recipientEmail = test_email && test_email.trim() ? test_email.trim() : req.user.email;

        addStep('Validating recipient', 'success', recipientEmail);

        // Step 1: Load email settings from database
        addStep('Loading SMTP configuration', 'pending');
        const emailSettingsService = require('../services/emailSettingsService');
        const smtpConfig = await emailSettingsService.getSmtpConfig();

        if (!smtpConfig.host) {
            addStep('Loading SMTP configuration', 'failed', 'SMTP host not configured');
            return res.status(400).json({
                success: false,
                error: 'SMTP not configured',
                message: 'SMTP host is not configured. Please save your email settings first.',
                steps
            });
        }

        addStep('Loading SMTP configuration', 'success', `Host: ${smtpConfig.host}:${smtpConfig.port}`);

        // Step 2: Check credentials
        addStep('Checking credentials', 'pending');
        if (!smtpConfig.user || !smtpConfig.pass) {
            addStep('Checking credentials', 'failed', 'Missing username or password');
            return res.status(400).json({
                success: false,
                error: 'Missing credentials',
                message: 'SMTP username or password is not configured.',
                steps
            });
        }
        addStep('Checking credentials', 'success', `User: ${smtpConfig.user}`);

        // Step 3: Create transporter
        addStep('Creating SMTP connection', 'pending');
        const nodemailer = require('nodemailer');

        // Debug: log actual config values
        logger.info('SMTP Config from service:', {
            host: smtpConfig.host,
            port: smtpConfig.port,
            portType: typeof smtpConfig.port,
            secure: smtpConfig.secure,
            secureType: typeof smtpConfig.secure,
            user: smtpConfig.user
        });

        // For port 587, MUST use secure:false (STARTTLS)
        // For port 465, MUST use secure:true (direct SSL)
        const portNum = parseInt(smtpConfig.port) || 587;
        const useSecure = portNum === 465; // Only use direct SSL for port 465

        const transportConfig = {
            host: smtpConfig.host,
            port: portNum,
            secure: useSecure,
            auth: {
                user: smtpConfig.user,
                pass: smtpConfig.pass
            },
            tls: {
                rejectUnauthorized: false
            },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 10000
        };

        addStep('Creating SMTP connection', 'success', `Port: ${portNum}, Secure: ${useSecure} (${useSecure ? 'SSL/TLS' : 'STARTTLS'})`);

        const testTransporter = nodemailer.createTransport(transportConfig);

        // Step 4: Verify connection
        addStep('Verifying SMTP connection', 'pending');
        try {
            await testTransporter.verify();
            addStep('Verifying SMTP connection', 'success', 'Connection established');
        } catch (verifyError) {
            addStep('Verifying SMTP connection', 'failed', verifyError.message);
            return res.status(500).json({
                success: false,
                error: 'Connection failed',
                message: `Could not connect to SMTP server: ${verifyError.message}`,
                steps,
                errorDetail: {
                    code: verifyError.code,
                    command: verifyError.command,
                    response: verifyError.response
                }
            });
        }

        // Step 5: Send test email
        addStep('Sending test email', 'pending', `To: ${recipientEmail}`);
        const fromAddress = smtpConfig.fromAddress || smtpConfig.user;
        const fromName = smtpConfig.fromName || 'Prompt Machine';

        const mailOptions = {
            from: `"${fromName}" <${fromAddress}>`,
            to: recipientEmail,
            subject: 'Test Email from Prompt Machine',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2 style="color: #7c3aed;">✅ Email Configuration Test Successful</h2>
                    <p>Hi there,</p>
                    <p>This is a test email to verify your email server configuration is working correctly.</p>
                    <p><strong>If you're reading this, your SMTP settings are configured properly!</strong></p>
                    <hr style="border: 1px solid #e5e7eb; margin: 20px 0;">
                    <p style="color: #6b7280; font-size: 12px;">
                        <strong>Configuration Details:</strong><br>
                        SMTP Host: ${smtpConfig.host}<br>
                        Port: ${smtpConfig.port}<br>
                        Secure: ${transportConfig.secure ? 'Yes (SSL/TLS)' : 'No (STARTTLS)'}<br>
                        From: ${fromAddress}<br>
                        Sent at: ${new Date().toLocaleString()}
                    </p>
                </div>
            `,
            text: `Email Configuration Test Successful\n\nThis is a test email to verify your email server configuration is working correctly.\n\nIf you're reading this, your SMTP settings are configured properly!\n\nConfiguration Details:\nSMTP Host: ${smtpConfig.host}\nPort: ${smtpConfig.port}\nSecure: ${transportConfig.secure ? 'Yes' : 'No'}\nFrom: ${fromAddress}\nSent at: ${new Date().toLocaleString()}`
        };

        const info = await testTransporter.sendMail(mailOptions);
        addStep('Sending test email', 'success', `Message ID: ${info.messageId}`);

        // Step 6: Cleanup
        testTransporter.close();
        addStep('Cleanup', 'success', 'Connection closed');

        logger.info(`Test email sent successfully to ${recipientEmail}`);

        res.json({
            success: true,
            message: `Test email sent successfully to ${recipientEmail}`,
            steps,
            messageId: info.messageId,
            response: info.response
        });

    } catch (error) {
        logger.error('Send test email error:', error);
        addStep('Error', 'failed', error.message);

        res.status(500).json({
            success: false,
            error: 'Failed to send test email',
            message: error.message || 'Could not send test email. Please check your SMTP configuration.',
            steps,
            errorDetail: {
                code: error.code,
                command: error.command,
                response: error.response
            }
        });
    }
});

// ============================================
// Security Settings (Anti-Bot, reCAPTCHA, etc.)
// ============================================

// GET /api/settings/security - Get ALL security settings (superadmin only)
router.get('/security', authorize('superadmin'), async (req, res) => {
    try {
        const securitySettings = require('../services/securitySettingsService');
        const settings = await securitySettings.getAllSecuritySettings();

        res.json({
            success: true,
            settings
        });
    } catch (error) {
        logger.error('Get security settings error:', error);
        res.status(500).json({
            error: 'Failed to load security settings',
            message: error.message
        });
    }
});

// PUT /api/settings/security - Update ALL security settings (superadmin only)
router.put('/security', authorize('superadmin'), async (req, res) => {
    try {
        const securitySettings = require('../services/securitySettingsService');
        await securitySettings.saveAllSecuritySettings(req.body);

        logger.info(`Security settings updated by ${req.user.email}`);

        res.json({
            success: true,
            message: 'Security settings saved successfully'
        });
    } catch (error) {
        logger.error('Update security settings error:', error);
        res.status(500).json({
            error: 'Failed to save security settings',
            message: error.message
        });
    }
});

// PUT /api/settings/security/recaptcha - Update reCAPTCHA settings only (superadmin only)
router.put('/security/recaptcha', authorize('superadmin'), async (req, res) => {
    try {
        const { enabled, version, site_key, secret_key, v3_threshold } = req.body;
        const securitySettings = require('../services/securitySettingsService');

        await securitySettings.saveRecaptchaSettings({
            enabled: enabled === true || enabled === 'true',
            version: version || 'v2_invisible',
            siteKey: site_key || '',
            secretKey: secret_key || '',
            v3Threshold: v3_threshold !== undefined ? parseFloat(v3_threshold) : 0.5
        });

        logger.info(`reCAPTCHA settings updated by ${req.user.email}`);

        res.json({
            success: true,
            message: 'reCAPTCHA settings saved successfully'
        });
    } catch (error) {
        logger.error('Update reCAPTCHA settings error:', error);
        res.status(500).json({
            error: 'Failed to save reCAPTCHA settings',
            message: error.message
        });
    }
});

module.exports = router;
