// Secure File Upload Middleware
// Comprehensive file upload security with validation and sanitization

const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs').promises;
const { logger } = require('../utils/logger');
const { sanitizeFileName, validateFileType } = require('../utils/security');

// Configuration
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024; // 10MB default
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '../../../uploads');

// Allowed file types by category
const FILE_TYPE_CATEGORIES = {
    images: {
        mimetypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'],
        extensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp']
    },
    documents: {
        mimetypes: [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        ],
        extensions: ['.pdf', '.doc', '.docx', '.xls', '.xlsx']
    },
    text: {
        mimetypes: ['text/plain', 'text/csv', 'application/json'],
        extensions: ['.txt', '.csv', '.json']
    },
    archives: {
        mimetypes: ['application/zip', 'application/x-zip-compressed', 'application/x-tar', 'application/x-gzip'],
        extensions: ['.zip', '.tar', '.gz', '.tar.gz']
    }
};

// Dangerous file extensions to always block
const DANGEROUS_EXTENSIONS = [
    '.exe', '.bat', '.cmd', '.com', '.sh', '.bash',
    '.dll', '.scr', '.vbs', '.js', '.jar', '.app',
    '.deb', '.rpm', '.msi', '.pkg', '.dmg',
    '.php', '.php3', '.php4', '.php5', '.phtml',
    '.py', '.rb', '.pl', '.cgi', '.asp', '.aspx'
];

// Check for path traversal attempts
function isPathTraversal(filename) {
    const normalizedPath = path.normalize(filename);
    return normalizedPath.includes('..') || 
           normalizedPath.includes('~') ||
           normalizedPath.startsWith('/') ||
           normalizedPath.includes('\\');
}

// Check for dangerous patterns in filename
function hasDangerousPatterns(filename) {
    // Check for null bytes
    if (filename.includes('\x00')) return true;
    
    // Check for multiple extensions (e.g., file.jpg.exe)
    const extensions = filename.match(/\.[^.]+/g);
    if (extensions && extensions.length > 2) {
        // Allow for common double extensions like .tar.gz
        if (!filename.endsWith('.tar.gz')) {
            return true;
        }
    }
    
    // Check for dangerous extensions
    const lowerFilename = filename.toLowerCase();
    for (const ext of DANGEROUS_EXTENSIONS) {
        if (lowerFilename.endsWith(ext) || lowerFilename.includes(ext + '.')) {
            return true;
        }
    }
    
    // Check for special characters that might cause issues
    const dangerousChars = /[<>:"|?*\x00-\x1f]/;
    if (dangerousChars.test(filename)) {
        return true;
    }
    
    return false;
}

// Generate secure filename
function generateSecureFilename(originalName) {
    const ext = path.extname(originalName).toLowerCase();
    const timestamp = Date.now();
    const randomBytes = crypto.randomBytes(16).toString('hex');
    const sanitizedBase = sanitizeFileName(path.basename(originalName, ext));
    
    // Limit filename length
    const maxBaseLength = 50;
    const truncatedBase = sanitizedBase.slice(0, maxBaseLength);
    
    return `${truncatedBase}_${timestamp}_${randomBytes}${ext}`;
}

// Validate file size
function validateFileSize(size, maxSize = MAX_FILE_SIZE) {
    if (size > maxSize) {
        throw new Error(`File size exceeds maximum allowed size of ${maxSize / (1024 * 1024)}MB`);
    }
    return true;
}

// Create multer storage configuration
const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
        try {
            // Create upload directory if it doesn't exist
            await fs.mkdir(UPLOAD_DIR, { recursive: true });
            
            // Create subdirectory based on date for organization
            const dateDir = new Date().toISOString().split('T')[0];
            const fullPath = path.join(UPLOAD_DIR, dateDir);
            await fs.mkdir(fullPath, { recursive: true });
            
            cb(null, fullPath);
        } catch (error) {
            logger.error('Failed to create upload directory:', error);
            cb(error);
        }
    },
    filename: (req, file, cb) => {
        try {
            // Check for path traversal
            if (isPathTraversal(file.originalname)) {
                return cb(new Error('Invalid filename: path traversal detected'));
            }
            
            // Check for dangerous patterns
            if (hasDangerousPatterns(file.originalname)) {
                return cb(new Error('Invalid filename: dangerous pattern detected'));
            }
            
            // Generate secure filename
            const secureFilename = generateSecureFilename(file.originalname);
            
            // Store original filename in request for reference
            if (!req.uploadedFiles) req.uploadedFiles = [];
            req.uploadedFiles.push({
                originalName: file.originalname,
                secureFilename: secureFilename,
                mimetype: file.mimetype
            });
            
            cb(null, secureFilename);
        } catch (error) {
            logger.error('Filename generation error:', error);
            cb(error);
        }
    }
});

