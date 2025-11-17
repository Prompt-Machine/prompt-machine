/**
 * User Storage API Routes
 * Manages user-generated files (PDFs, images, templates)
 * v1.5.0-beta - Prompt Machine
 */

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs').promises;
const { query, transaction } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const crypto = require('crypto');

// Storage directory
const STORAGE_BASE_DIR = process.env.FILE_STORAGE_DIR || '/opt/prompt-machine/user-files';

/**
 * GET /api/storage/files
 * List user's generated files with pagination
 */
router.get('/files', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { limit = 50, offset = 0, file_type, sort = 'created_at' } = req.query;

        let whereClause = 'WHERE user_id = $1';
        const params = [userId];

        // Filter by file type
        if (file_type) {
            params.push(file_type);
            whereClause += ` AND file_type = $${params.length}`;
        }

        // Get files
        const result = await query(`
            SELECT
                id,
                project_id,
                file_type,
                original_filename,
                file_size_bytes,
                mime_type,
                metadata,
                created_at,
                expires_at,
                download_count,
                is_public,
                share_token
            FROM generated_files
            ${whereClause}
            ORDER BY ${sort === 'size' ? 'file_size_bytes DESC' : 'created_at DESC'}
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `, [...params, limit, offset]);

        // Get total count
        const countResult = await query(`
            SELECT COUNT(*)::INTEGER AS total
            FROM generated_files
            ${whereClause}
        `, params);

        // Get user storage info
        const storageResult = await query(`
            SELECT
                storage_quota_mb,
                storage_used_mb
            FROM users
            WHERE id = $1
        `, [userId]);

        const storageInfo = storageResult.rows[0];

        res.json({
            success: true,
            files: result.rows,
            total: countResult.rows[0].total,
            limit: parseInt(limit),
            offset: parseInt(offset),
            storage: {
                quota_bytes: (storageInfo.storage_quota_mb || 10) * 1024 * 1024,
                used_bytes: Math.round((storageInfo.storage_used_mb || 0) * 1024 * 1024),
                available_bytes: Math.round(((storageInfo.storage_quota_mb || 10) - (storageInfo.storage_used_mb || 0)) * 1024 * 1024),
                used_percent: storageInfo.storage_quota_mb ? Math.round((storageInfo.storage_used_mb / storageInfo.storage_quota_mb) * 100) : 0
            }
        });

    } catch (error) {
        logger.error('Error listing user files:', error);
        res.status(500).json({
            error: 'Failed to list files',
            message: 'Could not retrieve your files'
        });
    }
});

/**
 * GET /api/storage/download/:id
 * Download a user's generated file
 */
router.get('/download/:id', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        // Get file record
        const result = await query(`
            SELECT * FROM generated_files
            WHERE id = $1 AND user_id = $2
        `, [id, userId]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'File not found',
                message: 'The requested file does not exist or you do not have access'
            });
        }

        const file = result.rows[0];
        const filePath = path.join(STORAGE_BASE_DIR, file.file_path);

        // Check if file exists
        try {
            await fs.access(filePath);
        } catch {
            logger.error(`File not found on disk: ${filePath}`);
            return res.status(404).json({
                error: 'File not found on disk',
                message: 'The file has been deleted or moved'
            });
        }

        // Increment download count
        await query(`
            UPDATE generated_files
            SET download_count = download_count + 1
            WHERE id = $1
        `, [id]);

        // Send file
        res.download(filePath, file.original_filename, (err) => {
            if (err) {
                logger.error('Error sending file:', err);
                if (!res.headersSent) {
                    res.status(500).json({
                        error: 'Download failed',
                        message: 'Failed to download file'
                    });
                }
            }
        });

    } catch (error) {
        logger.error('Error downloading file:', error);
        res.status(500).json({
            error: 'Download failed',
            message: 'Could not download the file'
        });
    }
});

/**
 * DELETE /api/storage/files/:id
 * Delete a user's generated file
 */
