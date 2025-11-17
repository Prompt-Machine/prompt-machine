/**
 * File Management Routes
 * API endpoints for file upload, download, and management
 * Prompt Engineer v1.5.0-beta
 */

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs').promises;
const archiver = require('archiver');
const { authenticate } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permissions');
const { createUploadMiddleware, processUploadedFile } = require('../middleware/fileUploadV2');
const fileStorage = require('../services/fileStorage');
const { logger } = require('../utils/logger');

/**
 * @route   GET /api/files/stats
 * @desc    Get user file statistics and quota usage
 * @access  Private
 */
router.get('/stats', authenticate, checkPermission('view:tools'), async (req, res) => {
    try {
        const stats = await fileStorage.getUserFileStats(req.user.id);

        res.json({
            success: true,
            data: stats
        });
    } catch (error) {
        logger.error('Failed to get file stats:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: 'Failed to retrieve file statistics'
        });
    }
});

/**
 * @route   GET /api/files
 * @desc    List user's files with filtering and pagination
 * @access  Private
 */
router.get('/', authenticate, checkPermission('view:tools'), async (req, res) => {
    try {
        const {
            category,
            mediaType,
            toolId,
            limit = 50,
            offset = 0,
            sortBy = 'created_at',
            sortOrder = 'DESC'
        } = req.query;

        const result = await fileStorage.listUserFiles(req.user.id, {
            category,
            mediaType,
            toolId,
            limit: parseInt(limit),
            offset: parseInt(offset),
            sortBy,
            sortOrder
        });

        res.json({
            success: true,
            data: result
        });
    } catch (error) {
        logger.error('Failed to list files:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: 'Failed to retrieve files'
        });
    }
});

/**
 * @route   POST /api/files/upload
 * @desc    Upload file(s) to user's storage
 * @access  Private
 */
router.post(
    '/upload',
    authenticate,
    checkPermission('upload:files'),
    createUploadMiddleware({ maxFiles: 10, fieldName: 'files' }).array('files', 10),
    processUploadedFile,
    async (req, res) => {
        try {
            if (!req.files || req.files.length === 0) {
                return res.status(400).json({
                    error: 'No files uploaded',
                    message: 'Please select at least one file to upload'
                });
            }

            const {
                category = 'upload',
                toolId = null,
                isTemporary = false,
                expiresInHours = 24,
                allowedTypes
            } = req.body;

            const uploadedFiles = [];
            const errors = [];

            for (const file of req.files) {
                try {
                    const fileRecord = await fileStorage.storeFile(file, req.user.id, {
                        category,
                        toolId,
                        isTemporary: isTemporary === 'true' || isTemporary === true,
                        expiresInHours: parseInt(expiresInHours) || 24,
                        allowedTypes: allowedTypes ? JSON.parse(allowedTypes) : undefined,
                        metadata: {
                            virusScan: file.virusScan,
                            uploadedFrom: req.headers['user-agent']
                        }
                    });

                    uploadedFiles.push({
                        id: fileRecord.id,
                        filename: fileRecord.file_name,
                        size: fileRecord.file_size,
                        type: fileRecord.media_type,
                        url: `/api/files/${fileRecord.id}/download`
                    });
                } catch (error) {
                    logger.error('Failed to store file:', error);
                    errors.push({
                        filename: file.originalname,
                        error: error.message
                    });

                    // Clean up file
                    try {
                        await fs.unlink(file.path);
                    } catch (unlinkError) {
                        logger.error('Failed to clean up file:', unlinkError);
                    }
                }
            }

            res.json({
                success: true,
                data: {
                    uploaded: uploadedFiles,
                    errors: errors.length > 0 ? errors : undefined
                },
                message: `${uploadedFiles.length} file(s) uploaded successfully`
            });
        } catch (error) {
            logger.error('Upload error:', error);
            res.status(500).json({
                error: 'Upload failed',
                message: error.message || 'Failed to upload files'
            });
        }
    }
);

/**
 * @route   GET /api/files/:id
 * @desc    Get file metadata
 * @access  Private
 */
router.get('/:id', authenticate, checkPermission('view:tools'), async (req, res) => {
    try {
        const file = await fileStorage.getFile(req.params.id, req.user.id);

        res.json({
            success: true,
            data: {
                id: file.id,
                filename: file.file_name,
                type: file.media_type,
                category: file.category,
                size: file.file_size,
                mimeType: file.mime_type,
                toolId: file.tool_id,
                isTemporary: file.is_temporary,
                downloadCount: file.download_count,
                createdAt: file.created_at,
                expiresAt: file.expires_at,
                metadata: file.metadata
            }
        });
    } catch (error) {
        logger.error('Failed to get file:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            error: 'File error',
            message: error.message
        });
    }
});

/**
 * @route   GET /api/files/:id/download
 * @desc    Download file
 * @access  Private
 */