// File filter function
function fileFilter(allowedCategories = ['images']) {
    return (req, file, cb) => {
        try {
            // Get allowed types based on categories
            let allowedMimetypes = [];
            let allowedExtensions = [];
            
            for (const category of allowedCategories) {
                if (FILE_TYPE_CATEGORIES[category]) {
                    allowedMimetypes.push(...FILE_TYPE_CATEGORIES[category].mimetypes);
                    allowedExtensions.push(...FILE_TYPE_CATEGORIES[category].extensions);
                }
            }
            
            // Validate mimetype
            if (!validateFileType(file.mimetype, allowedMimetypes)) {
                return cb(new Error(`Invalid file type. Allowed types: ${allowedMimetypes.join(', ')}`));
            }
            
            // Validate extension
            const ext = path.extname(file.originalname).toLowerCase();
            if (!allowedExtensions.includes(ext)) {
                return cb(new Error(`Invalid file extension. Allowed extensions: ${allowedExtensions.join(', ')}`));
            }
            
            // Additional security checks
            if (hasDangerousPatterns(file.originalname)) {
                return cb(new Error('File contains dangerous patterns'));
            }
            
            cb(null, true);
        } catch (error) {
            logger.error('File filter error:', error);
            cb(error);
        }
    };
}

// Create upload middleware for different scenarios
const uploadMiddleware = {
    // Single image upload
    singleImage: multer({
        storage: storage,
        limits: {
            fileSize: MAX_FILE_SIZE,
            files: 1,
            fields: 10,
            headerPairs: 100
        },
        fileFilter: fileFilter(['images'])
    }).single('image'),
    
    // Multiple images upload (max 10)
    multipleImages: multer({
        storage: storage,
        limits: {
            fileSize: MAX_FILE_SIZE,
            files: 10,
            fields: 10,
            headerPairs: 100
        },
        fileFilter: fileFilter(['images'])
    }).array('images', 10),
    
    // Document upload
    singleDocument: multer({
        storage: storage,
        limits: {
            fileSize: MAX_FILE_SIZE * 2, // Allow larger size for documents
            files: 1,
            fields: 10,
            headerPairs: 100
        },
        fileFilter: fileFilter(['documents', 'text'])
    }).single('document'),
    
    // Avatar upload (stricter limits)
    avatar: multer({
        storage: storage,
        limits: {
            fileSize: 5 * 1024 * 1024, // 5MB for avatars
            files: 1,
            fields: 5,
            headerPairs: 50
        },
        fileFilter: fileFilter(['images'])
    }).single('avatar'),
    
    // Mixed file upload with fields
    mixed: multer({
        storage: storage,
        limits: {
            fileSize: MAX_FILE_SIZE,
            files: 5,
            fields: 20,
            headerPairs: 100
        },
        fileFilter: fileFilter(['images', 'documents', 'text'])
    }).fields([
        { name: 'logo', maxCount: 1 },
        { name: 'documents', maxCount: 5 },
        { name: 'screenshots', maxCount: 10 }
    ])
};

