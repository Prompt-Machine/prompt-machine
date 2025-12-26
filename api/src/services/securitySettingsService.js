// Security Settings Service
// Handles reCAPTCHA, honeypot, disposable email blocking, and other security settings
// All settings stored encrypted in database

const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const crypto = require('crypto');

// Encryption key from environment
const ENCRYPTION_KEY = process.env.SETTINGS_ENCRYPTION_KEY || process.env.JWT_SECRET || 'default-key-change-in-production';

// Ensure key is 32 bytes for AES-256
function getEncryptionKey() {
    return crypto.createHash('sha256').update(ENCRYPTION_KEY).digest();
}

// Encrypt a value
function encryptValue(text) {
    if (!text) return null;
    try {
        const iv = crypto.randomBytes(16);
        const cipher = crypto.createCipheriv('aes-256-cbc', getEncryptionKey(), iv);
        let encrypted = cipher.update(text, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        return iv.toString('hex') + ':' + encrypted;
    } catch (error) {
        logger.error('Encryption error:', error);
        return null;
    }
}

// Decrypt a value
function decryptValue(encryptedText) {
    if (!encryptedText) return null;
    try {
        const parts = encryptedText.split(':');
        if (parts.length !== 2) return null;
        const iv = Buffer.from(parts[0], 'hex');
        const encrypted = parts[1];
        const decipher = crypto.createDecipheriv('aes-256-cbc', getEncryptionKey(), iv);
        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch (error) {
        logger.error('Decryption error:', error);
        return null;
    }
}

// All security settings with their schema
const SECURITY_SETTINGS = {
    // General bot protection toggles
    security_honeypot_enabled: { type: 'boolean', encrypted: false, default: true },
    security_disposable_email_enabled: { type: 'boolean', encrypted: false, default: true },
    security_timing_validation_enabled: { type: 'boolean', encrypted: false, default: true },
    security_timing_min_seconds: { type: 'integer', encrypted: false, default: 2 },
    security_rate_limit_enabled: { type: 'boolean', encrypted: false, default: true },
    security_rate_limit_max: { type: 'integer', encrypted: false, default: 5 },
    security_rate_limit_window_minutes: { type: 'integer', encrypted: false, default: 60 },

    // reCAPTCHA settings
    recaptcha_enabled: { type: 'boolean', encrypted: false, default: false },
    recaptcha_version: { type: 'string', encrypted: false, default: 'v2_invisible' }, // v2_checkbox, v2_invisible, v3
    recaptcha_site_key: { type: 'string', encrypted: false, default: '' },
    recaptcha_secret_key: { type: 'string', encrypted: true, default: '' },
    recaptcha_v3_threshold: { type: 'float', encrypted: false, default: 0.5 } // For v3 score threshold
};

/**
 * Get a security setting from the database
 */
async function getSecuritySetting(key) {
    try {
        const result = await query(
            'SELECT value, type FROM system_settings WHERE key = $1',
            [key]
        );

        if (result.rows.length === 0) {
            const schema = SECURITY_SETTINGS[key];
            return schema ? schema.default : null;
        }

        const { value, type } = result.rows[0];
        const schema = SECURITY_SETTINGS[key];

        let finalValue = value;
        if (schema && schema.encrypted && value) {
            finalValue = decryptValue(value);
        }

        switch (type) {
            case 'boolean':
                return finalValue === 'true' || finalValue === true;
            case 'integer':
                return parseInt(finalValue) || 0;
            case 'float':
                return parseFloat(finalValue) || 0;
            default:
                return finalValue;
        }
    } catch (error) {
        logger.error(`Error getting security setting ${key}:`, error);
        const schema = SECURITY_SETTINGS[key];
        return schema ? schema.default : null;
    }
}

/**
 * Set a security setting in the database
 */
async function setSecuritySetting(key, value, type = 'string') {
    try {
        const schema = SECURITY_SETTINGS[key];
        let finalValue = value;

        if (schema && schema.encrypted && value) {
            finalValue = encryptValue(String(value));
        } else if (typeof value === 'boolean') {
            finalValue = value.toString();
        } else if (value !== null && value !== undefined) {
            finalValue = String(value);
        }

        // Determine if this setting should be public
        const isPublic = ['recaptcha_site_key', 'recaptcha_enabled', 'recaptcha_version'].includes(key);

        await query(`
            INSERT INTO system_settings (key, value, type, category, is_public, updated_at)
            VALUES ($1, $2, $3, 'security', $4, NOW())
            ON CONFLICT (key) DO UPDATE SET
                value = EXCLUDED.value,
                type = EXCLUDED.type,
                category = 'security',
                is_public = EXCLUDED.is_public,
                updated_at = NOW()
        `, [key, finalValue, type, isPublic]);

        return true;
    } catch (error) {
        logger.error(`Error setting security setting ${key}:`, error);
        throw error;
    }
}

/**
 * Get all security settings for the admin UI
 */
async function getAllSecuritySettings() {
    const settings = {
        // Bot protection features
        honeypot: {
            enabled: await getSecuritySetting('security_honeypot_enabled')
        },
        disposableEmail: {
            enabled: await getSecuritySetting('security_disposable_email_enabled')
        },
        timingValidation: {
            enabled: await getSecuritySetting('security_timing_validation_enabled'),
            minSeconds: await getSecuritySetting('security_timing_min_seconds')
        },
        rateLimit: {
            enabled: await getSecuritySetting('security_rate_limit_enabled'),
            maxAttempts: await getSecuritySetting('security_rate_limit_max'),
            windowMinutes: await getSecuritySetting('security_rate_limit_window_minutes')
        },
        // reCAPTCHA
        recaptcha: {
            enabled: await getSecuritySetting('recaptcha_enabled'),
            version: await getSecuritySetting('recaptcha_version'),
            siteKey: await getSecuritySetting('recaptcha_site_key'),
            hasSecretKey: !!(await getSecuritySetting('recaptcha_secret_key')),
            v3Threshold: await getSecuritySetting('recaptcha_v3_threshold')
        }
    };

    return settings;
}

/**
 * Save all security settings
 */
async function saveAllSecuritySettings(settings) {
    try {
        // Bot protection features
        if (settings.honeypot !== undefined) {
            await setSecuritySetting('security_honeypot_enabled', settings.honeypot.enabled, 'boolean');
        }

        if (settings.disposableEmail !== undefined) {
            await setSecuritySetting('security_disposable_email_enabled', settings.disposableEmail.enabled, 'boolean');
        }

        if (settings.timingValidation !== undefined) {
            await setSecuritySetting('security_timing_validation_enabled', settings.timingValidation.enabled, 'boolean');
            if (settings.timingValidation.minSeconds !== undefined) {
                await setSecuritySetting('security_timing_min_seconds', settings.timingValidation.minSeconds, 'integer');
            }
        }

        if (settings.rateLimit !== undefined) {
            await setSecuritySetting('security_rate_limit_enabled', settings.rateLimit.enabled, 'boolean');
            if (settings.rateLimit.maxAttempts !== undefined) {
                await setSecuritySetting('security_rate_limit_max', settings.rateLimit.maxAttempts, 'integer');
            }
            if (settings.rateLimit.windowMinutes !== undefined) {
                await setSecuritySetting('security_rate_limit_window_minutes', settings.rateLimit.windowMinutes, 'integer');
            }
        }

        // reCAPTCHA
        if (settings.recaptcha !== undefined) {
            await setSecuritySetting('recaptcha_enabled', settings.recaptcha.enabled, 'boolean');
            if (settings.recaptcha.version !== undefined) {
                await setSecuritySetting('recaptcha_version', settings.recaptcha.version, 'string');
            }
            if (settings.recaptcha.siteKey !== undefined) {
                await setSecuritySetting('recaptcha_site_key', settings.recaptcha.siteKey, 'string');
            }
            if (settings.recaptcha.secretKey && settings.recaptcha.secretKey.trim()) {
                await setSecuritySetting('recaptcha_secret_key', settings.recaptcha.secretKey, 'string');
            }
            if (settings.recaptcha.v3Threshold !== undefined) {
                await setSecuritySetting('recaptcha_v3_threshold', settings.recaptcha.v3Threshold, 'float');
            }
        }

        logger.info('Security settings saved successfully');
        return true;
    } catch (error) {
        logger.error('Error saving security settings:', error);
        throw error;
    }
}

/**
 * Get public security settings (safe to expose to frontend)
 */
async function getPublicSecuritySettings() {
    const enabled = await getSecuritySetting('recaptcha_enabled');
    const siteKey = await getSecuritySetting('recaptcha_site_key');
    const version = await getSecuritySetting('recaptcha_version');

    return {
        recaptcha_enabled: enabled && !!siteKey,
        recaptcha_site_key: enabled ? siteKey : null,
        recaptcha_version: enabled ? version : null
    };
}

/**
 * Get reCAPTCHA secret key for verification (internal use only)
 */
async function getRecaptchaSecretKey() {
    return await getSecuritySetting('recaptcha_secret_key');
}

/**
 * Get reCAPTCHA version
 */
async function getRecaptchaVersion() {
    return await getSecuritySetting('recaptcha_version');
}

/**
 * Get reCAPTCHA v3 threshold
 */
async function getRecaptchaV3Threshold() {
    return await getSecuritySetting('recaptcha_v3_threshold');
}

/**
 * Get reCAPTCHA settings for admin UI
 */
async function getRecaptchaSettings() {
    return {
        enabled: await getSecuritySetting('recaptcha_enabled'),
        version: await getSecuritySetting('recaptcha_version'),
        siteKey: await getSecuritySetting('recaptcha_site_key'),
        hasSecretKey: !!(await getSecuritySetting('recaptcha_secret_key')),
        v3Threshold: await getSecuritySetting('recaptcha_v3_threshold')
    };
}

/**
 * Save reCAPTCHA settings
 */
async function saveRecaptchaSettings({ enabled, version, siteKey, secretKey, v3Threshold }) {
    await setSecuritySetting('recaptcha_enabled', enabled, 'boolean');
    if (version !== undefined) {
        await setSecuritySetting('recaptcha_version', version, 'string');
    }
    if (siteKey !== undefined) {
        await setSecuritySetting('recaptcha_site_key', siteKey, 'string');
    }
    if (secretKey && secretKey.trim()) {
        await setSecuritySetting('recaptcha_secret_key', secretKey, 'string');
    }
    if (v3Threshold !== undefined) {
        await setSecuritySetting('recaptcha_v3_threshold', v3Threshold, 'float');
    }
    logger.info('reCAPTCHA settings saved');
}

/**
 * Check if a specific security feature is enabled
 */
async function isFeatureEnabled(feature) {
    switch (feature) {
        case 'honeypot':
            return await getSecuritySetting('security_honeypot_enabled');
        case 'disposable_email':
            return await getSecuritySetting('security_disposable_email_enabled');
        case 'timing_validation':
            return await getSecuritySetting('security_timing_validation_enabled');
        case 'rate_limit':
            return await getSecuritySetting('security_rate_limit_enabled');
        case 'recaptcha':
            return await getSecuritySetting('recaptcha_enabled');
        default:
            return false;
    }
}

/**
 * Get timing validation settings
 */
async function getTimingSettings() {
    return {
        enabled: await getSecuritySetting('security_timing_validation_enabled'),
        minSeconds: await getSecuritySetting('security_timing_min_seconds')
    };
}

/**
 * Get rate limit settings
 */
async function getRateLimitSettings() {
    return {
        enabled: await getSecuritySetting('security_rate_limit_enabled'),
        maxAttempts: await getSecuritySetting('security_rate_limit_max'),
        windowMinutes: await getSecuritySetting('security_rate_limit_window_minutes')
    };
}

module.exports = {
    getSecuritySetting,
    setSecuritySetting,
    getAllSecuritySettings,
    saveAllSecuritySettings,
    getPublicSecuritySettings,
    getRecaptchaSecretKey,
    getRecaptchaVersion,
    getRecaptchaV3Threshold,
    getRecaptchaSettings,
    saveRecaptchaSettings,
    isFeatureEnabled,
    getTimingSettings,
    getRateLimitSettings,
    encryptValue,
    decryptValue
};
