/**
 * File Storage Service
 * Handles secure file storage, validation, and management for Prompt Engineer v1.5.0-beta
 */

const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { query, transaction } = require('../config/database');
const { logger } = require('../utils/logger');

// Base storage directory
const BASE_STORAGE_DIR = process.env.FILE_STORAGE_DIR || '/opt/prompt-machine/user-files';

// File type configurations
const FILE_TYPE_CONFIGS = {
    image: {
        extensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp'],
        mimeTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml', 'image/bmp'],
        maxSize: 10 * 1024 * 1024 // 10MB default
    },
    pdf: {
        extensions: ['.pdf'],
        mimeTypes: ['application/pdf'],
        maxSize: 20 * 1024 * 1024 // 20MB
    },
    video: {
        extensions: ['.mp4', '.webm', '.mov', '.avi'],
        mimeTypes: ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo'],
        maxSize: 100 * 1024 * 1024 // 100MB
    },
    document: {
        extensions: ['.txt', '.doc', '.docx', '.rtf', '.odt'],
        mimeTypes: ['text/plain', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/rtf', 'application/vnd.oasis.opendocument.text'],
        maxSize: 10 * 1024 * 1024 // 10MB
    },
    data: {
        extensions: ['.csv', '.json', '.xml', '.xlsx', '.xls'],
        mimeTypes: ['text/csv', 'application/json', 'application/xml', 'text/xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel'],
        maxSize: 10 * 1024 * 1024 // 10MB
    }
};

class FileStorageService {
    /**
     * Initialize storage directories
     */
    async initialize() {
        try {
            // Create base directory
            await fs.mkdir(BASE_STORAGE_DIR, { recursive: true, mode: 0o700 });

            // Create subdirectories
            const subdirs = ['uploads', 'downloads', 'generated', 'temp'];
            for (const subdir of subdirs) {
                await fs.mkdir(path.join(BASE_STORAGE_DIR, subdir), { recursive: true, mode: 0o700 });
            }

            logger.info('File storage directories initialized', { baseDir: BASE_STORAGE_DIR });
            return true;
        } catch (error) {
            logger.error('Failed to initialize storage directories:', error);
            throw new Error('Storage initialization failed');
        }
    }

    /**
     * Generate secure file path for user
     */
    generateFilePath(userId, category, originalFilename) {
        const uuid = crypto.randomUUID();
        const ext = path.extname(originalFilename).toLowerCase();
        const sanitizedName = this.sanitizeFilename(path.basename(originalFilename, ext));
        const filename = `${uuid}-${sanitizedName}${ext}`;

        return {
            relativePath: path.join(category, userId, filename),
            absolutePath: path.join(BASE_STORAGE_DIR, category, userId, filename),
            filename: filename,
            uuid: uuid
        };
    }

    /**
     * Sanitize filename to prevent security issues
     */
    sanitizeFilename(filename) {
        return filename
            .replace(/[^a-zA-Z0-9._-]/g, '_')
            .replace(/_{2,}/g, '_')
            .substring(0, 100);
    }

    /**
     * Calculate file checksum (SHA-256)
     */
    async calculateChecksum(filePath) {
        try {
            const fileBuffer = await fs.readFile(filePath);
            return crypto.createHash('sha256').update(fileBuffer).digest('hex');
        } catch (error) {
            logger.error('Failed to calculate checksum:', error);
            return null;
        }
    }

    /**
     * Detect media type from file
     */
    detectMediaType(mimeType, filename) {
        for (const [type, config] of Object.entries(FILE_TYPE_CONFIGS)) {
            if (config.mimeTypes.includes(mimeType)) {
                return type;
            }
        }

        // Fallback to extension check
        const ext = path.extname(filename).toLowerCase();
        for (const [type, config] of Object.entries(FILE_TYPE_CONFIGS)) {
            if (config.extensions.includes(ext)) {
                return type;
            }
        }

        return 'other';
    }

    /**
     * Validate file type and size
     */
    async validateFile(file, allowedTypes = [], maxSizeMb = null) {
        const errors = [];

        // Check file exists
        if (!file || !file.path) {
            errors.push('No file provided');
            return { valid: false, errors };
        }

        // Get file stats
        let stats;
        try {
            stats = await fs.stat(file.path);
        } catch (error) {
            errors.push('File not accessible');
            return { valid: false, errors };
        }

        // Validate size
        const maxSize = maxSizeMb ? maxSizeMb * 1024 * 1024 : 50 * 1024 * 1024;
        if (stats.size > maxSize) {
            errors.push(`File size exceeds limit of ${maxSizeMb || 50}MB`);
        }

        // Validate type if specified
        if (allowedTypes && allowedTypes.length > 0) {
            const ext = path.extname(file.originalname).toLowerCase();
            const mimeType = file.mimetype;

            let typeValid = false;
            for (const allowedType of allowedTypes) {
                const config = FILE_TYPE_CONFIGS[allowedType];
                if (config) {
                    if (config.extensions.includes(ext) || config.mimeTypes.includes(mimeType)) {
                        typeValid = true;
                        break;
                    }
                }
            }

            if (!typeValid) {
                errors.push(`File type not allowed. Allowed types: ${allowedTypes.join(', ')}`);
            }
        }

        return {
            valid: errors.length === 0,
            errors,
            size: stats.size,
            stats
        };
    }

    /**
     * Check user storage quota
     */
    async checkStorageQuota(userId, fileSize) {
        try {
            const result = await query(
                'SELECT check_user_storage_quota($1, $2) as has_quota',
                [userId, fileSize]
            );

            return result.rows[0]?.has_quota || false;
        } catch (error) {
            logger.error('Failed to check storage quota:', error);
            return false;
        }
    }

    /**
     * Store uploaded file
     */
    async storeFile(file, userId, options = {}) {
        const {
            category = 'upload',
            toolId = null,
            isTemporary = false,
            expiresInHours = 24,
            metadata = {}
        } = options;

        try {
            // Validate file
            const validation = await this.validateFile(
                file,
                options.allowedTypes,
                options.maxSizeMb
            );

            if (!validation.valid) {
                throw new Error(validation.errors.join(', '));
            }

            // Check storage quota
            const hasQuota = await this.checkStorageQuota(userId, validation.size);
            if (!hasQuota) {
                throw new Error('Storage quota exceeded');
            }

            // Generate secure path
            const { relativePath, absolutePath, filename } = this.generateFilePath(
                userId,
                category,
                file.originalname
            );

            // Create user directory
            await fs.mkdir(path.dirname(absolutePath), { recursive: true, mode: 0o700 });

            // Move file to storage
            await fs.rename(file.path, absolutePath);

            // Calculate checksum
            const checksum = await this.calculateChecksum(absolutePath);

            // Detect media type
            const mediaType = this.detectMediaType(file.mimetype, file.originalname);

            // Set expiration for temporary files
            let expiresAt = null;
            if (isTemporary) {
                expiresAt = new Date();
                expiresAt.setHours(expiresAt.getHours() + expiresInHours);
            }

            // Store in database
            const fileRecord = await query(
                `INSERT INTO user_files (
                    user_id, file_name, file_path, file_type, file_size,
                    mime_type, category, media_type, tool_id, is_temporary,
                    checksum, metadata, expires_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                RETURNING *`,
                [
                    userId,
                    file.originalname,
                    relativePath,
                    path.extname(file.originalname).substring(1),
                    validation.size,
                    file.mimetype,
                    category,
                    mediaType,
                    toolId,
                    isTemporary,
                    checksum,
                    JSON.stringify(metadata),
                    expiresAt
                ]
            );

            logger.info('File stored successfully', {
                userId,
                fileId: fileRecord.rows[0].id,
                filename: file.originalname,
                size: validation.size
            });

            return fileRecord.rows[0];
        } catch (error) {
            // Clean up file if it exists
            if (file.path) {
                try {
                    await fs.unlink(file.path);
                } catch (unlinkError) {
                    logger.error('Failed to clean up temp file:', unlinkError);
                }
            }

            logger.error('Failed to store file:', error);
            throw error;
        }
    }

    /**
     * Get file by ID with ownership verification
     */
    async getFile(fileId, userId, skipOwnershipCheck = false) {
        try {
            const result = await query(
                `SELECT * FROM user_files
                 WHERE id = $1 AND deleted_at IS NULL
                 ${skipOwnershipCheck ? '' : 'AND user_id = $2'}`,
                skipOwnershipCheck ? [fileId] : [fileId, userId]
            );

            if (result.rows.length === 0) {
                throw new Error('File not found or access denied');
            }

            return result.rows[0];
        } catch (error) {
            logger.error('Failed to get file:', error);
            throw error;
        }
    }

    /**
     * Get file absolute path
     */
    getAbsolutePath(relativePath) {
        return path.join(BASE_STORAGE_DIR, relativePath);
    }

    /**
     * List user files
     */
    async listUserFiles(userId, options = {}) {
        const {
            category = null,
            mediaType = null,
            toolId = null,
            limit = 50,
            offset = 0,
            sortBy = 'created_at',
            sortOrder = 'DESC'
        } = options;

        try {
            let whereConditions = ['user_id = $1', 'deleted_at IS NULL'];
            const params = [userId];
            let paramCount = 1;

            if (category) {
                paramCount++;
                whereConditions.push(`category = $${paramCount}`);
                params.push(category);
            }

            if (mediaType) {
                paramCount++;
                whereConditions.push(`media_type = $${paramCount}`);
                params.push(mediaType);
            }

            if (toolId) {
                paramCount++;
                whereConditions.push(`tool_id = $${paramCount}`);
                params.push(toolId);
            }

            const whereClause = whereConditions.join(' AND ');
            const validSortFields = ['created_at', 'file_name', 'file_size', 'download_count'];
            const sortField = validSortFields.includes(sortBy) ? sortBy : 'created_at';
            const order = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

            const filesResult = await query(
                `SELECT
                    id, file_name, file_type, file_size, mime_type,
                    category, media_type, tool_id, is_temporary,
                    download_count, created_at, expires_at, metadata
                 FROM user_files
                 WHERE ${whereClause}
                 ORDER BY ${sortField} ${order}
                 LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}`,
                [...params, limit, offset]
            );

            const countResult = await query(
                `SELECT COUNT(*) as total FROM user_files WHERE ${whereClause}`,
                params
            );

            return {
                files: filesResult.rows,
                total: parseInt(countResult.rows[0].total),
                limit,
                offset
            };
        } catch (error) {
            logger.error('Failed to list user files:', error);
            throw error;
        }
    }

    /**
     * Delete file (soft delete)
     */
    async deleteFile(fileId, userId, permanent = false) {
        try {
            const file = await this.getFile(fileId, userId);

            if (permanent) {
                // Delete physical file
                const absolutePath = this.getAbsolutePath(file.file_path);
                try {
                    await fs.unlink(absolutePath);
                } catch (unlinkError) {
                    logger.warn('Failed to delete physical file:', unlinkError);
                }

                // Delete from database
                await query('DELETE FROM user_files WHERE id = $1', [fileId]);
            } else {
                // Soft delete
                await query(
                    'UPDATE user_files SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1',
                    [fileId]
                );
            }

            logger.info('File deleted', { fileId, userId, permanent });
            return true;
        } catch (error) {
            logger.error('Failed to delete file:', error);
            throw error;
        }
    }

    /**
     * Update file access tracking
     */
    async trackFileAccess(fileId) {
        try {
            await query(
                `UPDATE user_files
                 SET download_count = download_count + 1,
                     last_accessed_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [fileId]
            );
        } catch (error) {
            logger.error('Failed to track file access:', error);
        }
    }

    /**
     * Get user file statistics
     */
    async getUserFileStats(userId) {
        try {
            const result = await query(
                'SELECT * FROM get_user_file_stats($1)',
                [userId]
            );

            return result.rows[0] || {
                total_files: 0,
                total_size_mb: 0,
                uploads_count: 0,
                downloads_count: 0,
                generated_count: 0,
                quota_mb: 100,
                quota_used_percent: 0
            };
        } catch (error) {
            logger.error('Failed to get file stats:', error);
            throw error;
        }
    }

    /**
     * Cleanup expired temporary files
     */
    async cleanupExpiredFiles() {
        try {
            // Get expired files
            const result = await query(
                `SELECT id, file_path FROM user_files
                 WHERE is_temporary = true
                   AND expires_at < CURRENT_TIMESTAMP
                   AND deleted_at IS NULL`
            );

            const expiredFiles = result.rows;
            let deletedCount = 0;

            // Delete physical files and mark as deleted
            for (const file of expiredFiles) {
                try {
                    const absolutePath = this.getAbsolutePath(file.file_path);
                    await fs.unlink(absolutePath);
                    await query(
                        'UPDATE user_files SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1',
                        [file.id]
                    );
                    deletedCount++;
                } catch (error) {
                    logger.warn('Failed to delete expired file:', { fileId: file.id, error });
                }
            }

            logger.info('Cleanup expired files completed', { deletedCount });
            return deletedCount;
        } catch (error) {
            logger.error('Failed to cleanup expired files:', error);
            throw error;
        }
    }
}

module.exports = new FileStorageService();
