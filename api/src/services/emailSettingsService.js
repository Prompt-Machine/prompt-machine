// Email Settings Service
// Handles encrypted storage and retrieval of email configuration from database
// NO .env file manipulation - all settings stored in system_settings table

const crypto = require('crypto');
const { query } = require('../config/database');
const { logger } = require('../utils/logger');

// Encryption key derived from JWT_SECRET (same pattern as ai-settings-unified.js)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || crypto.scryptSync(
    process.env.JWT_SECRET || 'default-secret',
    'email-settings-salt',
    32
);

// Email settings keys with their types and encryption requirements
const EMAIL_SETTINGS_SCHEMA = {
    smtp_host: { type: 'string', encrypted: false, default: '' },
    smtp_port: { type: 'integer', encrypted: false, default: 587 },
    smtp_secure: { type: 'boolean', encrypted: false, default: false },
    smtp_user: { type: 'string', encrypted: false, default: '' },
    smtp_password: { type: 'string', encrypted: true, default: '' },
    smtp_password_iv: { type: 'string', encrypted: false, default: '' },
    smtp_password_tag: { type: 'string', encrypted: false, default: '' },
    email_from_name: { type: 'string', encrypted: false, default: '' },
    email_from_address: { type: 'string', encrypted: false, default: '' },
    email_enabled: { type: 'boolean', encrypted: false, default: false },
    email_verification_required: { type: 'boolean', encrypted: false, default: false }
};

/**
 * Encrypt sensitive data using AES-256-GCM
 * @param {string} plaintext - The text to encrypt
 * @returns {object} - { encrypted, iv, tag }
 */
function encryptValue(plaintext) {
    if (!plaintext) return { encrypted: null, iv: null, tag: null };

    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);

    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const tag = cipher.getAuthTag();

    return {
        encrypted,
        iv: iv.toString('hex'),
        tag: tag.toString('hex')
    };
}

/**
 * Decrypt sensitive data
 * @param {string} encrypted - The encrypted hex string
 * @param {string} iv - The initialization vector (hex)
 * @param {string} tag - The auth tag (hex)
 * @returns {string|null} - Decrypted value or null
 */
function decryptValue(encrypted, iv, tag) {
    if (!encrypted || !iv || !tag) return null;

    try {
        const decipher = crypto.createDecipheriv(
            'aes-256-gcm',
            ENCRYPTION_KEY,
            Buffer.from(iv, 'hex')
        );

        decipher.setAuthTag(Buffer.from(tag, 'hex'));

        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');

        return decrypted;
    } catch (error) {
        logger.error('Failed to decrypt email setting:', error);
        return null;
    }
}

/**
 * Get a single email setting from the database
 * @param {string} key - The setting key
 * @returns {*} - The setting value
 */
async function getEmailSetting(key) {
    try {
        const result = await query(
            `SELECT value, type FROM system_settings WHERE key = $1`,
            [key]
        );

        if (result.rows.length === 0) {
            const schema = EMAIL_SETTINGS_SCHEMA[key];
            return schema ? schema.default : null;
        }

        const { value, type } = result.rows[0];

        // Parse based on type
        switch (type) {
            case 'integer':
                return parseInt(value) || 0;
            case 'boolean':
                return value === 'true' || value === true;
            default:
                return value;
        }
    } catch (error) {
        logger.error(`Failed to get email setting ${key}:`, error);
        const schema = EMAIL_SETTINGS_SCHEMA[key];
        return schema ? schema.default : null;
    }
}

/**
 * Set a single email setting in the database
 * @param {string} key - The setting key
 * @param {*} value - The value to store
 * @param {string} type - The type (string, boolean, integer)
 */
async function setEmailSetting(key, value, type = 'string') {
    try {
        const stringValue = String(value);

        await query(`
            INSERT INTO system_settings (key, value, type, category, description, is_public)
            VALUES ($1, $2, $3, 'email', $4, false)
            ON CONFLICT (key)
            DO UPDATE SET value = $2, type = $3, updated_at = CURRENT_TIMESTAMP
        `, [key, stringValue, type, `Email setting: ${key}`]);

        return true;
    } catch (error) {
        logger.error(`Failed to set email setting ${key}:`, error);
        throw error;
    }
}

/**
 * Get all email settings from the database
 * Returns settings with password masked for display
 * @returns {object} - All email settings
 */
async function getAllEmailSettings() {
    try {
        const settings = {};

        // Get all email-related settings
        for (const key of Object.keys(EMAIL_SETTINGS_SCHEMA)) {
            settings[key] = await getEmailSetting(key);
        }

        // Handle encrypted password - check if we have stored credentials
        const hasPassword = settings.smtp_password &&
                           settings.smtp_password_iv &&
                           settings.smtp_password_tag;

        // Don't expose encrypted password data
        delete settings.smtp_password;
        delete settings.smtp_password_iv;
        delete settings.smtp_password_tag;

        // Add a flag indicating if password is set
        settings.smtp_password_set = hasPassword;

        // Fallback to env vars if database settings are empty (migration support)
        if (!settings.smtp_host && process.env.SMTP_HOST) {
            settings.smtp_host = process.env.SMTP_HOST;
        }
        if (!settings.smtp_port && process.env.SMTP_PORT) {
            settings.smtp_port = parseInt(process.env.SMTP_PORT) || 587;
        }
        if (!settings.smtp_user && process.env.SMTP_USER) {
            settings.smtp_user = process.env.SMTP_USER;
        }
        if (!settings.email_from_name && process.env.EMAIL_FROM_NAME) {
            settings.email_from_name = process.env.EMAIL_FROM_NAME;
        }
        if (!settings.email_from_address && (process.env.EMAIL_FROM_ADDRESS || process.env.EMAIL_FROM)) {
            settings.email_from_address = process.env.EMAIL_FROM_ADDRESS || process.env.EMAIL_FROM;
        }
        if (settings.smtp_secure === false && process.env.SMTP_SECURE === 'true') {
            settings.smtp_secure = true;
        }

        return settings;
    } catch (error) {
        logger.error('Failed to get all email settings:', error);
        throw error;
    }
}

