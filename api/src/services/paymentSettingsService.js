// Payment Settings Service
// Handles encrypted storage and retrieval of payment gateway credentials from database
// Supports Stripe, PayPal, and Square payment processors

const crypto = require('crypto');
const { query } = require('../config/database');
const { logger } = require('../utils/logger');

// Encryption key derived from JWT_SECRET (same pattern as emailSettingsService.js)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || crypto.scryptSync(
    process.env.JWT_SECRET || 'default-secret',
    'payment-settings-salt',
    32
);

// Payment settings schema with encryption requirements
const PAYMENT_SETTINGS_SCHEMA = {
    // General Settings
    default_payment_gateway: { type: 'string', encrypted: false, default: 'stripe' },
    payment_currency: { type: 'string', encrypted: false, default: 'USD' },
    allow_multiple_gateways: { type: 'boolean', encrypted: false, default: true },

    // Stripe Settings
    stripe_enabled: { type: 'boolean', encrypted: false, default: false },
    stripe_mode: { type: 'string', encrypted: false, default: 'test' },
    stripe_publishable_key: { type: 'string', encrypted: false, default: '' },
    stripe_secret_key: { type: 'string', encrypted: true, default: '' },
    stripe_secret_key_iv: { type: 'string', encrypted: false, default: '' },
    stripe_secret_key_tag: { type: 'string', encrypted: false, default: '' },
    stripe_webhook_secret: { type: 'string', encrypted: true, default: '' },
    stripe_webhook_secret_iv: { type: 'string', encrypted: false, default: '' },
    stripe_webhook_secret_tag: { type: 'string', encrypted: false, default: '' },

    // PayPal Settings
    paypal_enabled: { type: 'boolean', encrypted: false, default: false },
    paypal_mode: { type: 'string', encrypted: false, default: 'sandbox' },
    paypal_client_id: { type: 'string', encrypted: false, default: '' },
    paypal_client_secret: { type: 'string', encrypted: true, default: '' },
    paypal_client_secret_iv: { type: 'string', encrypted: false, default: '' },
    paypal_client_secret_tag: { type: 'string', encrypted: false, default: '' },
    paypal_webhook_id: { type: 'string', encrypted: false, default: '' },

    // Square Settings
    square_enabled: { type: 'boolean', encrypted: false, default: false },
    square_mode: { type: 'string', encrypted: false, default: 'sandbox' },
    square_application_id: { type: 'string', encrypted: false, default: '' },
    square_access_token: { type: 'string', encrypted: true, default: '' },
    square_access_token_iv: { type: 'string', encrypted: false, default: '' },
    square_access_token_tag: { type: 'string', encrypted: false, default: '' },
    square_location_id: { type: 'string', encrypted: false, default: '' },
    square_webhook_signature_key: { type: 'string', encrypted: true, default: '' },
    square_webhook_signature_key_iv: { type: 'string', encrypted: false, default: '' },
    square_webhook_signature_key_tag: { type: 'string', encrypted: false, default: '' }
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
        logger.error('Failed to decrypt payment setting:', error);
        return null;
    }
}

/**
 * Get a single payment setting from the database
 * @param {string} key - The setting key
 * @returns {*} - The setting value
 */
