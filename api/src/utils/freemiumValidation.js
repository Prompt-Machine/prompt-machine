/**
 * Freemium Validation Utilities
 * Comprehensive validation and security helpers for freemium system
 *
 * Fixes:
 * - Bug #3: sessionID null handling
 * - Bug #4: Input validation
 * - Bug #6: SQL injection prevention
 *
 * @version 1.0.0
 * @date 2025-11-16
 */

const crypto = require('crypto');

/**
 * Validate UUID format
 */
function isValidUUID(uuid) {
    if (!uuid || typeof uuid !== 'string') {
        return false;
    }
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
}

/**
 * Generate a cryptographically secure session ID
 */
function generateSessionId() {
    return crypto.randomBytes(32).toString('hex');
}

/**
 * Ensure session ID exists, create one if needed
 * Fixes Bug #3: sessionID can be null/undefined
 */
function ensureSessionId(req) {
    // Priority:
    // 1. Use existing req.sessionID if valid
    // 2. Try x-session-id header
    // 3. Generate new session ID

    if (req.sessionID && typeof req.sessionID === 'string' && req.sessionID.length > 0) {
        return req.sessionID;
    }

    const headerSessionId = req.headers['x-session-id'];
    if (headerSessionId && typeof headerSessionId === 'string' && headerSessionId.length > 0) {
        return headerSessionId;
    }

    // Generate new session ID
    const newSessionId = generateSessionId();

    // Store in request for consistency
    req.sessionID = newSessionId;

    return newSessionId;
}

/**
 * Validate numeric input with bounds checking
 * Fixes Bug #4: No input validation (negative values, overflow)
 */
function validateNumericInput(value, fieldName, options = {}) {
    const {
        min = 0,
        max = 10000,
        allowDecimals = true,
        required = true
    } = options;

    // Check if required
    if (value === null || value === undefined) {
        if (required) {
            return {
                valid: false,
                error: `${fieldName} is required`
            };
        }
        return { valid: true, value: null };
    }

    // Convert to number
    const numValue = allowDecimals ? parseFloat(value) : parseInt(value, 10);

    // Check if valid number
    if (isNaN(numValue)) {
        return {
            valid: false,
            error: `${fieldName} must be a valid number`
        };
    }

    // Check for infinity
    if (!isFinite(numValue)) {
        return {
            valid: false,
            error: `${fieldName} must be a finite number`
        };
    }

    // Check bounds
    if (numValue < min) {
        return {
            valid: false,
            error: `${fieldName} must be at least ${min}`
        };
    }

    if (numValue > max) {
        return {
            valid: false,
            error: `${fieldName} must be at most ${max}`
        };
    }

    return {
        valid: true,
        value: numValue
    };
}

/**
 * Validate tool_id UUID
 * Fixes Bug #4: No input validation (invalid UUIDs)
 */
function validateToolId(tool_id) {
    if (!tool_id) {
        return {
            valid: false,
            error: 'tool_id is required'
        };
    }

    if (!isValidUUID(tool_id)) {
        return {
            valid: false,
            error: 'tool_id must be a valid UUID'
        };
    }

    return {
        valid: true,
        value: tool_id
    };
}

/**
 * Validate limit_key/feature_key string
 * Fixes Bug #4: Prevent injection attacks
 */
function validateKey(key, fieldName) {
    if (!key || typeof key !== 'string') {
        return {
            valid: false,
            error: `${fieldName} is required and must be a string`
        };
    }

    // Only allow alphanumeric, underscore, hyphen
    const keyRegex = /^[a-zA-Z0-9_-]{1,100}$/;
    if (!keyRegex.test(key)) {
        return {
            valid: false,
            error: `${fieldName} must contain only letters, numbers, underscores, and hyphens (max 100 chars)`
        };
    }

    return {
        valid: true,
        value: key
    };
}

/**
 * Validate event_type enum
 */
function validateEventType(event_type) {
    const validEventTypes = ['limit_reached', 'upgrade_prompt_shown', 'upgrade_clicked', 'upgraded'];

    if (!event_type) {
        return {
            valid: false,
            error: 'event_type is required'
        };
    }

    if (!validEventTypes.includes(event_type)) {
        return {
            valid: false,
            error: `event_type must be one of: ${validEventTypes.join(', ')}`
        };
    }

    return {
        valid: true,
        value: event_type
    };
}

/**
 * Validate user tier (prevent SQL injection)
 * Fixes Bug #6: SQL injection via dynamic column names
 */
function validateTier(tier) {
    const validTiers = ['free', 'authenticated', 'pro', 'enterprise'];

    if (!tier || !validTiers.includes(tier)) {
        return 'free'; // Default to free tier
    }

    return tier;
}