router.delete('/files/:id', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        // Get file record
        const result = await query(`
            SELECT * FROM generated_files
            WHERE id = $1 AND user_id = $2
        `, [id, userId]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'File not found',
                message: 'The requested file does not exist or you do not have access'
            });
        }

        const file = result.rows[0];
        const filePath = path.join(STORAGE_BASE_DIR, file.file_path);

        // Delete file from disk
        try {
            await fs.unlink(filePath);
        } catch (err) {
            logger.warn(`Could not delete file from disk: ${filePath}`, err);
            // Continue anyway to remove database record
        }

        // Delete from database (trigger will update user storage)
        await query(`
            DELETE FROM generated_files
            WHERE id = $1
        `, [id]);

        // Update user storage usage
        await query(`
            UPDATE users
            SET storage_used_mb = GREATEST(0, COALESCE(storage_used_mb, 0) - $1)
            WHERE id = $2
        `, [file.file_size_bytes / (1024 * 1024), userId]);

        logger.info(`File deleted: ${id} by user ${userId}`);

        res.json({
            success: true,
            message: 'File deleted successfully'
        });

    } catch (error) {
        logger.error('Error deleting file:', error);
        res.status(500).json({
            error: 'Delete failed',
            message: 'Could not delete the file'
        });
    }
});

/**
 * GET /api/storage/quota
 * Get user's storage quota and usage
 */
router.get('/quota', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;

        // Get storage info with file breakdown
        const result = await query(`
            SELECT
                u.storage_quota_mb,
                u.storage_used_mb,
                COUNT(gf.id)::INTEGER AS total_files,
                COUNT(gf.id) FILTER (WHERE gf.file_type = 'pdf')::INTEGER AS pdf_files,
                COUNT(gf.id) FILTER (WHERE gf.file_type = 'image')::INTEGER AS image_files,
                COALESCE(SUM(gf.file_size_bytes) FILTER (WHERE gf.file_type = 'pdf'), 0)::BIGINT AS pdf_bytes,
                COALESCE(SUM(gf.file_size_bytes) FILTER (WHERE gf.file_type = 'image'), 0)::BIGINT AS image_bytes
            FROM users u
            LEFT JOIN generated_files gf ON gf.user_id = u.id
            WHERE u.id = $1
            GROUP BY u.id, u.storage_quota_mb, u.storage_used_mb
        `, [userId]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'User not found',
                message: 'Could not find user information'
            });
        }

        const data = result.rows[0];
        const quotaBytes = (data.storage_quota_mb || 10) * 1024 * 1024;
        const usedBytes = Math.round((data.storage_used_mb || 0) * 1024 * 1024);

        res.json({
            success: true,
            storage: {
                quota_bytes: quotaBytes,
                quota_mb: data.storage_quota_mb || 10,
                used_bytes: usedBytes,
                used_mb: parseFloat((usedBytes / (1024 * 1024)).toFixed(2)),
                available_bytes: quotaBytes - usedBytes,
                available_mb: parseFloat(((quotaBytes - usedBytes) / (1024 * 1024)).toFixed(2)),
                used_percent: Math.round((usedBytes / quotaBytes) * 100)
            },
            files: {
                total: data.total_files,
                pdf: data.pdf_files,
                image: data.image_files
            },
            breakdown: {
                pdf_bytes: data.pdf_bytes,
                image_bytes: data.image_bytes,
                other_bytes: usedBytes - data.pdf_bytes - data.image_bytes
            }
        });

    } catch (error) {
        logger.error('Error getting storage quota:', error);
        res.status(500).json({
            error: 'Failed to get quota',
            message: 'Could not retrieve storage information'
        });
    }
});

/**
 * POST /api/storage/save-generated
 * Save a tool-generated file (internal use by tool execution)
 */
