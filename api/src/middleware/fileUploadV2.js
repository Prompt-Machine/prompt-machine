/**
 * File Upload Middleware v2
 * Enhanced file upload handling for Prompt Engineer v1.5.0-beta
 * Includes security validation, virus scanning placeholders, and quota checks
 */

const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const crypto = require('crypto');
const fileType = require('file-type');
const logger = require('../utils/logger');
const fileStorage = require('../services/fileStorage');

// Temporary upload directory
const TEMP_UPLOAD_DIR = process.env.TEMP_UPLOAD_DIR || '/tmp/prompt-machine-uploads';

// Maximum file size per tier (in bytes)
const MAX_FILE_SIZES = {
    free: 10 * 1024 * 1024,      // 10MB
    basic: 50 * 1024 * 1024,     // 50MB
    pro: 100 * 1024 * 1024,      // 100MB
    enterprise: 500 * 1024 * 1024 // 500MB
};

// Initialize temp directory
(async () => {
    try {
        await fs.mkdir(TEMP_UPLOAD_DIR, { recursive: true, mode: 0o700 });
    } catch (error) {
        logger.error('Failed to create temp upload directory:', error);
    }
})();

/**
 * Multer storage configuration
 */
const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
        try {
            // Create user-specific temp directory
            const userTempDir = path.join(TEMP_UPLOAD_DIR, req.user?.id || 'anonymous');
            await fs.mkdir(userTempDir, { recursive: true, mode: 0o700 });
            cb(null, userTempDir);
        } catch (error) {
            logger.error('Failed to create user temp directory:', error);
            cb(error);
        }
    },
    filename: (req, file, cb) => {
        // Generate unique filename
        const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
        const ext = path.extname(file.originalname);
        cb(null, `upload-${uniqueSuffix}${ext}`);
    }
});

/**
 * File filter for security validation
 */
const fileFilter = async (req, file, cb) => {
    try {
        // Get allowed file types from tool configuration or default
        const allowedTypes = req.body.allowedTypes
            ? JSON.parse(req.body.allowedTypes)
            : ['image', 'pdf', 'document', 'data'];

        // Validate MIME type
        const ext = path.extname(file.originalname).toLowerCase();
        let isAllowed = false;

        // Check against allowed types
        for (const type of allowedTypes) {
            const config = fileStorage.FILE_TYPE_CONFIGS?.[type];
            if (config) {
                if (
                    config.extensions?.includes(ext) ||
                    config.mimeTypes?.includes(file.mimetype)
                ) {
                    isAllowed = true;
                    break;
                }
            }
        }

        if (!isAllowed) {
            return cb(
                new Error(
                    `File type not allowed. Allowed types: ${allowedTypes.join(', ')}`
                ),
                false
            );
        }

        // Check for dangerous file extensions
        const dangerousExtensions = [
            '.exe',
            '.bat',
            '.cmd',
            '.sh',
            '.ps1',
            '.app',
            '.deb',
            '.rpm',
            '.dmg',
            '.pkg',
            '.msi',
            '.scr',
            '.vbs',
            '.jar'
        ];

        if (dangerousExtensions.includes(ext)) {
            return cb(new Error('Executable files are not allowed'), false);
        }

        cb(null, true);
    } catch (error) {
        logger.error('File filter error:', error);
        cb(error, false);
    }
};

/**
 * Get max file size for user tier
 */
function getMaxFileSize(userSubscription) {
    const tier = userSubscription?.plan?.slug || 'free';
    return MAX_FILE_SIZES[tier] || MAX_FILE_SIZES.free;
}

/**
 * Create multer instance with configuration
 */
function createUploadMiddleware(options = {}) {
    const {
        maxFiles = 5,
        fieldName = 'file'
    } = options;

    return multer({
        storage,
        fileFilter,
        limits: {
            fileSize: MAX_FILE_SIZES.enterprise, // Max possible, will be checked per user
            files: maxFiles
        }
    });
}

/**
 * Validate uploaded file with magic number check
 */
async function validateUploadedFile(filePath, declaredMimeType) {
    try {
        // Read file header to detect actual file type
        const detectedType = await fileType.fromFile(filePath);

        if (!detectedType) {
            // File type could not be detected - additional validation needed
            const stats = await fs.stat(filePath);
            if (stats.size === 0) {
                throw new Error('Empty file uploaded');
            }

            // For text-based files, verify they are actually text
            const buffer = await fs.readFile(filePath);
            const header = buffer.slice(0, Math.min(512, buffer.length));

            // Check for binary content (null bytes, control characters)
            for (let i = 0; i < header.length; i++) {
                const byte = header[i];
                // Allow: printable ASCII, tabs, newlines, carriage returns
                if (byte < 0x20 && byte !== 0x09 && byte !== 0x0A && byte !== 0x0D) {
                    throw new Error('Binary file detected but type could not be determined. For security, only known file types are allowed.');
                }
            }

            // Allow text-based MIME types only
            const allowedTextTypes = ['text/', 'application/json', 'application/xml', 'application/csv'];
            if (!allowedTextTypes.some(type => declaredMimeType.startsWith(type))) {
                throw new Error('File type could not be verified. For security, only files with detectable signatures or text files are allowed.');
            }

            logger.info('Text file validated', { declaredMimeType, size: stats.size });
            return true;
        }

        // Verify declared MIME type matches detected type
        if (detectedType.mime !== declaredMimeType) {
            logger.warn('File type mismatch detected', {
                declared: declaredMimeType,
                detected: detectedType.mime,
                filePath
            });

            // Allow if detected type is in same category
            const category = declaredMimeType.split('/')[0];
            const detectedCategory = detectedType.mime.split('/')[0];

            if (category !== detectedCategory) {
                throw new Error('File type mismatch detected. File may be malicious.');
            }
        }

        return true;
    } catch (error) {
        logger.error('File validation error:', error);
        throw error;
    }
}

