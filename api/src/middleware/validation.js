// Enhanced Validation Middleware
// Comprehensive request validation with security features

const Joi = require('joi');
const { logger } = require('../utils/logger');
const path = require('path');
const { 
    isValidUUID, 
    isValidEmail, 
    isStrongPassword, 
    isValidPhoneNumber,
    isValidURL,
    isValidHexColor,
    isValidSubdomain,
    sanitizeInput,
    sanitizeHTML,
    sanitizeText
} = require('../utils/security');

// Custom Joi extensions for security validation
const customJoi = Joi.extend((joi) => ({
    type: 'string',
    base: joi.string(),
    messages: {
        'string.validUUID': '{{#label}} must be a valid UUID',
        'string.strongPassword': '{{#label}} must contain at least 8 characters with uppercase, lowercase, number and special character',
        'string.phone': '{{#label}} must be a valid phone number',
        'string.hexColor': '{{#label}} must be a valid hex color code',
        'string.subdomain': '{{#label}} must be a valid subdomain',
        'string.safeText': '{{#label}} contains invalid characters',
        'string.safeHTML': '{{#label}} contains unsafe HTML content'
    },
    rules: {
        validUUID: {
            validate(value, helpers) {
                if (!isValidUUID(value)) {
                    return helpers.error('string.validUUID');
                }
                return value;
            }
        },
        strongPassword: {
            validate(value, helpers) {
                if (!isStrongPassword(value)) {
                    return helpers.error('string.strongPassword');
                }
                return value;
            }
        },
        phone: {
            validate(value, helpers) {
                if (!isValidPhoneNumber(value)) {
                    return helpers.error('string.phone');
                }
                return value;
            }
        },
        hexColor: {
            validate(value, helpers) {
                if (!isValidHexColor(value)) {
                    return helpers.error('string.hexColor');
                }
                return value;
            }
        },
        subdomain: {
            validate(value, helpers) {
                if (!isValidSubdomain(value)) {
                    return helpers.error('string.subdomain');
                }
                return value;
            }
        },
        safeText: {
            validate(value, helpers) {
                return sanitizeText(value);
            }
        },
        safeHTML: {
            validate(value, helpers) {
                return sanitizeHTML(value);
            }
        }
    }
}));