router.post('/save-generated', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const {
            project_id,
            file_path,
            file_type,
            original_filename,
            mime_type,
            file_size_bytes,
            metadata = {},
            is_public = false,
            expires_at = null
        } = req.body;

        // Validate required fields
        if (!file_path || !file_type || !file_size_bytes) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'file_path, file_type, and file_size_bytes are required'
            });
        }

        // Check storage quota
        const quotaResult = await query(`
            SELECT storage_quota_mb, storage_used_mb
            FROM users
            WHERE id = $1
        `, [userId]);

        if (quotaResult.rows.length === 0) {
            return res.status(404).json({
                error: 'User not found'
            });
        }

        const { storage_quota_mb, storage_used_mb } = quotaResult.rows[0];
        const quotaBytes = (storage_quota_mb || 10) * 1024 * 1024;
        const usedBytes = (storage_used_mb || 0) * 1024 * 1024;
        const availableBytes = quotaBytes - usedBytes;

        if (file_size_bytes > availableBytes) {
            return res.status(413).json({
                error: 'Storage quota exceeded',
                message: `Not enough storage space. Need ${(file_size_bytes / (1024 * 1024)).toFixed(2)}MB, have ${(availableBytes / (1024 * 1024)).toFixed(2)}MB available`,
                storage: {
                    quota_bytes: quotaBytes,
                    used_bytes: usedBytes,
                    available_bytes: availableBytes,
                    requested_bytes: file_size_bytes
                }
            });
        }

        // Generate share token if public
        const shareToken = is_public ? crypto.randomBytes(16).toString('hex') : null;

        // Insert file record
        const result = await query(`
            INSERT INTO generated_files (
                user_id,
                project_id,
                file_type,
                file_path,
                original_filename,
                mime_type,
                file_size_bytes,
                metadata,
                is_public,
                share_token,
                expires_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            RETURNING *
        `, [
            userId,
            project_id,
            file_type,
            file_path,
            original_filename || path.basename(file_path),
            mime_type,
            file_size_bytes,
            JSON.stringify(metadata),
            is_public,
            shareToken,
            expires_at
        ]);

        // Update user storage usage
        await query(`
            UPDATE users
            SET storage_used_mb = COALESCE(storage_used_mb, 0) + $1
            WHERE id = $2
        `, [file_size_bytes / (1024 * 1024), userId]);

        logger.info(`File saved: ${result.rows[0].id} for user ${userId}`);

        res.json({
            success: true,
            file: result.rows[0],
            download_url: `/api/storage/download/${result.rows[0].id}`,
            share_url: shareToken ? `/share/${shareToken}` : null
        });

    } catch (error) {
        logger.error('Error saving generated file:', error);
        res.status(500).json({
            error: 'Save failed',
            message: 'Could not save the generated file'
        });
    }
});

/**
 * POST /api/storage/cleanup-expired
 * Cleanup expired files (admin/cron endpoint)
 */
router.post('/cleanup-expired', authenticate, async (req, res) => {
    try {
        // Only allow superadmin to run cleanup
        if (req.user.role !== 'superadmin') {
            return res.status(403).json({
                error: 'Access denied',
                message: 'Only superadmins can run cleanup operations'
            });
        }

        // Get expired files
        const expiredFiles = await query(`
            SELECT * FROM generated_files
            WHERE expires_at IS NOT NULL AND expires_at < NOW()
        `);

        let deletedCount = 0;
        let errors = [];

        // Delete each expired file
        for (const file of expiredFiles.rows) {
            try {
                const filePath = path.join(STORAGE_BASE_DIR, file.file_path);
                await fs.unlink(filePath);

                await query(`DELETE FROM generated_files WHERE id = $1`, [file.id]);

                // Update user storage
                await query(`
                    UPDATE users
                    SET storage_used_mb = GREATEST(0, COALESCE(storage_used_mb, 0) - $1)
                    WHERE id = $2
                `, [file.file_size_bytes / (1024 * 1024), file.user_id]);

                deletedCount++;
            } catch (err) {
                logger.error(`Error deleting expired file ${file.id}:`, err);
                errors.push({ file_id: file.id, error: err.message });
            }
        }

        logger.info(`Cleanup completed: ${deletedCount} files deleted, ${errors.length} errors`);

        res.json({
            success: true,
            deleted_count: deletedCount,
            errors: errors,
            message: `Cleaned up ${deletedCount} expired files`
        });

    } catch (error) {
        logger.error('Error during cleanup:', error);
        res.status(500).json({
            error: 'Cleanup failed',
            message: 'Could not complete cleanup operation'
        });
    }
});

/**
 * GET /api/storage/download-pe2-pdf/:filename
 * Download a PE2-generated PDF file
 * Special endpoint for PE2 files that aren't in generated_files table
 */
// Conditional authentication middleware for PE2 PDF downloads
const optionalAuthenticate = async (req, res, next) => {
    // Try to get userId from JWT token first
    if (req.headers.authorization) {
        return authenticate(req, res, next);
    }

    // Fall back to userId query parameter (for PE2 test downloads)
    const userIdFromQuery = req.query.userId;
    if (userIdFromQuery) {
        // Validate UUID format
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(userIdFromQuery)) {
            return res.status(400).json({
                error: 'Invalid userId',
                message: 'userId must be a valid UUID'
            });
        }

        // Set req.user for downstream handlers
        req.user = { id: userIdFromQuery };
        return next();
    }

    // No authentication provided
    return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required. Please log in or provide userId parameter.'
    });
};

