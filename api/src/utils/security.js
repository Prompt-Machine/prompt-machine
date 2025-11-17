// Security Utilities
// Comprehensive security helpers for SQL injection prevention, XSS protection, and input sanitization

const sanitizeHtml = require('sanitize-html');
const crypto = require('crypto');
const { logger } = require('./logger');

// SQL Injection Prevention Utilities

// Whitelist for ORDER BY columns to prevent SQL injection
const ALLOWED_SORT_FIELDS = {
    users: ['created_at', 'updated_at', 'email', 'first_name', 'last_name', 'last_login', 'status'],
    projects: ['created_at', 'updated_at', 'name', 'usage_count', 'rating', 'is_published'],
    tools: ['created_at', 'updated_at', 'name', 'usage_count', 'rating', 'is_published'],
    deployments: ['created_at', 'deployed_at', 'status', 'subdomain'],
    clients: ['created_at', 'updated_at', 'name', 'status'],
    invoices: ['created_at', 'amount', 'status', 'due_date'],
    subscriptions: ['created_at', 'status', 'current_period_end'],
    analytics: ['date', 'events', 'sessions', 'revenue'],
    marketplace: ['created_at', 'rating', 'usage_count', 'view_count'],
    support: ['created_at', 'priority', 'status']
};

// Whitelist for ORDER directions
const ALLOWED_ORDER_DIRECTIONS = ['ASC', 'DESC'];

// Whitelist for time intervals to prevent SQL injection in date queries
const ALLOWED_TIME_INTERVALS = {
    '7d': '7 days',
    '30d': '30 days',
    '90d': '90 days',
    '1y': '1 year',
    '7 days': '7 days',
    '30 days': '30 days',
    '90 days': '90 days',
    '1 year': '1 year'
};

// Validate and sanitize sort field
function validateSortField(table, field) {
    const allowedFields = ALLOWED_SORT_FIELDS[table];
    if (!allowedFields) {
        logger.warn(`No sort fields defined for table: ${table}`);
        return 'created_at'; // Safe default
    }
    
    const cleanField = field?.toLowerCase().trim();
    if (!cleanField || !allowedFields.includes(cleanField)) {
        logger.warn(`Invalid sort field attempted: ${field} for table: ${table}`);
        return 'created_at'; // Safe default
    }
    
    return cleanField;
}

// Validate and sanitize order direction
function validateOrderDirection(order) {
    const cleanOrder = order?.toUpperCase().trim();
    if (!cleanOrder || !ALLOWED_ORDER_DIRECTIONS.includes(cleanOrder)) {
        return 'DESC'; // Safe default
    }
    return cleanOrder;
}

// Validate and sanitize time interval for SQL queries
function validateTimeInterval(interval) {
    const cleanInterval = interval?.toLowerCase().trim();
    const validInterval = ALLOWED_TIME_INTERVALS[cleanInterval];
    
    if (!validInterval) {
        logger.warn(`Invalid time interval attempted: ${interval}`);
        return '30 days'; // Safe default
    }
    
    return validInterval;
}

// Generate safe LIMIT and OFFSET values
function validatePagination(page, limit) {
    const safePage = Math.max(1, parseInt(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit) || 20));
    const offset = (safePage - 1) * safeLimit;
    
    return {
        limit: safeLimit,
        offset: offset,
        page: safePage
    };
}

// XSS Protection Utilities

// Sanitize HTML content for display
function sanitizeHTML(dirty, options = {}) {
    const defaultOptions = {
        allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img', 'h1', 'h2', 'h3']),
        allowedAttributes: {
            ...sanitizeHtml.defaults.allowedAttributes,
            img: ['src', 'alt', 'width', 'height'],
            a: ['href', 'target', 'rel']
        },
        allowedSchemes: ['http', 'https', 'mailto'],
        allowProtocolRelative: false,
        enforceHtmlBoundary: true,
        transformTags: {
            a: (tagName, attribs) => {
                return {
                    tagName: 'a',
                    attribs: {
                        ...attribs,
                        target: '_blank',
                        rel: 'noopener noreferrer'
                    }
                };
            }
        }
    };
    
    const mergedOptions = { ...defaultOptions, ...options };
    return sanitizeHtml(dirty, mergedOptions);
}