// Comprehensive validation schemas with security
const schemas = {
    // User schemas with enhanced security
    userCreate: customJoi.object({
        email: customJoi.string().email().lowercase().trim().max(255).required(),
        password: customJoi.string().strongPassword().required(),
        first_name: customJoi.string().trim().min(1).max(100).pattern(/^[a-zA-Z\s'-]+$/).required(),
        last_name: customJoi.string().trim().min(1).max(100).pattern(/^[a-zA-Z\s'-]+$/).required(),
        company: customJoi.string().trim().max(255).safeText().optional(),
        phone: customJoi.string().phone().optional()
    }),
    
    userUpdate: customJoi.object({
        first_name: customJoi.string().trim().min(1).max(100).pattern(/^[a-zA-Z\s'-]+$/).optional(),
        last_name: customJoi.string().trim().min(1).max(100).pattern(/^[a-zA-Z\s'-]+$/).optional(),
        company: customJoi.string().trim().max(255).safeText().allow('').optional(),
        phone: customJoi.string().phone().allow('').optional(),
        avatar_url: customJoi.string().uri({scheme: ['http', 'https']}).max(500).allow('').optional(),
        timezone: customJoi.string().max(50).pattern(/^[A-Za-z_\/]+$/).allow('').optional(),
        language: customJoi.string().max(10).pattern(/^[a-z]{2}(-[A-Z]{2})?$/).allow('').optional(),
        bio: customJoi.string().max(1000).safeHTML().allow('').optional()
    }),
    
    passwordChange: customJoi.object({
        current_password: customJoi.string().required(),
        new_password: customJoi.string().strongPassword().required(),
        confirm_password: customJoi.string().valid(customJoi.ref('new_password')).required()
    }),
    
    // Project schemas with content sanitization
    projectCreate: customJoi.object({
        name: customJoi.string().trim().min(1).max(255).safeText().required(),
        slug: customJoi.string().trim().min(1).max(255).pattern(/^[a-z0-9-]+$/).required(),
        description: customJoi.string().max(1000).safeHTML().optional(),
        prompt_system: customJoi.string().max(5000).safeText().required(),
        prompt_template: customJoi.string().max(5000).safeText().required(),
        category: customJoi.string().max(100).pattern(/^[a-zA-Z0-9\s-]+$/).optional(),
        tags: customJoi.array().items(customJoi.string().max(50).safeText()).max(20).optional(),
        is_public: customJoi.boolean().optional(),
        settings: customJoi.object().max(50).optional(),
        client_id: customJoi.string().validUUID().optional()
    }),
    
    projectUpdate: customJoi.object({
        name: customJoi.string().trim().min(1).max(255).safeText().optional(),
        description: customJoi.string().max(1000).safeHTML().optional(),
        prompt_system: customJoi.string().max(5000).safeText().optional(),
        prompt_template: customJoi.string().max(5000).safeText().optional(),
        category: customJoi.string().max(100).pattern(/^[a-zA-Z0-9\s-]+$/).optional(),
        tags: customJoi.array().items(customJoi.string().max(50).safeText()).max(20).optional(),
        is_public: customJoi.boolean().optional(),
        is_published: customJoi.boolean().optional(),
        settings: customJoi.object().max(50).optional()
    }),
    
    // Field schemas with validation
    fieldCreate: customJoi.object({
        field_type: customJoi.string().valid('text', 'textarea', 'number', 'select', 'radio', 'checkbox', 'date', 'file').required(),
        field_name: customJoi.string().trim().min(1).max(100).pattern(/^[a-zA-Z0-9_]+$/).required(),
        field_label: customJoi.string().trim().min(1).max(255).safeText().required(),
        field_placeholder: customJoi.string().max(255).safeText().optional(),
        field_description: customJoi.string().max(500).safeText().optional(),
        field_required: customJoi.boolean().optional(),
        field_validation: customJoi.object().max(20).optional(),
        field_options: customJoi.array().max(100).optional(),
        field_default_value: customJoi.string().max(500).safeText().optional(),
        field_weight: customJoi.number().min(0).max(100).optional(),
        is_premium: customJoi.boolean().optional(),
        sort_order: customJoi.number().integer().min(0).max(999).optional()
    }),
    
    // Deployment schemas with subdomain validation
    deploymentCreate: customJoi.object({
        project_id: customJoi.string().validUUID().required(),
        subdomain: customJoi.string().subdomain().required(),
        custom_domain: customJoi.string().max(255).domain().optional(),
        deployment_config: customJoi.object().max(20).optional(),
        ssl_enabled: customJoi.boolean().default(true)
    }),
    
    // Client schemas with enhanced validation
    clientCreate: customJoi.object({
        name: customJoi.string().trim().min(1).max(255).safeText().required(),
        slug: customJoi.string().trim().min(1).max(255).pattern(/^[a-z0-9-]+$/).required(),
        description: customJoi.string().max(1000).safeHTML().optional(),
        website: customJoi.string().uri({scheme: ['http', 'https']}).optional(),
        logo_url: customJoi.string().uri({scheme: ['http', 'https']}).optional(),
        primary_color: customJoi.string().hexColor().optional(),
        secondary_color: customJoi.string().hexColor().optional(),
        custom_domain: customJoi.string().max(255).domain().optional(),
        usage_quota: customJoi.number().integer().min(0).max(1000000).optional()
    }),
    
    clientUpdate: customJoi.object({
        name: customJoi.string().trim().min(1).max(255).safeText().optional(),
        description: customJoi.string().max(1000).safeHTML().optional(),
        website: customJoi.string().uri({scheme: ['http', 'https']}).optional(),
        logo_url: customJoi.string().uri({scheme: ['http', 'https']}).optional(),
        primary_color: customJoi.string().hexColor().optional(),
        secondary_color: customJoi.string().hexColor().optional(),
        custom_domain: customJoi.string().max(255).domain().optional(),
        usage_quota: customJoi.number().integer().min(0).max(1000000).optional()
    }),
    
    // Subscription schemas with payment validation
    subscriptionCreate: customJoi.object({
        plan_id: customJoi.string().validUUID().required(),
        billing_cycle: customJoi.string().valid('monthly', 'yearly').required(),
        payment_method_id: customJoi.string().max(255).optional(),
        processor: customJoi.string().valid('stripe', 'square', 'paypal').required()
    }),
    
    subscriptionUpdate: customJoi.object({
        billing_cycle: customJoi.string().valid('monthly', 'yearly').optional(),
        payment_method_id: customJoi.string().max(255).optional()
    }),
    
    // Payment schemas with strict validation
    paymentProcess: customJoi.object({
        amount: customJoi.number().positive().precision(2).max(1000000).required(),
        currency: customJoi.string().length(3).uppercase().default('USD'),
        payment_method_id: customJoi.string().max(255).required(),
        processor: customJoi.string().valid('stripe', 'square', 'paypal').required(),
        description: customJoi.string().max(500).safeText().optional(),
        metadata: customJoi.object().max(10).optional()
    }),
    
    // Support ticket schemas
    ticketCreate: customJoi.object({
        subject: customJoi.string().trim().min(1).max(255).safeText().required(),
        description: customJoi.string().min(10).max(5000).safeHTML().required(),
        category: customJoi.string().max(100).pattern(/^[a-zA-Z0-9\s-]+$/).optional(),
        priority: customJoi.string().valid('low', 'medium', 'high', 'urgent').default('medium'),
        tags: customJoi.array().items(customJoi.string().max(50).safeText()).max(10).optional()
    }),
    
    ticketUpdate: customJoi.object({
        status: customJoi.string().valid('open', 'pending', 'resolved', 'closed').optional(),
        priority: customJoi.string().valid('low', 'medium', 'high', 'urgent').optional(),
        assigned_to: customJoi.string().validUUID().optional()
    }),
    
    // Analytics schemas with sanitization
    trackEvent: customJoi.object({
        tool_id: customJoi.string().validUUID().optional(),
        subdomain: customJoi.string().subdomain().optional(),
        event_type: customJoi.string().max(100).pattern(/^[a-zA-Z0-9_]+$/).required(),
        event_category: customJoi.string().max(100).pattern(/^[a-zA-Z0-9_]+$/).optional(),
        event_action: customJoi.string().max(255).safeText().optional(),
        event_label: customJoi.string().max(255).safeText().optional(),
        event_value: customJoi.number().min(0).optional(),
        metadata: customJoi.object().max(20).optional()
    }),
    
    // Query parameters with strict validation
    pagination: customJoi.object({
        page: customJoi.number().integer().min(1).max(10000).default(1),
        limit: customJoi.number().integer().min(1).max(100).default(20),
        sort: customJoi.string().max(50).pattern(/^[a-zA-Z0-9_]+$/).optional(),
        order: customJoi.string().valid('asc', 'desc', 'ASC', 'DESC').insensitive().default('desc')
    }),
    
    search: customJoi.object({
        q: customJoi.string().trim().min(1).max(255).safeText().optional(),
        search: customJoi.string().trim().min(1).max(255).safeText().optional(),
        category: customJoi.string().max(100).pattern(/^[a-zA-Z0-9\s-]+$/).optional(),
        status: customJoi.string().max(50).pattern(/^[a-zA-Z0-9_]+$/).optional(),
        period: customJoi.string().valid('7d', '30d', '90d', '1y').optional(),
        from: customJoi.date().iso().optional(),
        to: customJoi.date().iso().min(customJoi.ref('from')).optional(),
        role: customJoi.string().valid('user', 'admin', 'superadmin').optional(),
        tool_id: customJoi.string().validUUID().optional()
    }),
    
    // Auth schemas
    login: customJoi.object({
        email: customJoi.string().email().lowercase().trim().required(),
        password: customJoi.string().required(),
        remember_me: customJoi.boolean().optional()
    }),
    
    register: customJoi.object({
        email: customJoi.string().email().lowercase().trim().max(255).required(),
        password: customJoi.string().strongPassword().required(),
        confirm_password: customJoi.string().valid(customJoi.ref('password')).required(),
        first_name: customJoi.string().trim().min(1).max(100).pattern(/^[a-zA-Z\s'-]+$/).required(),
        last_name: customJoi.string().trim().min(1).max(100).pattern(/^[a-zA-Z\s'-]+$/).required(),
        company: customJoi.string().trim().max(255).safeText().optional(),
        phone: customJoi.string().phone().optional(),
        terms_accepted: customJoi.boolean().valid(true).required()
    }),
    
    forgotPassword: customJoi.object({
        email: customJoi.string().email().lowercase().trim().required()
    }),
    
    resetPassword: customJoi.object({
        token: customJoi.string().length(64).hex().required(),
        password: customJoi.string().strongPassword().required(),
        confirm_password: customJoi.string().valid(customJoi.ref('password')).required()
    }),
    
    // Email verification
    verifyEmail: customJoi.object({
        token: customJoi.string().length(64).hex().required()
    }),
    
    // Team member invitation
    inviteMember: customJoi.object({
        email: customJoi.string().email().lowercase().trim().required(),
        role: customJoi.string().valid('viewer', 'member', 'admin').default('member'),
        permissions: customJoi.array().items(customJoi.string().max(50)).max(20).optional()
    }),
    
    // File upload validation
    fileUpload: customJoi.object({
        fieldname: customJoi.string().required(),
        originalname: customJoi.string().max(255).required(),
        mimetype: customJoi.string().valid(
            'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
            'application/pdf', 'text/plain', 'text/csv', 'application/json',
            'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        ).required(),
        size: customJoi.number().max(10485760).required() // 10MB max
    }),
    
    // Settings update
    settingUpdate: customJoi.object({
        value: customJoi.alternatives().try(
            customJoi.string().max(1000),
            customJoi.number(),
            customJoi.boolean(),
            customJoi.object().max(20)
        ).required(),
        type: customJoi.string().valid('string', 'integer', 'boolean', 'json').required()
    }),
    
    // Billing schemas
    billingAddress: customJoi.object({
        line1: customJoi.string().trim().max(255).safeText().required(),
        line2: customJoi.string().trim().max(255).safeText().optional(),
        city: customJoi.string().trim().max(100).safeText().required(),
        state: customJoi.string().trim().max(100).safeText().required(),
        postal_code: customJoi.string().trim().max(20).pattern(/^[A-Z0-9\s-]+$/i).required(),
        country: customJoi.string().length(2).uppercase().required()
    }),
    
    // Cancel subscription
    cancelSubscription: customJoi.object({
        reason: customJoi.string().valid('too_expensive', 'not_using', 'missing_features', 'other').required(),
        feedback: customJoi.string().max(1000).safeText().optional(),
        immediate: customJoi.boolean().default(false)
    })
};

// Enhanced validation middleware factory
function validateRequest(schema, source = 'body') {
    return (req, res, next) => {
        const data = source === 'query' ? req.query : 
                     source === 'params' ? req.params : req[source];
        
        // Validate against schema
        const { error, value } = schema.validate(data, {
            abortEarly: false,
            stripUnknown: true,
            convert: true
        });
        
        if (error) {
            const errors = error.details.map(detail => ({
                field: detail.path.join('.'),
                message: detail.message,
                type: detail.type
            }));
            
            logger.warn('Validation error:', {
                url: req.originalUrl,
                method: req.method,
                errors,
                user: req.user ? req.user.email : 'anonymous',
                ip: req.ip
            });
            
            return res.status(400).json({
                error: 'Validation failed',
                message: 'The request contains invalid data',
                errors
            });
        }
        
        // Replace request data with validated and sanitized data
        if (source === 'query') {
            req.query = value;
        } else if (source === 'params') {
            req.params = value;
        } else {
            req[source] = value;
        }
        
        next();
    };
}

// Validate UUID parameter with enhanced checking
function validateUUID(paramName = 'id') {
    return (req, res, next) => {
        const uuid = req.params[paramName];
        
        if (!isValidUUID(uuid)) {
            logger.warn(`Invalid UUID attempted: ${uuid} for param ${paramName}`);
            return res.status(400).json({
                error: 'Invalid ID',
                message: `The provided ${paramName} is not a valid UUID`
            });
        }
        
        next();
    };
}

// Enhanced email validation
function validateEmail(email) {
    return isValidEmail(email);
}

// Enhanced password validation
function validatePassword(password) {
    const minLength = parseInt(process.env.PASSWORD_MIN_LENGTH) || 8;
    
    const checks = {
        length: password.length >= minLength,
        uppercase: /[A-Z]/.test(password),
        lowercase: /[a-z]/.test(password),
        number: /\d/.test(password),
        special: /[@$!%*?&]/.test(password)
    };
    
    const strength = Object.values(checks).filter(Boolean).length;
    const isValid = checks.length && checks.uppercase && checks.lowercase && checks.number && checks.special;
    
    return {
        isValid,
        strength: strength === 5 ? 'strong' : strength >= 4 ? 'medium' : 'weak',
        checks,
        message: isValid ? 'Password is strong' : 'Password must contain uppercase, lowercase, number and special character'
    };
}

// Enhanced file upload validation
function validateFileUpload(options = {}) {
    const {
        maxSize = parseInt(process.env.MAX_FILE_SIZE) || 10485760, // 10MB default
        allowedTypes = [
            'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
            'application/pdf', 'text/plain', 'text/csv', 'application/json'
        ],
        allowedExtensions = [
            '.jpg', '.jpeg', '.png', '.gif', '.webp',
            '.pdf', '.txt', '.csv', '.json'
        ]
    } = options;
    
    return (req, res, next) => {
        if (!req.file && !req.files) {
            return next();
        }
        
        const files = Array.isArray(req.files) ? req.files : 
                      req.files ? Object.values(req.files).flat() : [req.file];
        
        for (const file of files) {
            // Check file size
            if (file.size > maxSize) {
                logger.warn(`File upload too large: ${file.size} bytes from ${req.ip}`);
                return res.status(400).json({
                    error: 'File too large',
                    message: `File size must not exceed ${maxSize / 1048576}MB`
                });
            }
            
            // Check file type
            if (!allowedTypes.includes(file.mimetype.toLowerCase())) {
                logger.warn(`Invalid file type uploaded: ${file.mimetype} from ${req.ip}`);
                return res.status(400).json({
                    error: 'Invalid file type',
                    message: `Allowed file types: ${allowedTypes.join(', ')}`
                });
            }
            
            // Check file extension
            const ext = path.extname(file.originalname).toLowerCase();
            if (!allowedExtensions.includes(ext)) {
                logger.warn(`Invalid file extension uploaded: ${ext} from ${req.ip}`);
                return res.status(400).json({
                    error: 'Invalid file extension',
                    message: `Allowed extensions: ${allowedExtensions.join(', ')}`
                });
            }
            
            // Additional security: check for double extensions
            const doubleExtPattern = /\.(php|exe|sh|bat|cmd|com|cgi|jar|app|deb|rpm)[.\s]/i;
            if (doubleExtPattern.test(file.originalname)) {
                logger.error(`Suspicious filename detected: ${file.originalname} from ${req.ip}`);
                return res.status(400).json({
                    error: 'Invalid filename',
                    message: 'Filename contains suspicious patterns'
                });
            }
        }
        
        next();
    };
}

// Validate query parameters for list endpoints
function validateQueryParams(allowedSortFields = []) {
    return validateRequest(schemas.pagination.append({
        sort: customJoi.string().valid(...allowedSortFields).optional()
    }), 'query');
}

// Rate limit key generator for validation errors
function getValidationErrorKey(req) {
    return `validation_error:${req.ip}`;
}

module.exports = {
    schemas,
    customJoi,
    validateRequest,
    validateUUID,
    validateEmail,
    validatePassword,
    validateFileUpload,
    validateQueryParams,
    getValidationErrorKey,
    
    // Export individual sanitization functions
    sanitizeInput,
    sanitizeHTML,
    sanitizeText
};