// Error Handler Middleware
// Centralized error handling for the application

const { logger } = require('../utils/logger');

// Custom error class for application errors
class AppError extends Error {
    constructor(message, statusCode, code = null) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}

// Async error wrapper to catch async route errors
const asyncHandler = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};

// Main error handler middleware
function errorHandler(err, req, res, next) {
    // Set default values
    err.statusCode = err.statusCode || 500;
    err.status = err.status || 'error';
    
    // Log error
    if (err.statusCode >= 500) {
        logger.error('Server error:', {
            error: err.message,
            stack: err.stack,
            url: req.originalUrl,
            method: req.method,
            ip: req.ip,
            user: req.user ? req.user.email : 'anonymous'
        });
    } else {
        logger.warn('Client error:', {
            error: err.message,
            url: req.originalUrl,
            method: req.method,
            statusCode: err.statusCode,
            user: req.user ? req.user.email : 'anonymous'
        });
    }
    
    // Handle different error types
    if (err.name === 'ValidationError') {
        err.statusCode = 400;
        err.message = 'Validation error';
    }
    
    if (err.name === 'CastError') {
        err.statusCode = 400;
        err.message = 'Invalid ID format';
    }
    
    if (err.name === 'JsonWebTokenError') {
        err.statusCode = 401;
        err.message = 'Invalid token';
    }
    
    if (err.name === 'TokenExpiredError') {
        err.statusCode = 401;
        err.message = 'Token expired';
    }
    
    if (err.code === '23505') { // PostgreSQL unique violation
        err.statusCode = 409;
        err.message = 'Duplicate value error';
    }
    
    if (err.code === '23503') { // PostgreSQL foreign key violation
        err.statusCode = 400;
        err.message = 'Referenced resource not found';
    }
    
    // Send error response
    const response = {
        error: err.status || 'error',
        message: err.message,
        timestamp: new Date().toISOString()
    };
    
    // Add stack trace in development
    if (process.env.NODE_ENV === 'development') {
        response.stack = err.stack;
        response.details = err;
    }
    
    // Add error code if available
    if (err.code) {
        response.code = err.code;
    }

    // Guard against sending response if headers already sent
    if (res.headersSent) {
        return next(err);
    }

    res.status(err.statusCode).json(response);
}

// Handle 404 errors
function notFound(req, res, next) {
    const err = new AppError(`Not found - ${req.originalUrl}`, 404, 'NOT_FOUND');
    next(err);
}

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
    logger.error('UNCAUGHT EXCEPTION! Shutting down...', err);
    process.exit(1);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
    logger.error('UNHANDLED REJECTION! Shutting down...', err);
    process.exit(1);
});

module.exports = {
    AppError,
    asyncHandler,
    errorHandler,
    notFound
};
