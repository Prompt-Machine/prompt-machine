// ========================================
// PDF STORAGE API ROUTES
// Version: 4.0.1
// ========================================
// Manages user PDF storage with 10MB quota system
// Provides endpoints for saving, listing, downloading, and deleting PDFs

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs').promises;
const { query } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { logger } = require('../utils/logger');

// Storage configuration
const PDF_STORAGE_DIR = process.env.PDF_STORAGE_DIR || path.join(__dirname, '../../user-files/pdfs');
const DEFAULT_QUOTA_BYTES = 10 * 1024 * 1024; // 10MB

// Ensure storage directory exists
(async () => {
    try {
        await fs.mkdir(PDF_STORAGE_DIR, { recursive: true });
        logger.info('PDF storage directory initialized', { dir: PDF_STORAGE_DIR });
    } catch (error) {
        logger.error('Failed to create PDF storage directory:', error);
    }
})();

/**
 * GET /api/pdf-storage/stats
 * Get user's storage statistics
 */
router.get('/stats', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;

        // Get storage stats from generated_files table
        const result = await query(
            `SELECT
                COUNT(*) as file_count,
                COALESCE(SUM(file_size), 0) as used_space
            FROM generated_files
            WHERE user_id = $1`,
            [userId]
        );

        const usedSpace = parseInt(result.rows[0]?.used_space || 0);
        const fileCount = parseInt(result.rows[0]?.file_count || 0);

        // Get quota from users table or use default (100MB)
        const userResult = await query(
            'SELECT storage_quota_mb FROM users WHERE id = $1',
            [userId]
        );

        const quotaMB = userResult.rows[0]?.storage_quota_mb || 100;
        const totalQuota = quotaMB * 1024 * 1024; // Convert to bytes
        const availableSpace = Math.max(0, totalQuota - usedSpace);
        const usagePercentage = totalQuota > 0 ? ((usedSpace / totalQuota) * 100).toFixed(2) : 0;

        res.json({
            success: true,
            data: {
                totalQuota: totalQuota,
                usedSpace: usedSpace,
                availableSpace: availableSpace,
                fileCount: fileCount,
                quotaExceeded: usedSpace > totalQuota,
                usagePercentage: parseFloat(usagePercentage),
                // Human-readable formats
                totalQuotaMB: quotaMB.toFixed(2),
                usedSpaceMB: (usedSpace / (1024 * 1024)).toFixed(2),
                availableSpaceMB: (availableSpace / (1024 * 1024)).toFixed(2),
                percentageUsed: Math.round(parseFloat(usagePercentage))
            }
        });
    } catch (error) {
        logger.error('Storage stats error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve storage stats',
            message: error.message
        });
    }
});

/**
 * GET /api/pdf-storage/files
 * Get all user's PDF files organized by tool
 */
router.get('/files', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;

        // Query files from generated_files table (PE2 export system)
        let files = [];

        const directResult = await query(
            `SELECT
                id,
                file_name,
                file_size,
                file_type,
                file_path,
                share_token,
                is_public,
                metadata,
                created_at,
                accessed_at
            FROM generated_files
            WHERE user_id = $1
            ORDER BY created_at DESC`,
            [userId]
        );

        files = directResult.rows.map(row => {
            const metadata = row.metadata || {};
            return {
                id: row.id,
                file_name: row.file_name,
                file_size: parseInt(row.file_size),
                file_size_mb: (parseInt(row.file_size) / (1024 * 1024)).toFixed(2),
                file_type: row.file_type,
                tool_name: metadata.project_name || metadata.tool_name || 'Unknown Tool',
                tool_slug: metadata.project_slug || metadata.tool_slug || 'unknown',
                created_at: row.created_at,
                accessed_at: row.accessed_at,
                share_token: row.share_token,
                is_public: row.is_public,
                download_count: 0,
                metadata: metadata
            };
        });

        res.json({
            success: true,
            data: {
                files: files,
                total: files.length
            }
        });
    } catch (error) {
        logger.error('PDF files listing error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve PDF files',
            message: error.message
        });
    }
});

/**
 * POST /api/pdf-storage/save
 * Save a PDF to user's account
 */
router.post('/save', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const {
            projectId,
            fileName,
            pdfBase64, // PDF content as base64 string
            toolName,
            toolSlug,
            metadata = {}
        } = req.body;

        // Validation
        if (!projectId || !fileName || !pdfBase64) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                message: 'projectId, fileName, and pdfBase64 are required'
            });
        }

        // Decode base64 PDF
        const pdfBuffer = Buffer.from(pdfBase64, 'base64');
        const fileSize = pdfBuffer.length;

        // Check quota
        const statsResult = await query(
            'SELECT * FROM get_user_storage_stats($1)',
            [userId]
        );
        const stats = statsResult.rows[0];

        if (stats && parseInt(stats.available_space) < fileSize) {
            return res.status(413).json({
                success: false,
                error: 'Quota exceeded',
                message: `Insufficient storage space. You need ${(fileSize / (1024 * 1024)).toFixed(2)}MB but only have ${(stats.available_space / (1024 * 1024)).toFixed(2)}MB available.`,
                quotaInfo: {
                    required: fileSize,
                    available: parseInt(stats.available_space),
                    total: parseInt(stats.total_quota),
                    used: parseInt(stats.used_space)
                }
            });
        }

        // Generate unique file path
        const fileId = uuidv4();
        const sanitizedFileName = fileName.replace(/[^a-z0-9._-]/gi, '_');
        const relativeFilePath = path.join(userId, `${fileId}_${sanitizedFileName}`);
        const absoluteFilePath = path.join(PDF_STORAGE_DIR, relativeFilePath);

        // Ensure user directory exists
        await fs.mkdir(path.dirname(absoluteFilePath), { recursive: true });

        // Save PDF to filesystem
        await fs.writeFile(absoluteFilePath, pdfBuffer);

        // Save metadata to database
        const insertResult = await query(
            `INSERT INTO user_pdf_storage (
                id, user_id, project_id, file_name, file_path,
                file_size, tool_name, tool_slug, metadata, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
            RETURNING *`,
            [
                fileId,
                userId,
                projectId,
                sanitizedFileName,
                relativeFilePath,
                fileSize,
                toolName,
                toolSlug,
                JSON.stringify(metadata)
            ]
        );

        const savedFile = insertResult.rows[0];

        logger.info('PDF saved to user account', {
            userId,
            fileId,
            fileName: sanitizedFileName,
            size: fileSize
        });

        res.json({
            success: true,
            data: {
                id: savedFile.id,
                fileName: savedFile.file_name,
                fileSize: savedFile.file_size,
                fileSizeMB: (savedFile.file_size / (1024 * 1024)).toFixed(2),
                toolName: savedFile.tool_name,
                toolSlug: savedFile.tool_slug,
                createdAt: savedFile.created_at
            },
            message: 'PDF saved successfully to your account'
        });

    } catch (error) {
        logger.error('PDF save error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to save PDF',
            message: error.message
        });
    }
});

