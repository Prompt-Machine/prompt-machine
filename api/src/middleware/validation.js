// Validation Middleware
// Request validation using Joi

const Joi = require('joi');
const { logger } = require('../utils/logger');

// Custom validation schemas
const schemas = {
    // User schemas
    userCreate: Joi.object({
        email: Joi.string().email().required(),
        password: Joi.string().min(8).required(),
        first_name: Joi.string().min(1).max(100).required(),
        last_name: Joi.string().min(1).max(100).required(),
        company: Joi.string().max(255).optional(),
        phone: Joi.string().max(20).optional()
    }),
    
    userUpdate: Joi.object({
        first_name: Joi.string().min(1).max(100).optional(),
        last_name: Joi.string().min(1).max(100).optional(),
        company: Joi.string().max(255).optional(),
        phone: Joi.string().max(20).optional(),
        avatar_url: Joi.string().uri().optional(),
        timezone: Joi.string().max(50).optional(),
        language: Joi.string().max(10).optional()
    }),
    
    // Project schemas
    projectCreate: Joi.object({
        name: Joi.string().min(1).max(255).required(),
        slug: Joi.string().min(1).max(255).required(),
        description: Joi.string().max(1000).optional(),
        prompt_system: Joi.string().max(5000).required(),
        prompt_template: Joi.string().max(5000).required(),
        category: Joi.string().max(100).optional(),
        tags: Joi.array().items(Joi.string()).optional(),
        is_public: Joi.boolean().optional(),
        settings: Joi.object().optional()
    }),
    
    projectUpdate: Joi.object({
        name: Joi.string().min(1).max(255).optional(),
        description: Joi.string().max(1000).optional(),
        prompt_system: Joi.string().max(5000).optional(),
        prompt_template: Joi.string().max(5000).optional(),
        category: Joi.string().max(100).optional(),
        tags: Joi.array().items(Joi.string()).optional(),
        is_public: Joi.boolean().optional(),
        is_published: Joi.boolean().optional(),
        settings: Joi.object().optional()
    }),
    
    // Field schemas
    fieldCreate: Joi.object({
        field_type: Joi.string().valid('text', 'textarea', 'number', 'select', 'radio', 'checkbox', 'date', 'file').required(),
        field_name: Joi.string().min(1).max(100).required(),
        field_label: Joi.string().min(1).max(255).required(),
        field_placeholder: Joi.string().max(255).optional(),
        field_description: Joi.string().max(500).optional(),
        field_required: Joi.boolean().optional(),
        field_validation: Joi.object().optional(),
        field_options: Joi.array().optional(),
        field_default_value: Joi.string().optional(),
        field_weight: Joi.number().min(0).max(100).optional(),
        is_premium: Joi.boolean().optional(),
        sort_order: Joi.number().integer().min(0).optional()
    }),
    
    // Deployment schemas
    deploymentCreate: Joi.object({
        project_id: Joi.string().uuid().required(),
        subdomain: Joi.string().min(1).max(100).required(),
        custom_domain: Joi.string().max(255).optional(),
        deployment_config: Joi.object().optional()
    }),
    
    // Client schemas
    clientCreate: Joi.object({
        name: Joi.string().min(1).max(255).required(),
        slug: Joi.string().min(1).max(255).required(),
        description: Joi.string().max(1000).optional(),
        website: Joi.string().uri().optional(),
        logo_url: Joi.string().uri().optional(),
        primary_color: Joi.string().pattern(/^#[0-9A-F]{6}$/i).optional(),
        secondary_color: Joi.string().pattern(/^#[0-9A-F]{6}$/i).optional(),
        custom_domain: Joi.string().max(255).optional(),
        usage_quota: Joi.number().integer().min(0).optional()
    }),
    
    // Subscription schemas
    subscriptionCreate: Joi.object({
        plan_id: Joi.string().uuid().required(),
        billing_cycle: Joi.string().valid('monthly', 'yearly').required(),
        payment_method_id: Joi.string().optional(),
        processor: Joi.string().valid('stripe', 'square', 'paypal').required()
    }),
    
    // Payment schemas
    paymentProcess: Joi.object({
        amount: Joi.number().positive().required(),
        currency: Joi.string().length(3).default('USD'),
        payment_method_id: Joi.string().required(),
        processor: Joi.string().valid('stripe', 'square', 'paypal').required(),
        description: Joi.string().max(500).optional(),
        metadata: Joi.object().optional()
    }),
    
    // Support ticket schemas
    ticketCreate: Joi.object({
        subject: Joi.string().min(1).max(255).required(),
        description: Joi.string().min(10).max(5000).required(),
        category: Joi.string().max(100).optional(),
        priority: Joi.string().valid('low', 'medium', 'high', 'urgent').default('medium'),
        tags: Joi.array().items(Joi.string()).optional()
    }),
    
    // Analytics schemas
    trackEvent: Joi.object({
        event_type: Joi.string().max(100).required(),
        event_category: Joi.string().max(100).optional(),
        event_action: Joi.string().max(255).optional(),
        event_label: Joi.string().optional(),
        event_value: Joi.number().optional(),
        metadata: Joi.object().optional()
    }),
    
    // Query parameters
    pagination: Joi.object({
        page: Joi.number().integer().min(1).default(1),
        limit: Joi.number().integer().min(1).max(100).default(20),
        sort: Joi.string().max(50).optional(),
        order: Joi.string().valid('asc', 'desc').default('desc')
    }),
    
    search: Joi.object({
        q: Joi.string().min(1).max(255).optional(),
        category: Joi.string().max(100).optional(),
        status: Joi.string().max(50).optional(),
        from: Joi.date().iso().optional(),
        to: Joi.date().iso().optional()
    })
};

// Validation middleware factory
function validateRequest(schema, source = 'body') {
    return (req, res, next) => {
        const data = source === 'query' ? req.query : req[source];
        
        const { error, value } = schema.validate(data, {
            abortEarly: false,
            stripUnknown: true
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
                user: req.user ? req.user.email : 'anonymous'
            });
            
            return res.status(400).json({
                error: 'Validation failed',
                message: 'The request contains invalid data',
                errors
            });
        }
        
        // Replace request data with validated and sanitized data
        req[source] = value;
        next();
    };
}

// Validate UUID parameter
function validateUUID(paramName = 'id') {
    return (req, res, next) => {
        const uuid = req.params[paramName];
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        
        if (!uuidRegex.test(uuid)) {
            return res.status(400).json({
                error: 'Invalid ID',
                message: `The provided ${paramName} is not a valid UUID`
            });
        }
        
        next();
    };
}

// Validate email
function validateEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

// Validate password strength
function validatePassword(password) {
    const minLength = parseInt(process.env.PASSWORD_MIN_LENGTH) || 8;
    
    const checks = {
        length: password.length >= minLength,
        uppercase: /[A-Z]/.test(password),
        lowercase: /[a-z]/.test(password),
        number: /\d/.test(password),
        special: /[!@#$%^&*(),.?":{}|<>]/.test(password)
    };
    
    const strength = Object.values(checks).filter(Boolean).length;
    const isValid = checks.length && checks.uppercase && checks.lowercase && checks.number;
    
    return {
        isValid,
        strength: strength === 5 ? 'strong' : strength >= 3 ? 'medium' : 'weak',
        checks
    };
}

// Sanitize user input
function sanitizeInput(input) {
    if (typeof input !== 'string') return input;
    
    // Remove null bytes
    input = input.replace(/\0/g, '');
    
    // Trim whitespace
    input = input.trim();
    
    // Escape HTML entities
    const htmlEntities = {
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#x27;',
        '/': '&#x2F;'
    };
    
    input = input.replace(/[<>"'\/]/g, (match) => htmlEntities[match]);
    
    return input;
}

// Validate file upload
function validateFileUpload(options = {}) {
    const {
        maxSize = parseInt(process.env.MAX_FILE_SIZE) || 10485760, // 10MB default
        allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'application/pdf'],
        allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.pdf']
    } = options;
    
    return (req, res, next) => {
        if (!req.file && !req.files) {
            return next();
        }
        
        const files = req.files || [req.file];
        
        for (const file of files) {
            // Check file size
            if (file.size > maxSize) {
                return res.status(400).json({
                    error: 'File too large',
                    message: `File size must not exceed ${maxSize / 1048576}MB`
                });
            }
            
            // Check file type
            if (!allowedTypes.includes(file.mimetype)) {
                return res.status(400).json({
                    error: 'Invalid file type',
                    message: `Allowed file types: ${allowedTypes.join(', ')}`
                });
            }
            
            // Check file extension
            const ext = path.extname(file.originalname).toLowerCase();
            if (!allowedExtensions.includes(ext)) {
                return res.status(400).json({
                    error: 'Invalid file extension',
                    message: `Allowed extensions: ${allowedExtensions.join(', ')}`
                });
            }
        }
        
        next();
    };
}

module.exports = {
    schemas,
    validateRequest,
    validateUUID,
    validateEmail,
    validatePassword,
    sanitizeInput,
    validateFileUpload
};
