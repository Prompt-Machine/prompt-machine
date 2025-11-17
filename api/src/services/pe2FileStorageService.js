/**
 * PE2 File Storage Service
 * Handles saving PE2-generated files to user's Saved Files module
 * Integrates with existing file storage and database systems
 * Prompt Machine v4.0.0
 */

const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { query } = require('../config/database');
const { logger } = require('../utils/logger');

class Pe2FileStorageService {
    constructor() {
        this.storageDir = process.env.FILE_STORAGE_DIR || '/opt/prompt-machine/user-files';
    }

    /**
     * Save a PE2-generated file to user's Saved Files
     * @param {Object} options - Save options
     * @param {string} options.userId - User ID (UUID)
     * @param {number} options.projectId - PE2 Project ID
     * @param {string} options.projectName - Name of the PE2 tool
     * @param {string} options.fileType - Type of file (pdf, image, etc.)
     * @param {Buffer|string} options.fileData - File data or path to existing file
     * @param {string} options.filename - Original or desired filename
     * @param {Object} options.metadata - Additional metadata
     * @param {Object} options.inputs - User inputs that generated this file
     * @returns {Promise<Object>} - Saved file record
     */
    async saveToUserFiles(options) {
        const {
            userId,
            projectId,
            projectName,
            fileType,
            fileData,
            filename,
            metadata = {},
            inputs = {}
        } = options;

        try {
            // Check if user has storage capacity
            const hasCapacity = await this.checkStorageCapacity(userId, fileData);
            if (!hasCapacity) {
                throw new Error('Storage quota exceeded. Please upgrade your plan or delete some files.');
            }

            // Determine file path and size
            let absolutePath;
            let fileSize;
            let shouldCopyFile = false;

            if (Buffer.isBuffer(fileData)) {
                // File data provided as buffer - need to save it
                const timestamp = Date.now();
                const randomStr = crypto.randomBytes(4).toString('hex');
                const ext = this.getFileExtension(fileType);
                const newFilename = `pe2-${projectId}-${timestamp}-${randomStr}${ext}`;
                const relativePath = path.join('saved', userId, newFilename);
                absolutePath = path.join(this.storageDir, relativePath);

                // Ensure directory exists
                const dir = path.dirname(absolutePath);
                await fs.mkdir(dir, { recursive: true, mode: 0o700 });

                // Write file
                await fs.writeFile(absolutePath, fileData);
                fileSize = fileData.length;
            } else if (typeof fileData === 'string') {
                // File path provided - check if it exists
                const stats = await fs.stat(fileData);
                fileSize = stats.size;

                // If file is in temp directory, copy it to saved directory
                if (fileData.includes('/generated/')) {
                    shouldCopyFile = true;
                    const timestamp = Date.now();
                    const randomStr = crypto.randomBytes(4).toString('hex');
                    const ext = path.extname(fileData);
                    const newFilename = `pe2-${projectId}-${timestamp}-${randomStr}${ext}`;
                    const relativePath = path.join('saved', userId, newFilename);
                    absolutePath = path.join(this.storageDir, relativePath);

                    // Ensure directory exists
                    const dir = path.dirname(absolutePath);
                    await fs.mkdir(dir, { recursive: true, mode: 0o700 });

                    // Copy file
                    await fs.copyFile(fileData, absolutePath);
                } else {
                    absolutePath = fileData;
                }
            } else {
                throw new Error('Invalid file data provided');
            }

            // Get relative path for database
            const relativePath = absolutePath.replace(this.storageDir, '').replace(/^\//, '');

            // Determine mime type
            const mimeType = this.getMimeType(fileType);

            // Generate share token if needed
            const shareToken = metadata.isPublic ? await this.generateShareToken() : null;

            // Save to database using generated_files table
            const result = await query(`
                INSERT INTO generated_files (
                    user_id,
                    project_id,
                    file_type,
                    file_path,
                    file_size_bytes,
                    original_filename,
                    mime_type,
                    metadata,
                    is_public,
                    share_token
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                RETURNING *
            `, [
                userId,
                null, // project_id is UUID in generated_files, we'll store PE2 project_id in metadata
                fileType,
                relativePath,
                fileSize,
                filename,
                mimeType,
                JSON.stringify({
                    ...metadata,
                    pe2_project_id: projectId,
                    pe2_project_name: projectName,
                    pe2_inputs: inputs,
                    source: 'pe2',
                    generated_at: new Date().toISOString()
                }),
                metadata.isPublic || false,
                shareToken
            ]);

            const savedFile = result.rows[0];

            logger.info('PE2 file saved to user files', {
                userId,
                projectId,
                fileId: savedFile.id,
                fileType,
                fileSize
            });

            return {
                id: savedFile.id,
                filename: savedFile.original_filename,
                filePath: savedFile.file_path,
                absolutePath,
                fileSize: savedFile.file_size_bytes,
                fileType: savedFile.file_type,
                mimeType: savedFile.mime_type,
                shareToken: savedFile.share_token,
                shareUrl: shareToken ? `/api/pe2-runtime/download/${shareToken}` : null,
                createdAt: savedFile.created_at,
                metadata: savedFile.metadata
            };

        } catch (error) {
            logger.error('PE2 file storage error:', error);
            throw new Error(`Failed to save file: ${error.message}`);
        }
    }

    /**
     * Check if user has sufficient storage capacity
     * @param {string} userId - User ID
     * @param {Buffer|string} fileData - File data or path
     * @returns {Promise<boolean>} - Whether user has capacity
     */
    async checkStorageCapacity(userId, fileData) {
        try {
            let fileSize;
            if (Buffer.isBuffer(fileData)) {
                fileSize = fileData.length;
            } else if (typeof fileData === 'string') {
                const stats = await fs.stat(fileData);
                fileSize = stats.size;
            } else {
                return false;
            }

            // Check using database function
            const result = await query(
                'SELECT check_user_storage_capacity($1, $2) as has_capacity',
                [userId, fileSize]
            );

            return result.rows[0].has_capacity;

        } catch (error) {
            logger.error('Storage capacity check error:', error);
            // If function doesn't exist, allow the operation (backward compatibility)
            return true;
        }
    }

    /**
     * Get user's storage summary
     * @param {string} userId - User ID
     * @returns {Promise<Object>} - Storage summary
     */
    async getUserStorageSummary(userId) {
        try {
            const result = await query(`
                SELECT
                    storage_quota_bytes,
                    storage_used_bytes,
                    storage_quota_bytes - COALESCE(storage_used_bytes, 0) as storage_available_bytes,
                    ROUND((COALESCE(storage_used_bytes, 0)::NUMERIC / storage_quota_bytes::NUMERIC) * 100, 2) as storage_used_percent
                FROM users
                WHERE id = $1
            `, [userId]);

            if (result.rows.length === 0) {
                throw new Error('User not found');
            }

            const user = result.rows[0];

            // Get file counts
            const filesResult = await query(`
                SELECT
                    COUNT(*)::INTEGER as total_files,
                    COUNT(*) FILTER (WHERE file_type = 'pdf')::INTEGER as pdf_files,
                    COUNT(*) FILTER (WHERE file_type = 'image')::INTEGER as image_files,
                    COUNT(*) FILTER (WHERE metadata->>'source' = 'pe2')::INTEGER as pe2_files
                FROM generated_files
                WHERE user_id = $1
            `, [userId]);

            const files = filesResult.rows[0];

            return {
                quotaBytes: user.storage_quota_bytes || 10485760, // 10MB default
                usedBytes: user.storage_used_bytes || 0,
                availableBytes: user.storage_available_bytes || 10485760,
                usedPercent: parseFloat(user.storage_used_percent) || 0,
                totalFiles: files.total_files || 0,
                pdfFiles: files.pdf_files || 0,
                imageFiles: files.image_files || 0,
                pe2Files: files.pe2_files || 0
            };

        } catch (error) {
            logger.error('Storage summary error:', error);
            throw error;
        }
    }

    /**
     * Get user's PE2-generated files
     * @param {string} userId - User ID
     * @param {Object} filters - Filter options
     * @returns {Promise<Array>} - List of files
     */
    async getUserPE2Files(userId, filters = {}) {
        try {
            const { fileType, projectId, limit = 50, offset = 0 } = filters;

            let whereConditions = ["user_id = $1", "metadata->>'source' = 'pe2'"];
            const params = [userId];
            let paramIndex = 2;

            if (fileType) {
                whereConditions.push(`file_type = $${paramIndex}`);
                params.push(fileType);
                paramIndex++;
            }

            if (projectId) {
                whereConditions.push(`metadata->>'pe2_project_id' = $${paramIndex}`);
                params.push(projectId.toString());
                paramIndex++;
            }

            params.push(limit, offset);

            const result = await query(`
                SELECT
                    id,
                    file_type,
                    original_filename,
                    file_size_bytes,
                    mime_type,
                    metadata,
                    created_at,
                    download_count,
                    is_public,
                    share_token
                FROM generated_files
                WHERE ${whereConditions.join(' AND ')}
                ORDER BY created_at DESC
                LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
            `, params);

            return result.rows.map(row => ({
                id: row.id,
                fileType: row.file_type,
                filename: row.original_filename,
                fileSize: row.file_size_bytes,
                mimeType: row.mime_type,
                metadata: row.metadata,
                createdAt: row.created_at,
                downloadCount: row.download_count,
                isPublic: row.is_public,
                shareToken: row.share_token,
                downloadUrl: `/api/pe2-runtime/download/${row.id}`,
                shareUrl: row.share_token ? `/api/pe2-runtime/download/${row.share_token}` : null
            }));

        } catch (error) {
            logger.error('Get PE2 files error:', error);
            throw error;
        }
    }

    /**
     * Delete a user's PE2 file
     * @param {string} userId - User ID
     * @param {string} fileId - File ID
     * @returns {Promise<boolean>} - Success status
     */
    async deleteUserFile(userId, fileId) {
        try {
            // Get file info
            const fileResult = await query(
                'SELECT file_path FROM generated_files WHERE id = $1 AND user_id = $2',
                [fileId, userId]
            );

            if (fileResult.rows.length === 0) {
                throw new Error('File not found or access denied');
            }

            const filePath = path.join(this.storageDir, fileResult.rows[0].file_path);

            // Delete from database (trigger will update storage usage)
            await query('DELETE FROM generated_files WHERE id = $1', [fileId]);

            // Delete physical file
            try {
                await fs.unlink(filePath);
            } catch (fsError) {
                logger.warn('Physical file deletion failed:', fsError);
                // Continue anyway - database record is deleted
            }

            logger.info('PE2 file deleted', { userId, fileId });
            return true;

        } catch (error) {
            logger.error('Delete file error:', error);
            throw error;
        }
    }

    /**
     * Get file extension for file type
     * @param {string} fileType - File type
     * @returns {string} - File extension
     */
    getFileExtension(fileType) {
        const extensions = {
            pdf: '.pdf',
            image: '.png',
            jpeg: '.jpg',
            jpg: '.jpg',
            png: '.png',
            gif: '.gif',
            zip: '.zip',
            json: '.json'
        };
        return extensions[fileType] || '.bin';
    }

    /**
     * Get MIME type for file type
     * @param {string} fileType - File type
     * @returns {string} - MIME type
     */
    getMimeType(fileType) {
        const mimeTypes = {
            pdf: 'application/pdf',
            image: 'image/png',
            png: 'image/png',
            jpg: 'image/jpeg',
            jpeg: 'image/jpeg',
            gif: 'image/gif',
            zip: 'application/zip',
            json: 'application/json'
        };
        return mimeTypes[fileType] || 'application/octet-stream';
    }

    /**
     * Generate unique share token
     * @returns {Promise<string>} - Share token
     */
    async generateShareToken() {
        try {
            const result = await query('SELECT generate_share_token() as token');
            return result.rows[0].token;
        } catch (error) {
            // If function doesn't exist, generate manually
            return crypto.randomBytes(16).toString('hex');
        }
    }

    /**
     * Get file by share token
     * @param {string} token - Share token
     * @returns {Promise<Object>} - File info
     */
    async getFileByShareToken(token) {
        try {
            const result = await query(`
                SELECT
                    id,
                    user_id,
                    file_type,
                    file_path,
                    original_filename,
                    mime_type,
                    metadata,
                    is_public
                FROM generated_files
                WHERE share_token = $1
            `, [token]);

            if (result.rows.length === 0) {
                throw new Error('File not found');
            }

            const file = result.rows[0];

            if (!file.is_public) {
                throw new Error('File is not public');
            }

            // Increment download count
            await query(
                'UPDATE generated_files SET download_count = download_count + 1 WHERE id = $1',
                [file.id]
            );

            return {
                id: file.id,
                filename: file.original_filename,
                filePath: path.join(this.storageDir, file.file_path),
                mimeType: file.mime_type,
                metadata: file.metadata
            };

        } catch (error) {
            logger.error('Get file by share token error:', error);
            throw error;
        }
    }

    /**
     * Get file by ID (for authenticated users)
     * @param {string} userId - User ID
     * @param {string} fileId - File ID
     * @returns {Promise<Object>} - File info
     */
    async getFileById(userId, fileId) {
        try {
            const result = await query(`
                SELECT
                    id,
                    file_type,
                    file_path,
                    original_filename,
                    mime_type,
                    metadata
                FROM generated_files
                WHERE id = $1 AND user_id = $2
            `, [fileId, userId]);

            if (result.rows.length === 0) {
                throw new Error('File not found or access denied');
            }

            const file = result.rows[0];

            // Increment download count
            await query(
                'UPDATE generated_files SET download_count = download_count + 1 WHERE id = $1',
                [file.id]
            );

            return {
                id: file.id,
                filename: file.original_filename,
                filePath: path.join(this.storageDir, file.file_path),
                mimeType: file.mime_type,
                metadata: file.metadata
            };

        } catch (error) {
            logger.error('Get file by ID error:', error);
            throw error;
        }
    }
}

module.exports = new Pe2FileStorageService();