async function getPaymentSetting(key) {
    try {
        const result = await query(
            `SELECT value, type FROM system_settings WHERE key = $1`,
            [key]
        );

        if (result.rows.length === 0) {
            const schema = PAYMENT_SETTINGS_SCHEMA[key];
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
        logger.error(`Failed to get payment setting ${key}:`, error);
        const schema = PAYMENT_SETTINGS_SCHEMA[key];
        return schema ? schema.default : null;
    }
}

/**
 * Set a single payment setting in the database
 * @param {string} key - The setting key
 * @param {*} value - The value to store
 * @param {string} type - The type (string, boolean, integer, encrypted)
 */
async function setPaymentSetting(key, value, type = 'string') {
    try {
        const stringValue = String(value);

        await query(`
            INSERT INTO system_settings (key, value, type, category, description, is_public)
            VALUES ($1, $2, $3, 'payment_gateways', $4, false)
            ON CONFLICT (key)
            DO UPDATE SET value = $2, type = $3, updated_at = CURRENT_TIMESTAMP
        `, [key, stringValue, type, `Payment gateway setting: ${key}`]);

        return true;
    } catch (error) {
        logger.error(`Failed to set payment setting ${key}:`, error);
        throw error;
    }
}

/**
 * Get all payment gateway settings for display (secrets masked)
 * @returns {object} - All payment settings with secrets masked
 */
async function getAllPaymentSettings() {
    try {
        const settings = {
            general: {},
            stripe: {},
            paypal: {},
            square: {}
        };

        // Get all payment-related settings
        const result = await query(
            `SELECT key, value, type FROM system_settings WHERE category = 'payment_gateways'`
        );

        for (const row of result.rows) {
            const schema = PAYMENT_SETTINGS_SCHEMA[row.key];
            if (!schema) continue;

            let value = row.value;

            // Parse based on type
            if (schema.type === 'boolean') {
                value = row.value === 'true' || row.value === true;
            } else if (schema.type === 'integer') {
                value = parseInt(row.value) || 0;
            }

            // Categorize settings
            if (row.key.startsWith('stripe_')) {
                // Skip IV and tag fields, they're internal
                if (row.key.endsWith('_iv') || row.key.endsWith('_tag')) continue;
                settings.stripe[row.key] = value;
            } else if (row.key.startsWith('paypal_')) {
                if (row.key.endsWith('_iv') || row.key.endsWith('_tag')) continue;
                settings.paypal[row.key] = value;
            } else if (row.key.startsWith('square_')) {
                if (row.key.endsWith('_iv') || row.key.endsWith('_tag')) continue;
                settings.square[row.key] = value;
            } else {
                settings.general[row.key] = value;
            }
        }

        // Mask encrypted fields and add flags for whether they're set
        const encryptedFields = [
            { key: 'stripe_secret_key', category: 'stripe' },
            { key: 'stripe_webhook_secret', category: 'stripe' },
            { key: 'paypal_client_secret', category: 'paypal' },
            { key: 'square_access_token', category: 'square' },
            { key: 'square_webhook_signature_key', category: 'square' }
        ];

        for (const field of encryptedFields) {
            const ivKey = `${field.key}_iv`;
            const tagKey = `${field.key}_tag`;

            // Check if credentials are set
            const iv = await getPaymentSetting(ivKey);
            const tag = await getPaymentSetting(tagKey);
            const hasValue = !!(settings[field.category][field.key] && iv && tag);

            // Replace actual value with flag
            settings[field.category][field.key] = hasValue ? '••••••••' : '';
            settings[field.category][`${field.key}_set`] = hasValue;
        }

        return settings;
    } catch (error) {
        logger.error('Failed to get all payment settings:', error);
        throw error;
    }
}

/**
 * Save Stripe settings
 * @param {object} stripeSettings - Stripe configuration
 */
async function saveStripeSettings(stripeSettings) {
    const {
        stripe_enabled,
        stripe_mode,
        stripe_publishable_key,
        stripe_secret_key,
        stripe_webhook_secret
    } = stripeSettings;

    await setPaymentSetting('stripe_enabled', stripe_enabled === true, 'boolean');
    await setPaymentSetting('stripe_mode', stripe_mode || 'test', 'string');
    await setPaymentSetting('stripe_publishable_key', stripe_publishable_key || '', 'string');

    // Only update secret key if provided (non-empty)
    if (stripe_secret_key && stripe_secret_key.trim() !== '' && !stripe_secret_key.includes('••••')) {
        const { encrypted, iv, tag } = encryptValue(stripe_secret_key);
        await setPaymentSetting('stripe_secret_key', encrypted, 'encrypted');
        await setPaymentSetting('stripe_secret_key_iv', iv, 'string');
        await setPaymentSetting('stripe_secret_key_tag', tag, 'string');
        logger.info('Stripe secret key encrypted and stored');
    }

    // Only update webhook secret if provided
    if (stripe_webhook_secret && stripe_webhook_secret.trim() !== '' && !stripe_webhook_secret.includes('••••')) {
        const { encrypted, iv, tag } = encryptValue(stripe_webhook_secret);
        await setPaymentSetting('stripe_webhook_secret', encrypted, 'encrypted');
        await setPaymentSetting('stripe_webhook_secret_iv', iv, 'string');
        await setPaymentSetting('stripe_webhook_secret_tag', tag, 'string');
        logger.info('Stripe webhook secret encrypted and stored');
    }

    logger.info('Stripe settings saved to database');
}

/**
 * Save PayPal settings
 * @param {object} paypalSettings - PayPal configuration
 */
async function savePaypalSettings(paypalSettings) {
    const {
        paypal_enabled,
        paypal_mode,
        paypal_client_id,
        paypal_client_secret,
        paypal_webhook_id
    } = paypalSettings;

    await setPaymentSetting('paypal_enabled', paypal_enabled === true, 'boolean');
    await setPaymentSetting('paypal_mode', paypal_mode || 'sandbox', 'string');
    await setPaymentSetting('paypal_client_id', paypal_client_id || '', 'string');
    await setPaymentSetting('paypal_webhook_id', paypal_webhook_id || '', 'string');

    // Only update client secret if provided
    if (paypal_client_secret && paypal_client_secret.trim() !== '' && !paypal_client_secret.includes('••••')) {
        const { encrypted, iv, tag } = encryptValue(paypal_client_secret);
        await setPaymentSetting('paypal_client_secret', encrypted, 'encrypted');
        await setPaymentSetting('paypal_client_secret_iv', iv, 'string');
        await setPaymentSetting('paypal_client_secret_tag', tag, 'string');
        logger.info('PayPal client secret encrypted and stored');
    }

    logger.info('PayPal settings saved to database');
}

/**
 * Save Square settings
 * @param {object} squareSettings - Square configuration
 */
async function saveSquareSettings(squareSettings) {
    const {
        square_enabled,
        square_mode,
        square_application_id,
        square_access_token,
        square_location_id,
        square_webhook_signature_key
    } = squareSettings;

    await setPaymentSetting('square_enabled', square_enabled === true, 'boolean');
    await setPaymentSetting('square_mode', square_mode || 'sandbox', 'string');
    await setPaymentSetting('square_application_id', square_application_id || '', 'string');
    await setPaymentSetting('square_location_id', square_location_id || '', 'string');

    // Only update access token if provided
    if (square_access_token && square_access_token.trim() !== '' && !square_access_token.includes('••••')) {
        const { encrypted, iv, tag } = encryptValue(square_access_token);
        await setPaymentSetting('square_access_token', encrypted, 'encrypted');
        await setPaymentSetting('square_access_token_iv', iv, 'string');
        await setPaymentSetting('square_access_token_tag', tag, 'string');
        logger.info('Square access token encrypted and stored');
    }

    // Only update webhook signature key if provided
    if (square_webhook_signature_key && square_webhook_signature_key.trim() !== '' && !square_webhook_signature_key.includes('••••')) {
        const { encrypted, iv, tag } = encryptValue(square_webhook_signature_key);
        await setPaymentSetting('square_webhook_signature_key', encrypted, 'encrypted');
        await setPaymentSetting('square_webhook_signature_key_iv', iv, 'string');
        await setPaymentSetting('square_webhook_signature_key_tag', tag, 'string');
        logger.info('Square webhook signature key encrypted and stored');
    }

    logger.info('Square settings saved to database');
}

/**
 * Save general payment settings
 * @param {object} generalSettings - General payment configuration
 */
async function saveGeneralPaymentSettings(generalSettings) {
    const {
        default_payment_gateway,
        payment_currency,
        allow_multiple_gateways
    } = generalSettings;

    await setPaymentSetting('default_payment_gateway', default_payment_gateway || 'stripe', 'string');
    await setPaymentSetting('payment_currency', payment_currency || 'USD', 'string');
    await setPaymentSetting('allow_multiple_gateways', allow_multiple_gateways === true, 'boolean');

    logger.info('General payment settings saved to database');
}

/**
 * Get decrypted Stripe credentials for API calls
 * @returns {object} - Stripe credentials
 */
async function getStripeCredentials() {
    const enabled = await getPaymentSetting('stripe_enabled');
    const mode = await getPaymentSetting('stripe_mode');
    const publishableKey = await getPaymentSetting('stripe_publishable_key');

    // Get and decrypt secret key
    const secretKeyEncrypted = await getPaymentSetting('stripe_secret_key');
    const secretKeyIv = await getPaymentSetting('stripe_secret_key_iv');
    const secretKeyTag = await getPaymentSetting('stripe_secret_key_tag');
    const secretKey = decryptValue(secretKeyEncrypted, secretKeyIv, secretKeyTag);

    // Get and decrypt webhook secret
    const webhookSecretEncrypted = await getPaymentSetting('stripe_webhook_secret');
    const webhookSecretIv = await getPaymentSetting('stripe_webhook_secret_iv');
    const webhookSecretTag = await getPaymentSetting('stripe_webhook_secret_tag');
    const webhookSecret = decryptValue(webhookSecretEncrypted, webhookSecretIv, webhookSecretTag);

    return {
        enabled: enabled === true,
        mode: mode || 'test',
        publishableKey: publishableKey || '',
        secretKey: secretKey || '',
        webhookSecret: webhookSecret || '',
        isConfigured: !!(publishableKey && secretKey)
    };
}

/**
 * Get decrypted PayPal credentials for API calls
 * @returns {object} - PayPal credentials
 */
async function getPaypalCredentials() {
    const enabled = await getPaymentSetting('paypal_enabled');
    const mode = await getPaymentSetting('paypal_mode');
    const clientId = await getPaymentSetting('paypal_client_id');
    const webhookId = await getPaymentSetting('paypal_webhook_id');

    // Get and decrypt client secret
    const clientSecretEncrypted = await getPaymentSetting('paypal_client_secret');
    const clientSecretIv = await getPaymentSetting('paypal_client_secret_iv');
    const clientSecretTag = await getPaymentSetting('paypal_client_secret_tag');
    const clientSecret = decryptValue(clientSecretEncrypted, clientSecretIv, clientSecretTag);

    return {
        enabled: enabled === true,
        mode: mode || 'sandbox',
        clientId: clientId || '',
        clientSecret: clientSecret || '',
        webhookId: webhookId || '',
        isConfigured: !!(clientId && clientSecret)
    };
}

/**
 * Get decrypted Square credentials for API calls
 * @returns {object} - Square credentials
 */
async function getSquareCredentials() {
    const enabled = await getPaymentSetting('square_enabled');
    const mode = await getPaymentSetting('square_mode');
    const applicationId = await getPaymentSetting('square_application_id');
    const locationId = await getPaymentSetting('square_location_id');

    // Get and decrypt access token
    const accessTokenEncrypted = await getPaymentSetting('square_access_token');
    const accessTokenIv = await getPaymentSetting('square_access_token_iv');
    const accessTokenTag = await getPaymentSetting('square_access_token_tag');
    const accessToken = decryptValue(accessTokenEncrypted, accessTokenIv, accessTokenTag);

    // Get and decrypt webhook signature key
    const webhookKeyEncrypted = await getPaymentSetting('square_webhook_signature_key');
    const webhookKeyIv = await getPaymentSetting('square_webhook_signature_key_iv');
    const webhookKeyTag = await getPaymentSetting('square_webhook_signature_key_tag');
    const webhookSignatureKey = decryptValue(webhookKeyEncrypted, webhookKeyIv, webhookKeyTag);

    return {
        enabled: enabled === true,
        mode: mode || 'sandbox',
        applicationId: applicationId || '',
        accessToken: accessToken || '',
        locationId: locationId || '',
        webhookSignatureKey: webhookSignatureKey || '',
        isConfigured: !!(applicationId && accessToken)
    };
}

/**
 * Get all enabled payment gateways for frontend
 * @returns {array} - List of enabled gateways
 */
async function getEnabledGateways() {
    const gateways = [];

    const stripeEnabled = await getPaymentSetting('stripe_enabled');
    const paypalEnabled = await getPaymentSetting('paypal_enabled');
    const squareEnabled = await getPaymentSetting('square_enabled');

    if (stripeEnabled) {
        const credentials = await getStripeCredentials();
        if (credentials.isConfigured) {
            gateways.push({
                id: 'stripe',
                name: 'Credit/Debit Card',
                icon: 'fa-credit-card',
                publishableKey: credentials.publishableKey
            });
        }
    }

    if (paypalEnabled) {
        const credentials = await getPaypalCredentials();
        if (credentials.isConfigured) {
            gateways.push({
                id: 'paypal',
                name: 'PayPal',
                icon: 'fa-paypal',
                clientId: credentials.clientId,
                mode: credentials.mode
            });
        }
    }

    if (squareEnabled) {
        const credentials = await getSquareCredentials();
        if (credentials.isConfigured) {
            gateways.push({
                id: 'square',
                name: 'Square',
                icon: 'fa-square',
                applicationId: credentials.applicationId,
                locationId: credentials.locationId
            });
        }
    }

    return gateways;
}

/**
 * Get the default payment gateway
 * @returns {string} - Default gateway id
 */
async function getDefaultGateway() {
    return await getPaymentSetting('default_payment_gateway') || 'stripe';
}

/**
 * Get payment currency
 * @returns {string} - Currency code
 */
async function getPaymentCurrency() {
    return await getPaymentSetting('payment_currency') || 'USD';
}

module.exports = {
    getAllPaymentSettings,
    saveStripeSettings,
    savePaypalSettings,
    saveSquareSettings,
    saveGeneralPaymentSettings,
    getStripeCredentials,
    getPaypalCredentials,
    getSquareCredentials,
    getEnabledGateways,
    getDefaultGateway,
    getPaymentCurrency,
    getPaymentSetting,
    setPaymentSetting,
    encryptValue,
    decryptValue
};