router.get('/download-pe2-pdf/:filename', optionalAuthenticate, async (req, res) => {
    try {
        const { filename } = req.params;
        const userId = req.user.id;

        // Security check: ensure filename doesn't contain path traversal
        if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
            return res.status(400).json({
                error: 'Invalid filename',
                message: 'Filename contains invalid characters'
            });
        }

        // Construct file path (PE2 files are stored in user's generated directory)
        const filePath = path.join(STORAGE_BASE_DIR, 'generated', userId, filename);

        // Check if file exists
        try {
            await fs.access(filePath);
        } catch {
            logger.error(`PE2 PDF not found: ${filePath}`);
            return res.status(404).json({
                error: 'File not found',
                message: 'The requested PDF does not exist'
            });
        }

        // Get file stats
        const stats = await fs.stat(filePath);

        // Set headers for download
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Length', stats.size);

        // Stream file to response
        const fileStream = require('fs').createReadStream(filePath);
        fileStream.pipe(res);

        fileStream.on('error', (err) => {
            logger.error('Error streaming PE2 PDF:', err);
            if (!res.headersSent) {
                res.status(500).json({
                    error: 'Download failed',
                    message: 'Failed to stream file'
                });
            }
        });

        logger.info(`PE2 PDF downloaded: ${filename} by user ${userId}`);

    } catch (error) {
        logger.error('Error downloading PE2 PDF:', error);
        if (!res.headersSent) {
            res.status(500).json({
                error: 'Download failed',
                message: 'Could not download the PDF'
            });
        }
    }
});

/**
 * POST /api/storage/save-pe2-pdf
 * Save PE2-generated PDF to user's My Files (creates database reference)
 * Trigger has been fixed - now properly uses file_size_bytes column
 */
router.post('/save-pe2-pdf', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { filename, projectId, projectName, fileSize, source = 'pe2' } = req.body;

        // Validate required fields
        if (!filename || !fileSize) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields',
                message: 'filename and fileSize are required'
            });
        }

        // Verify the PDF file exists
        const filePath = path.join(STORAGE_BASE_DIR, 'generated', userId, filename);

        try {
            await fs.access(filePath);
        } catch {
            return res.status(404).json({
                success: false,
                error: 'File not found',
                message: 'The PDF file does not exist'
            });
        }

        // Get file stats
        const fileStats = await fs.stat(filePath);
        const actualSize = fileStats.size;
        const fileSizeMB = actualSize / (1024 * 1024);

        // Check storage quota
        const quotaResult = await query(`
            SELECT storage_quota_mb, storage_used_mb
            FROM users
            WHERE id = $1
        `, [userId]);

        if (quotaResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'User not found'
            });
        }

        const { storage_quota_mb, storage_used_mb } = quotaResult.rows[0];
        const quotaMB = storage_quota_mb || 100;
        const usedMB = storage_used_mb || 0;
        const availableMB = quotaMB - usedMB;

        if (fileSizeMB > availableMB) {
            return res.status(413).json({
                success: false,
                error: 'Storage quota exceeded',
                message: `Not enough storage space. Need ${fileSizeMB.toFixed(2)}MB, have ${availableMB.toFixed(2)}MB available`,
                storage: {
                    quota_mb: quotaMB,
                    used_mb: usedMB,
                    available_mb: availableMB
                }
            });
        }

        // Relative path from storage base
        const relativePath = path.join('generated', userId, filename);

        // Insert file record into generated_files table
        // Note: pe2_projects uses INTEGER IDs, but generated_files expects UUID project_id
        // So we'll store PE2 project info in metadata instead
        // The trigger update_user_storage_usage() will now automatically update storage
        const result = await query(`
            INSERT INTO generated_files (
                user_id,
                file_type,
                file_path,
                original_filename,
                mime_type,
                file_size_bytes,
                metadata,
                is_public,
                share_token
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING id, file_path, original_filename, file_size_bytes, created_at
        `, [
            userId,
            'pdf',
            relativePath,
            filename,
            'application/pdf',
            actualSize,
            JSON.stringify({
                source,
                pe2_project_id: projectId,
                project_name: projectName,
                generated_at: new Date().toISOString()
            }),
            false,
            null
        ]);

        const savedFile = result.rows[0];

        logger.info(`PE2 PDF saved to My Files: ${savedFile.id} for user ${userId}`, {
            filename,
            fileSize: actualSize,
            pe2_project_id: projectId,
            storageMB: fileSizeMB
        });

        res.json({
            success: true,
            message: 'PDF saved to My Files successfully',
            data: {
                fileId: savedFile.id,
                filename: savedFile.original_filename,
                fileSize: savedFile.file_size_bytes,
                createdAt: savedFile.created_at
            }
        });

    } catch (error) {
        logger.error('Error saving PE2 PDF to My Files:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to save PDF',
            message: error.message
        });
    }
});

module.exports = router;