/**
 * Virus scanning placeholder
 * In production, integrate with ClamAV or similar service
 */
async function scanFileForVirus(filePath) {
    // TODO: Integrate with ClamAV or cloud-based virus scanning service
    // For now, return clean status

    try {
        // Placeholder: Check file size is reasonable
        const stats = await fs.stat(filePath);
        if (stats.size > 500 * 1024 * 1024) {
            logger.warn('Unusually large file uploaded', { size: stats.size, filePath });
        }

        // Placeholder: Log scan request
        logger.info('Virus scan requested (placeholder)', { filePath });

        return {
            status: 'clean',
            scannedAt: new Date(),
            scanner: 'placeholder'
        };
    } catch (error) {
        logger.error('Virus scan error:', error);
        return {
            status: 'error',
            scannedAt: new Date(),
            error: error.message
        };
    }
}

/**
 * Process uploaded file middleware
 */
async function processUploadedFile(req, res, next) {
    try {
        if (!req.file && !req.files) {
            return next();
        }

        const files = req.files || [req.file];

        // Validate user quota
        const maxSize = getMaxFileSize(req.user?.subscription);

        for (const file of files) {
            // Check file size against user tier
            if (file.size > maxSize) {
                await fs.unlink(file.path);
                return res.status(400).json({
                    error: 'File too large',
                    message: `File size exceeds your plan limit of ${maxSize / 1024 / 1024}MB`,
                    maxSize: maxSize
                });
            }

            // Validate file type with magic number check
            try {
                await validateUploadedFile(file.path, file.mimetype);
            } catch (error) {
                await fs.unlink(file.path);
                return res.status(400).json({
                    error: 'Invalid file',
                    message: error.message
                });
            }

            // Scan for viruses
            const scanResult = await scanFileForVirus(file.path);
            if (scanResult.status === 'infected') {
                await fs.unlink(file.path);
                logger.warn('Infected file detected and removed', {
                    userId: req.user?.id,
                    filename: file.originalname
                });
                return res.status(400).json({
                    error: 'Security threat detected',
                    message: 'The uploaded file failed security screening'
                });
            }

            // Attach scan result to file object
            file.virusScan = scanResult;
        }

        next();
    } catch (error) {
        logger.error('File processing error:', error);

        // Clean up files
        const files = req.files || (req.file ? [req.file] : []);
        for (const file of files) {
            try {
                await fs.unlink(file.path);
            } catch (unlinkError) {
                logger.error('Failed to clean up file:', unlinkError);
            }
        }

        res.status(500).json({
            error: 'File processing failed',
            message: 'An error occurred while processing your file'
        });
    }
}

/**
 * Cleanup old temporary files
 */
async function cleanupTempFiles(maxAgeHours = 24) {
    try {
        const now = Date.now();
        const maxAge = maxAgeHours * 60 * 60 * 1000;

        const entries = await fs.readdir(TEMP_UPLOAD_DIR, { withFileTypes: true });

        let deletedCount = 0;
        for (const entry of entries) {
            if (entry.isDirectory()) {
                const dirPath = path.join(TEMP_UPLOAD_DIR, entry.name);
                const files = await fs.readdir(dirPath);

                for (const file of files) {
                    const filePath = path.join(dirPath, file);
                    const stats = await fs.stat(filePath);

                    if (now - stats.mtimeMs > maxAge) {
                        await fs.unlink(filePath);
                        deletedCount++;
                    }
                }

                // Remove empty directories
                const remainingFiles = await fs.readdir(dirPath);
                if (remainingFiles.length === 0) {
                    await fs.rmdir(dirPath);
                }
            }
        }

        if (deletedCount > 0) {
            logger.info('Cleaned up temporary files', { deletedCount });
        }

        return deletedCount;
    } catch (error) {
        logger.error('Temp file cleanup error:', error);
        return 0;
    }
}

// Schedule cleanup every 6 hours
setInterval(() => {
    cleanupTempFiles(24).catch(error => {
        logger.error('Scheduled cleanup error:', error);
    });
}, 6 * 60 * 60 * 1000);

module.exports = {
    createUploadMiddleware,
    processUploadedFile,
    validateUploadedFile,
    scanFileForVirus,
    cleanupTempFiles,
    MAX_FILE_SIZES
};