/**
 * Sanitize JSONB value before storage
 * Fixes Bug #11: JSONB double stringification
 */
function sanitizeJSONBValue(value) {
    if (value === null || value === undefined) {
        return null;
    }

    // If already an object, stringify it
    if (typeof value === 'object') {
        return JSON.stringify(value);
    }

    // If string, try to parse then re-stringify to ensure valid JSON
    if (typeof value === 'string') {
        try {
            const parsed = JSON.parse(value);
            return JSON.stringify(parsed);
        } catch (e) {
            // Not valid JSON, wrap in object
            return JSON.stringify({ value: value });
        }
    }

    // Primitive values, wrap in object
    return JSON.stringify({ value: value });
}

/**
 * Parse JSONB value safely
 */
function parseJSONBValue(value) {
    if (value === null || value === undefined) {
        return null;
    }

    if (typeof value === 'object') {
        return value;
    }

    if (typeof value === 'string') {
        try {
            return JSON.parse(value);
        } catch (e) {
            return { value: value };
        }
    }

    return { value: value };
}

/**
 * Comprehensive request validation for freemium endpoints
 */
function validateFreemiumRequest(req, requiredFields) {
    const errors = [];
    const validated = {};

    // Validate tool_id if required
    if (requiredFields.includes('tool_id')) {
        const toolIdValidation = validateToolId(req.body.tool_id);
        if (!toolIdValidation.valid) {
            errors.push(toolIdValidation.error);
        } else {
            validated.tool_id = toolIdValidation.value;
        }
    }

    // Validate limit_key if required
    if (requiredFields.includes('limit_key')) {
        const limitKeyValidation = validateKey(req.body.limit_key, 'limit_key');
        if (!limitKeyValidation.valid) {
            errors.push(limitKeyValidation.error);
        } else {
            validated.limit_key = limitKeyValidation.value;
        }
    }

    // Validate feature_key if required
    if (requiredFields.includes('feature_key')) {
        const featureKeyValidation = validateKey(req.body.feature_key, 'feature_key');
        if (!featureKeyValidation.valid) {
            errors.push(featureKeyValidation.error);
        } else {
            validated.feature_key = featureKeyValidation.value;
        }
    }

    // Validate requested_amount if present
    if (req.body.requested_amount !== undefined) {
        const amountValidation = validateNumericInput(
            req.body.requested_amount,
            'requested_amount',
            { min: 0.01, max: 10000, allowDecimals: true, required: false }
        );
        if (!amountValidation.valid) {
            errors.push(amountValidation.error);
        } else {
            validated.requested_amount = amountValidation.value || 1;
        }
    } else {
        validated.requested_amount = 1;
    }

    // Validate usage_value if present
    if (req.body.usage_value !== undefined) {
        const usageValidation = validateNumericInput(
            req.body.usage_value,
            'usage_value',
            { min: 0.01, max: 10000, allowDecimals: true, required: false }
        );
        if (!usageValidation.valid) {
            errors.push(usageValidation.error);
        } else {
            validated.usage_value = usageValidation.value || 1;
        }
    } else {
        validated.usage_value = 1;
    }

    // Validate usage_count if present
    if (req.body.usage_count !== undefined) {
        const countValidation = validateNumericInput(
            req.body.usage_count,
            'usage_count',
            { min: 1, max: 10000, allowDecimals: false, required: false }
        );
        if (!countValidation.valid) {
            errors.push(countValidation.error);
        } else {
            validated.usage_count = countValidation.value || 1;
        }
    } else {
        validated.usage_count = 1;
    }

    // Validate event_type if required
    if (requiredFields.includes('event_type')) {
        const eventTypeValidation = validateEventType(req.body.event_type);
        if (!eventTypeValidation.valid) {
            errors.push(eventTypeValidation.error);
        } else {
            validated.event_type = eventTypeValidation.value;
        }
    }

    // Ensure session ID exists (Bug #3 fix)
    validated.sessionId = ensureSessionId(req);
    validated.userId = req.user?.id || null;

    // Metadata validation (basic sanitization)
    if (req.body.metadata) {
        try {
            validated.metadata = typeof req.body.metadata === 'object'
                ? req.body.metadata
                : JSON.parse(req.body.metadata);
        } catch (e) {
            validated.metadata = {};
        }
    } else {
        validated.metadata = {};
    }

    return {
        valid: errors.length === 0,
        errors,
        validated
    };
}

module.exports = {
    isValidUUID,
    generateSessionId,
    ensureSessionId,
    validateNumericInput,
    validateToolId,
    validateKey,
    validateEventType,
    validateTier,
    sanitizeJSONBValue,
    parseJSONBValue,
    validateFreemiumRequest
};