// Sanitize plain text (no HTML allowed)
function sanitizeText(text, maxLength = 1000) {
    if (!text) return '';
    
    // Remove all HTML tags and trim
    const cleaned = sanitizeHtml(text, {
        allowedTags: [],
        allowedAttributes: {},
        textFilter: function(text) {
            return text.trim();
        }
    });
    
    // Limit length
    return cleaned.slice(0, maxLength);
}

// Sanitize user input for database storage
function sanitizeInput(input, type = 'text', maxLength = 500) {
    if (input === null || input === undefined) return input;
    
    switch (type) {
        case 'email':
            return input.toLowerCase().trim().slice(0, 255);
        
        case 'url':
            try {
                const url = new URL(input);
                if (!['http:', 'https:'].includes(url.protocol)) {
                    return '';
                }
                return url.href.slice(0, 500);
            } catch {
                return '';
            }
        
        case 'html':
            return sanitizeHTML(input);
        
        case 'text':
        default:
            return sanitizeText(input, maxLength);
    }
}

// File Upload Security

// Validate file name and sanitize
function sanitizeFileName(fileName) {
    if (!fileName) return 'file';
    
    // Remove path traversal attempts
    fileName = fileName.replace(/\.\./g, '');
    fileName = fileName.replace(/[\/\\]/g, '');
    
    // Remove special characters except dots and hyphens
    fileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
    
    // Limit length
    if (fileName.length > 255) {
        const ext = fileName.split('.').pop();
        const name = fileName.slice(0, 240);
        fileName = `${name}.${ext}`;
    }
    
    return fileName;
}

// Validate file type
function validateFileType(mimetype, allowedTypes = []) {
    if (allowedTypes.length === 0) {
        // Default allowed types
        allowedTypes = [
            'image/jpeg',
            'image/jpg',
            'image/png',
            'image/gif',
            'image/webp',
            'application/pdf',
            'text/plain',
            'text/csv',
            'application/json'
        ];
    }
    
    return allowedTypes.includes(mimetype.toLowerCase());
}

// CSRF Protection

// Generate CSRF token
function generateCSRFToken() {
    return crypto.randomBytes(32).toString('hex');
}

// Validate CSRF token
function validateCSRFToken(sessionToken, requestToken) {
    if (!sessionToken || !requestToken) {
        return false;
    }

    // Convert to strings and normalize
    const session = String(sessionToken).trim();
    const request = String(requestToken).trim();

    // Check if lengths match (required for timingSafeEqual)
    if (session.length !== request.length) {
        return false;
    }

    try {
        // Use timing-safe comparison to prevent timing attacks
        return crypto.timingSafeEqual(
            Buffer.from(session),
            Buffer.from(request)
        );
    } catch (error) {
        logger.error('CSRF token validation error:', error);
        return false;
    }
}

// Input Validation Helpers

// Validate UUID format
function isValidUUID(uuid) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
}

// Validate email format
function isValidEmail(email) {
    const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
    return emailRegex.test(email);
}

// Validate strong password
function isStrongPassword(password) {
    // At least 8 characters, one uppercase, one lowercase, one number, one special character
    const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    return strongPasswordRegex.test(password);
}

// Validate phone number
function isValidPhoneNumber(phone) {
    // Basic international phone number validation
    const phoneRegex = /^[\+]?[(]?[0-9]{1,4}[)]?[-\s\.]?[(]?[0-9]{1,4}[)]?[-\s\.]?[0-9]{1,9}$/;
    return phoneRegex.test(phone);
}

// Validate URL
function isValidURL(url) {
    try {
        const urlObj = new URL(url);
        return ['http:', 'https:'].includes(urlObj.protocol);
    } catch {
        return false;
    }
}

// Validate color hex code
function isValidHexColor(color) {
    const hexColorRegex = /^#[0-9A-F]{6}$/i;
    return hexColorRegex.test(color);
}

// Validate subdomain
function isValidSubdomain(subdomain) {
    const subdomainRegex = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
    return subdomainRegex.test(subdomain);
}

// Escape HTML entities
function escapeHTML(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;',
        '/': '&#x2F;'
    };
    
    return text.replace(/[&<>"'\/]/g, function(m) {
        return map[m];
    });
}