router.get('/:id/download', authenticate, checkPermission('download:files'), async (req, res) => {
    try {
        const file = await fileStorage.getFile(req.params.id, req.user.id);

        // Check if file is expired
        if (file.expires_at && new Date(file.expires_at) < new Date()) {
            return res.status(410).json({
                error: 'File expired',
                message: 'This file has expired and is no longer available'
            });
        }

        const absolutePath = fileStorage.getAbsolutePath(file.file_path);

        // Check if file exists
        try {
            await fs.access(absolutePath);
        } catch (accessError) {
            logger.error('File not found on disk:', { fileId: file.id, path: absolutePath });
            return res.status(404).json({
                error: 'File not found',
                message: 'The file could not be found on the server'
            });
        }

        // Track download
        await fileStorage.trackFileAccess(file.id);

        // Set headers for download
        res.setHeader('Content-Type', file.mime_type);
        res.setHeader('Content-Disposition', `attachment; filename="${file.file_name}"`);
        res.setHeader('Content-Length', file.file_size);

        // Stream file to response
        const fileStream = require('fs').createReadStream(absolutePath);
        fileStream.pipe(res);
    } catch (error) {
        logger.error('Download error:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            error: 'Download failed',
            message: error.message
        });
    }
});

/**
 * @route   DELETE /api/files/:id
 * @desc    Delete file
 * @access  Private
 */
router.delete('/:id', authenticate, checkPermission('delete:files'), async (req, res) => {
    try {
        const { permanent = false } = req.query;

        await fileStorage.deleteFile(
            req.params.id,
            req.user.id,
            permanent === 'true' || permanent === true
        );

        res.json({
            success: true,
            message: 'File deleted successfully'
        });
    } catch (error) {
        logger.error('Delete error:', error);
        res.status(error.message.includes('not found') ? 404 : 500).json({
            error: 'Delete failed',
            message: error.message
        });
    }
});

/**
 * @route   POST /api/files/bulk/download
 * @desc    Download multiple files as ZIP
 * @access  Private
 */
router.post('/bulk/download', authenticate, checkPermission('download:files'), async (req, res) => {
    try {
        const { fileIds } = req.body;

        if (!fileIds || !Array.isArray(fileIds) || fileIds.length === 0) {
            return res.status(400).json({
                error: 'Invalid request',
                message: 'Please provide an array of file IDs'
            });
        }

        if (fileIds.length > 100) {
            return res.status(400).json({
                error: 'Too many files',
                message: 'Maximum 100 files can be downloaded at once'
            });
        }

        // Get all files
        const files = [];
        for (const fileId of fileIds) {
            try {
                const file = await fileStorage.getFile(fileId, req.user.id);
                files.push(file);
            } catch (error) {
                logger.warn('File not accessible in bulk download:', { fileId, error: error.message });
            }
        }

        if (files.length === 0) {
            return res.status(404).json({
                error: 'No files found',
                message: 'None of the requested files are accessible'
            });
        }

        // Create ZIP archive
        const archive = archiver('zip', { zlib: { level: 9 } });

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="download.zip"');

        archive.pipe(res);

        // Add files to archive
        for (const file of files) {
            const absolutePath = fileStorage.getAbsolutePath(file.file_path);
            try {
                await fs.access(absolutePath);
                archive.file(absolutePath, { name: file.file_name });

                // Track download
                await fileStorage.trackFileAccess(file.id);
            } catch (error) {
                logger.warn('File not found for bulk download:', { fileId: file.id });
            }
        }

        await archive.finalize();
    } catch (error) {
        logger.error('Bulk download error:', error);
        res.status(500).json({
            error: 'Download failed',
            message: 'Failed to create archive'
        });
    }
});

/**
 * @route   DELETE /api/files/bulk/delete
 * @desc    Delete multiple files
 * @access  Private
 */
router.delete('/bulk/delete', authenticate, checkPermission('delete:files'), async (req, res) => {
    try {
        const { fileIds, permanent = false } = req.body;

        if (!fileIds || !Array.isArray(fileIds) || fileIds.length === 0) {
            return res.status(400).json({
                error: 'Invalid request',
                message: 'Please provide an array of file IDs'
            });
        }

        const results = {
            deleted: 0,
            failed: 0,
            errors: []
        };

        for (const fileId of fileIds) {
            try {
                await fileStorage.deleteFile(fileId, req.user.id, permanent);
                results.deleted++;
            } catch (error) {
                results.failed++;
                results.errors.push({
                    fileId,
                    error: error.message
                });
            }
        }

        res.json({
            success: true,
            data: results,
            message: `${results.deleted} file(s) deleted successfully`
        });
    } catch (error) {
        logger.error('Bulk delete error:', error);
        res.status(500).json({
            error: 'Delete failed',
            message: error.message
        });
    }
});

module.exports = router;