// Post-upload validation middleware
async function postUploadValidation(req, res, next) {
    try {
        // Check if files were uploaded
        const files = req.file ? [req.file] : 
                     req.files ? (Array.isArray(req.files) ? req.files : Object.values(req.files).flat()) : 
                     [];
        
        if (files.length === 0) {
            return next();
        }
        
        // Additional validation for each file
        for (const file of files) {
            // Verify file actually exists
            try {
                await fs.access(file.path);
            } catch (error) {
                logger.error(`Uploaded file not found: ${file.path}`);
                await cleanupFile(file.path);
                return res.status(500).json({
                    error: 'File upload failed',
                    message: 'File validation failed'
                });
            }
            
            // Check actual file size on disk
            const stats = await fs.stat(file.path);
            if (stats.size !== file.size) {
                logger.warn(`File size mismatch: reported ${file.size}, actual ${stats.size}`);
                await cleanupFile(file.path);
                return res.status(400).json({
                    error: 'File validation failed',
                    message: 'File size verification failed'
                });
            }
            
            // Log successful upload
            logger.info(`File uploaded: ${file.filename}, size: ${file.size}, type: ${file.mimetype}`);
        }
        
        next();
    } catch (error) {
        logger.error('Post-upload validation error:', error);
        
        // Cleanup any uploaded files on error
        const files = req.file ? [req.file] : 
                     req.files ? (Array.isArray(req.files) ? req.files : Object.values(req.files).flat()) : 
                     [];
        
        for (const file of files) {
            await cleanupFile(file.path);
        }
        
        res.status(500).json({
            error: 'File validation failed',
            message: 'An error occurred during file validation'
        });
    }
}

// Cleanup helper function
async function cleanupFile(filepath) {
    try {
        await fs.unlink(filepath);
        logger.info(`Cleaned up file: ${filepath}`);
    } catch (error) {
        logger.error(`Failed to cleanup file ${filepath}:`, error);
    }
}

// Error handling middleware for multer
function handleMulterError(err, req, res, next) {
    if (err instanceof multer.MulterError) {
        let message = 'File upload error';
        
        switch (err.code) {
            case 'LIMIT_FILE_SIZE':
                message = `File size exceeds maximum allowed size of ${MAX_FILE_SIZE / (1024 * 1024)}MB`;
                break;
            case 'LIMIT_FILE_COUNT':
                message = 'Too many files uploaded';
                break;
            case 'LIMIT_FIELD_COUNT':
                message = 'Too many fields in request';
                break;
            case 'LIMIT_UNEXPECTED_FILE':
                message = 'Unexpected file field';
                break;
        }
        
        logger.warn(`Multer error: ${err.code} - ${message}`);
        return res.status(400).json({
            error: 'Upload failed',
            message: message
        });
    } else if (err) {
        logger.error('File upload error:', err);
        return res.status(400).json({
            error: 'Upload failed',
            message: err.message || 'File upload failed'
        });
    }
    
    next();
}

// Create custom upload middleware with all security features
function createSecureUpload(options = {}) {
    const {
        type = 'singleImage',
        categories = ['images'],
        maxSize = MAX_FILE_SIZE,
        fieldName = 'file'
    } = options;
    
    const multerConfig = {
        storage: storage,
        limits: {
            fileSize: maxSize,
            files: type.includes('multiple') ? 10 : 1,
            fields: 20,
            headerPairs: 100
        },
        fileFilter: fileFilter(categories)
    };
    
    let uploadHandler;
    
    switch (type) {
        case 'single':
            uploadHandler = multer(multerConfig).single(fieldName);
            break;
        case 'multiple':
            uploadHandler = multer(multerConfig).array(fieldName, 10);
            break;
        case 'fields':
            uploadHandler = multer(multerConfig).fields(options.fields || []);
            break;
        default:
            uploadHandler = multer(multerConfig).single(fieldName);
    }
    
    return [uploadHandler, handleMulterError, postUploadValidation];
}

module.exports = {
    uploadMiddleware,
    postUploadValidation,
    handleMulterError,
    createSecureUpload,
    generateSecureFilename,
    cleanupFile,
    UPLOAD_DIR,
    FILE_TYPE_CATEGORIES
};