// Rate Limiting Helpers

// Generate rate limit key for specific operations
function getRateLimitKey(operation, identifier) {
    return `ratelimit:${operation}:${identifier}`;
}

// Password Security

// Hash password with bcrypt (already using bcryptjs in auth routes)
// This is a wrapper for consistency
async function hashPassword(password, rounds = 10) {
    const bcrypt = require('bcryptjs');
    const salt = await bcrypt.genSalt(rounds);
    return await bcrypt.hash(password, salt);
}

// Compare password with hash
async function comparePassword(password, hash) {
    const bcrypt = require('bcryptjs');
    return await bcrypt.compare(password, hash);
}

// API Key Security

// Generate secure API key
function generateAPIKey() {
    const prefix = 'pk_'; // or 'sk_' for secret keys
    const key = crypto.randomBytes(32).toString('hex');
    return `${prefix}${key}`;
}

// Mask sensitive data for logging
function maskSensitiveData(data) {
    if (!data) return data;
    
    const sensitive = ['password', 'token', 'api_key', 'secret', 'credit_card', 'cvv', 'ssn'];
    const masked = { ...data };
    
    for (const key in masked) {
        if (sensitive.some(s => key.toLowerCase().includes(s))) {
            masked[key] = '***REDACTED***';
        }
    }
    
    return masked;
}

// SQL Query Builder Helpers

// Build safe WHERE clause
function buildWhereClause(conditions, startParam = 1) {
    const clauses = [];
    const params = [];
    let paramCount = startParam;
    
    for (const { field, operator, value } of conditions) {
        if (value !== undefined && value !== null) {
            const allowedOperators = ['=', '!=', '<', '>', '<=', '>=', 'LIKE', 'ILIKE', 'IN', 'NOT IN'];
            const op = allowedOperators.includes(operator) ? operator : '=';
            
            if (op === 'IN' || op === 'NOT IN') {
                const placeholders = value.map(() => `$${paramCount++}`).join(',');
                clauses.push(`${field} ${op} (${placeholders})`);
                params.push(...value);
            } else {
                clauses.push(`${field} ${op} $${paramCount++}`);
                params.push(value);
            }
        }
    }
    
    return {
        where: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
        params,
        nextParam: paramCount
    };
}

// Session Security

// Generate secure session ID
function generateSessionId() {
    return crypto.randomBytes(32).toString('hex');
}

// IP Address Security

// Validate IP address
function isValidIPAddress(ip) {
    const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
    const ipv6Regex = /^([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/;
    
    return ipv4Regex.test(ip) || ipv6Regex.test(ip);
}

// Get safe IP from request
function getSafeIP(req) {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    
    // Normalize IPv6 localhost
    if (ip === '::1' || ip === '::ffff:127.0.0.1') {
        return '127.0.0.1';
    }
    
    // Handle IPv4-mapped IPv6
    if (ip.startsWith('::ffff:')) {
        return ip.substring(7);
    }
    
    return isValidIPAddress(ip) ? ip : 'unknown';
}

module.exports = {
    // SQL Injection Prevention
    validateSortField,
    validateOrderDirection,
    validateTimeInterval,
    validatePagination,
    ALLOWED_SORT_FIELDS,
    ALLOWED_ORDER_DIRECTIONS,
    ALLOWED_TIME_INTERVALS,
    
    // XSS Protection
    sanitizeHTML,
    sanitizeText,
    sanitizeInput,
    escapeHTML,
    
    // File Security
    sanitizeFileName,
    validateFileType,
    
    // CSRF Protection
    generateCSRFToken,
    validateCSRFToken,
    
    // Input Validation
    isValidUUID,
    isValidEmail,
    isStrongPassword,
    isValidPhoneNumber,
    isValidURL,
    isValidHexColor,
    isValidSubdomain,
    
    // Rate Limiting
    getRateLimitKey,
    
    // Password Security
    hashPassword,
    comparePassword,
    
    // API Security
    generateAPIKey,
    maskSensitiveData,
    
    // SQL Helpers
    buildWhereClause,
    
    // Session Security
    generateSessionId,
    
    // IP Security
    isValidIPAddress,
    getSafeIP
};