// Logger Utility
// Winston logger configuration for the application

const winston = require('winston');
const path = require('path');
const fs = require('fs');

// Create logs directory if it doesn't exist
const logsDir = path.join(__dirname, '../../../logs');
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
}

// Define log levels
const levels = {
    error: 0,
    warn: 1,
    info: 2,
    http: 3,
    verbose: 4,
    debug: 5,
    silly: 6
};

// Define log colors
const colors = {
    error: 'red',
    warn: 'yellow',
    info: 'green',
    http: 'magenta',
    verbose: 'cyan',
    debug: 'blue',
    silly: 'gray'
};

// Add colors to winston
winston.addColors(colors);

// Define log format
const format = winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format.json()
);

// Define log format for console
const consoleFormat = winston.format.combine(
    winston.format.colorize({ all: true }),
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.printf(({ timestamp, level, message, ...metadata }) => {
        let msg = `${timestamp} [${level}]: ${message}`;
        if (Object.keys(metadata).length > 0) {
            msg += ` ${JSON.stringify(metadata)}`;
        }
        return msg;
    })
);

// Create transports
const transports = [
    // Console transport
    new winston.transports.Console({
        format: consoleFormat,
        level: process.env.LOG_LEVEL || 'info'
    })
];

// Add file transports in production
if (process.env.NODE_ENV === 'production') {
    transports.push(
        // Error log file
        new winston.transports.File({
            filename: path.join(logsDir, 'error.log'),
            level: 'error',
            format,
            maxsize: 5242880, // 5MB
            maxFiles: 5
        }),
        // Combined log file
        new winston.transports.File({
            filename: path.join(logsDir, 'combined.log'),
            format,
            maxsize: 5242880, // 5MB
            maxFiles: 5
        })
    );
}

// Create logger instance
const logger = winston.createLogger({
    levels,
    format,
    transports,
    exitOnError: false
});

// Create HTTP logger for Morgan
const httpLogger = winston.createLogger({
    levels,
    format,
    transports: [
        new winston.transports.File({
            filename: path.join(logsDir, 'http.log'),
            format,
            maxsize: 5242880, // 5MB
            maxFiles: 5
        })
    ]
});

// Stream for Morgan
logger.stream = {
    write: (message) => {
        logger.http(message.trim());
    }
};

// Log unhandled errors
logger.exceptions.handle(
    new winston.transports.File({
        filename: path.join(logsDir, 'exceptions.log'),
        format,
        maxsize: 5242880, // 5MB
        maxFiles: 5
    })
);

// Helper functions for structured logging
const loggers = {
    // Main logger instance
    logger,
    
    // Log API request
    logRequest: (req, responseTime = null) => {
        const log = {
            method: req.method,
            url: req.originalUrl,
            ip: req.ip,
            userAgent: req.get('user-agent'),
            user: req.user ? req.user.email : 'anonymous',
            responseTime: responseTime ? `${responseTime}ms` : null
        };
        logger.http('API Request', log);
    },
    
    // Log database query
    logQuery: (query, params, duration) => {
        if (process.env.LOG_QUERIES === 'true') {
            logger.debug('Database Query', {
                query: query.substring(0, 200), // Truncate long queries
                paramCount: params ? params.length : 0,
                duration: `${duration}ms`
            });
        }
    },
    
    // Log payment transaction
    logPayment: (processor, type, amount, status, details = {}) => {
        logger.info('Payment Transaction', {
            processor,
            type,
            amount,
            currency: details.currency || 'USD',
            status,
            ...details
        });
    },
    
    // Log deployment
    logDeployment: (projectId, subdomain, status, details = {}) => {
        logger.info('Tool Deployment', {
            projectId,
            subdomain,
            status,
            ...details
        });
    },
    
    // Log security event
    logSecurity: (event, userId, details = {}) => {
        logger.warn('Security Event', {
            event,
            userId,
            timestamp: new Date().toISOString(),
            ...details
        });
    },
    
    // Log AI interaction
    logAI: (action, model, tokens, cost, details = {}) => {
        logger.info('AI Interaction', {
            action,
            model,
            tokens,
            cost,
            ...details
        });
    },
    
    // Log email
    logEmail: (to, subject, status, error = null) => {
        const level = status === 'sent' ? 'info' : 'error';
        logger[level]('Email', {
            to,
            subject,
            status,
            error: error ? error.message : null
        });
    },
    
    // Log analytics event
    logAnalytics: (eventType, userId, projectId, details = {}) => {
        logger.info('Analytics Event', {
            eventType,
            userId,
            projectId,
            ...details
        });
    },
    
    // Log error with context
    logError: (error, context = {}) => {
        logger.error('Application Error', {
            message: error.message,
            stack: error.stack,
            code: error.code,
            ...context
        });
    }
};

module.exports = loggers;