/**
 * GET /api/pdf-storage/download/:id
 * Download a specific PDF file
 */
router.get('/download/:id', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const fileId = req.params.id;

        // Get file metadata
        const result = await query(
            'SELECT * FROM user_pdf_storage WHERE id = $1 AND user_id = $2',
            [fileId, userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'File not found',
                message: 'PDF file does not exist or access denied'
            });
        }

        const fileRecord = result.rows[0];
        const filePath = path.join(PDF_STORAGE_DIR, fileRecord.file_path);

        // Check if file exists on disk
        try {
            await fs.access(filePath);
        } catch (err) {
            logger.error('PDF file missing from filesystem:', { fileId, filePath });
            return res.status(404).json({
                success: false,
                error: 'File not found',
                message: 'PDF file is missing from storage'
            });
        }

        // Update access tracking
        await query(
            'UPDATE user_pdf_storage SET accessed_at = NOW(), download_count = download_count + 1 WHERE id = $1',
            [fileId]
        );

        // Send file
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${fileRecord.file_name}"`);
        res.sendFile(filePath);

    } catch (error) {
        logger.error('PDF download error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to download PDF',
            message: error.message
        });
    }
});

/**
 * DELETE /api/pdf-storage/delete/:id
 * Delete a specific PDF file
 */
router.delete('/delete/:id', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const fileId = req.params.id;

        // Get file metadata
        const result = await query(
            'SELECT * FROM user_pdf_storage WHERE id = $1 AND user_id = $2',
            [fileId, userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'File not found',
                message: 'PDF file does not exist or access denied'
            });
        }

        const fileRecord = result.rows[0];
        const filePath = path.join(PDF_STORAGE_DIR, fileRecord.file_path);

        // Delete from filesystem
        try {
            await fs.unlink(filePath);
        } catch (err) {
            logger.warn('PDF file already deleted from filesystem:', { fileId, filePath });
        }

        // Delete from database (trigger will update quota automatically)
        await query(
            'DELETE FROM user_pdf_storage WHERE id = $1',
            [fileId]
        );

        logger.info('PDF deleted from user account', {
            userId,
            fileId,
            fileName: fileRecord.file_name
        });

        res.json({
            success: true,
            message: 'PDF deleted successfully',
            data: {
                id: fileId,
                fileName: fileRecord.file_name,
                freedSpace: fileRecord.file_size,
                freedSpaceMB: (fileRecord.file_size / (1024 * 1024)).toFixed(2)
            }
        });

    } catch (error) {
        logger.error('PDF delete error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete PDF',
            message: error.message
        });
    }
});

/**
 * DELETE /api/pdf-storage/delete-by-tool/:toolSlug
 * Delete all PDFs for a specific tool
 */
router.delete('/delete-by-tool/:toolSlug', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const toolSlug = req.params.toolSlug;

        // Get all files for this tool
        const result = await query(
            'SELECT * FROM user_pdf_storage WHERE user_id = $1 AND tool_slug = $2',
            [userId, toolSlug]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'No files found',
                message: 'No PDF files found for this tool'
            });
        }

        let deletedCount = 0;
        let totalFreedSpace = 0;

        // Delete each file
        for (const fileRecord of result.rows) {
            const filePath = path.join(PDF_STORAGE_DIR, fileRecord.file_path);

            try {
                await fs.unlink(filePath);
            } catch (err) {
                logger.warn('PDF file already deleted from filesystem:', { filePath });
            }

            await query(
                'DELETE FROM user_pdf_storage WHERE id = $1',
                [fileRecord.id]
            );

            deletedCount++;
            totalFreedSpace += fileRecord.file_size;
        }

        logger.info('All PDFs deleted for tool', {
            userId,
            toolSlug,
            deletedCount
        });

        res.json({
            success: true,
            message: `Deleted ${deletedCount} PDF file(s) for ${result.rows[0].tool_name || toolSlug}`,
            data: {
                deletedCount,
                toolSlug,
                freedSpace: totalFreedSpace,
                freedSpaceMB: (totalFreedSpace / (1024 * 1024)).toFixed(2)
            }
        });

    } catch (error) {
        logger.error('PDF bulk delete error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete PDFs',
            message: error.message
        });
    }
});

module.exports = router;