/**
 * Save all email settings to the database
 * Encrypts the SMTP password before storage
 * @param {object} settings - The settings to save
 * @returns {boolean} - Success status
 */
async function saveEmailSettings(settings) {
    try {
        const {
            email_enabled,
            email_verification_required,
            smtp_host,
            smtp_port,
            smtp_secure,
            smtp_user,
            smtp_password, // Plain text password from form
            email_from_name,
            email_from_address
        } = settings;

        logger.info('saveEmailSettings called with:', JSON.stringify({
            email_enabled,
            email_verification_required,
            smtp_host,
            smtp_port,
            smtp_secure,
            smtp_user,
            has_password: !!smtp_password,
            email_from_name,
            email_from_address
        }, null, 2));

        // Save non-encrypted settings
        await setEmailSetting('email_enabled', email_enabled, 'boolean');
        await setEmailSetting('email_verification_required', email_verification_required, 'boolean');
        await setEmailSetting('smtp_host', smtp_host || '', 'string');
        await setEmailSetting('smtp_port', smtp_port || 587, 'integer');
        await setEmailSetting('smtp_secure', smtp_secure || false, 'boolean');
        await setEmailSetting('smtp_user', smtp_user || '', 'string');
        await setEmailSetting('email_from_name', email_from_name || '', 'string');
        await setEmailSetting('email_from_address', email_from_address || '', 'string');

        // Only update password if a new one was provided
        if (smtp_password && smtp_password.trim() !== '') {
            const { encrypted, iv, tag } = encryptValue(smtp_password);
            await setEmailSetting('smtp_password', encrypted, 'string');
            await setEmailSetting('smtp_password_iv', iv, 'string');
            await setEmailSetting('smtp_password_tag', tag, 'string');

            logger.info('SMTP password encrypted and stored in database');
        }

        logger.info('Email settings saved to database successfully');
        return true;
    } catch (error) {
        logger.error('Failed to save email settings:', error);
        throw error;
    }
}

/**
 * Get SMTP configuration for nodemailer
 * Returns decrypted password for actual email sending
 * @returns {object} - SMTP config ready for nodemailer
 */
async function getSmtpConfig() {
    try {
        const settings = {};

        // Get all settings
        for (const key of Object.keys(EMAIL_SETTINGS_SCHEMA)) {
            settings[key] = await getEmailSetting(key);
        }

        // Decrypt the password if stored
        let password = null;
        if (settings.smtp_password && settings.smtp_password_iv && settings.smtp_password_tag) {
            password = decryptValue(
                settings.smtp_password,
                settings.smtp_password_iv,
                settings.smtp_password_tag
            );
        }

        // Fallback to env vars if database is empty
        const host = settings.smtp_host || process.env.SMTP_HOST || '';
        const port = settings.smtp_port || parseInt(process.env.SMTP_PORT) || 587;
        const secure = settings.smtp_secure || process.env.SMTP_SECURE === 'true';
        const user = settings.smtp_user || process.env.SMTP_USER || '';
        const pass = password || process.env.SMTP_PASS || process.env.SMTP_PASSWORD || '';
        const fromName = settings.email_from_name || process.env.EMAIL_FROM_NAME || 'Prompt Machine';
        const fromAddress = settings.email_from_address || process.env.EMAIL_FROM_ADDRESS || process.env.EMAIL_FROM || '';
        const enabled = settings.email_enabled;

        return {
            enabled,
            host,
            port,
            secure,
            user,
            pass,
            fromName,
            fromAddress,
            // Flag to indicate if we have valid credentials
            hasCredentials: !!(host && user && pass)
        };
    } catch (error) {
        logger.error('Failed to get SMTP config:', error);

        // Fallback to environment variables
        return {
            enabled: process.env.EMAIL_ENABLED === 'true',
            host: process.env.SMTP_HOST || '',
            port: parseInt(process.env.SMTP_PORT) || 587,
            secure: process.env.SMTP_SECURE === 'true',
            user: process.env.SMTP_USER || '',
            pass: process.env.SMTP_PASS || process.env.SMTP_PASSWORD || '',
            fromName: process.env.EMAIL_FROM_NAME || 'Prompt Machine',
            fromAddress: process.env.EMAIL_FROM_ADDRESS || process.env.EMAIL_FROM || '',
            hasCredentials: !!(process.env.SMTP_HOST && process.env.SMTP_USER && (process.env.SMTP_PASS || process.env.SMTP_PASSWORD))
        };
    }
}

/**
 * Check if email verification is required
 * @returns {boolean}
 */
async function isEmailVerificationRequired() {
    try {
        return await getEmailSetting('email_verification_required');
    } catch (error) {
        logger.error('Failed to check email verification setting:', error);
        return false;
    }
}

/**
 * Check if email is enabled
 * @returns {boolean}
 */
async function isEmailEnabled() {
    try {
        const enabled = await getEmailSetting('email_enabled');
        const config = await getSmtpConfig();
        return enabled && config.hasCredentials;
    } catch (error) {
        logger.error('Failed to check email enabled setting:', error);
        return false;
    }
}

module.exports = {
    getAllEmailSettings,
    saveEmailSettings,
    getSmtpConfig,
    getEmailSetting,
    setEmailSetting,
    isEmailVerificationRequired,
    isEmailEnabled,
    encryptValue,
    decryptValue
};
