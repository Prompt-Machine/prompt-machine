/**
 * Media Generation Routes
 * API endpoints for PDF, image, GIF, and video generation
 * Prompt Engineer v1.5.0-beta
 */

const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { checkPermission } = require('../middleware/permissions');
const pdfGenerator = require('../services/pdfGenerator');
const mediaGenerator = require('../services/mediaGenerator');
const { logger } = require('../utils/logger');
const { query } = require('../config/database');

/**
 * @route   POST /api/media/pdf
 * @desc    Generate PDF from tool output
 * @access  Private - requires generate:pdf permission
 */
router.post('/pdf', authenticate, checkPermission('generate:pdf'), async (req, res) => {
    try {
        const {
            toolId,
            toolName,
            output,
            template = 'simple',
            includeWatermark = false,
            metadata = {}
        } = req.body;

        if (!output) {
            return res.status(400).json({
                error: 'Missing output',
                message: 'Output content is required to generate PDF'
            });
        }

        // Get tool name if not provided
        let finalToolName = toolName;
        if (!finalToolName && toolId) {
            const toolResult = await query(
                'SELECT name FROM projects WHERE id = $1 AND user_id = $2',
                [toolId, req.user.id]
            );

            if (toolResult.rows.length > 0) {
                finalToolName = toolResult.rows[0].name;
            }
        }

        const fileRecord = await pdfGenerator.generatePDF({
            userId: req.user.id,
            toolId,
            toolName: finalToolName || 'Tool Output',
            output,
            template,
            includeWatermark,
            metadata: {
                ...metadata,
                requestedBy: req.user.id,
                generatedAt: new Date()
            }
        });

        res.json({
            success: true,
            data: {
                fileId: fileRecord.id,
                filename: fileRecord.file_name,
                downloadUrl: `/api/files/${fileRecord.id}/download`,
                size: fileRecord.file_size
            },
            message: 'PDF generated successfully'
        });
    } catch (error) {
        logger.error('PDF generation error:', error);
        res.status(500).json({
            error: 'Generation failed',
            message: error.message || 'Failed to generate PDF'
        });
    }
});

/**
 * @route   POST /api/media/image/text
 * @desc    Generate image from text
 * @access  Private - requires generate:image permission
 */
router.post('/image/text', authenticate, checkPermission('generate:image'), async (req, res) => {
    try {
        const {
            toolId,
            text,
            width = 1200,
            height = 630,
            backgroundColor = '#7C3AED',
            textColor = '#FFFFFF',
            fontSize = 48,
            format = 'png',
            filename = 'image'
        } = req.body;

        if (!text) {
            return res.status(400).json({
                error: 'Missing text',
                message: 'Text content is required to generate image'
            });
        }

        if (text.length > 500) {
            return res.status(400).json({
                error: 'Text too long',
                message: 'Text must be 500 characters or less'
            });
        }

        const fileRecord = await mediaGenerator.generateTextImage({
            userId: req.user.id,
            toolId,
            text,
            width: parseInt(width),
            height: parseInt(height),
            backgroundColor,
            textColor,
            fontSize: parseInt(fontSize),
            format,
            filename
        });

        res.json({
            success: true,
            data: {
                fileId: fileRecord.id,
                filename: fileRecord.file_name,
                downloadUrl: `/api/files/${fileRecord.id}/download`,
                previewUrl: `/api/files/${fileRecord.id}/preview`,
                size: fileRecord.file_size
            },
            message: 'Image generated successfully'
        });
    } catch (error) {
        logger.error('Image generation error:', error);
        res.status(500).json({
            error: 'Generation failed',
            message: error.message || 'Failed to generate image'
        });
    }
});

/**
 * @route   POST /api/media/image/chart
 * @desc    Generate chart/graph image
 * @access  Private - requires generate:image permission
 */
router.post('/image/chart', authenticate, checkPermission('generate:image'), async (req, res) => {
    try {
        const {
            toolId,
            data,
            chartType = 'bar',
            width = 800,
            height = 600,
            title = '',
            filename = 'chart'
        } = req.body;

        if (!data || !Array.isArray(data) || data.length === 0) {
            return res.status(400).json({
                error: 'Invalid data',
                message: 'Chart data must be a non-empty array'
            });
        }

        // Validate chart type
        const validTypes = ['bar', 'line', 'pie'];
        if (!validTypes.includes(chartType)) {
            return res.status(400).json({
                error: 'Invalid chart type',
                message: `Chart type must be one of: ${validTypes.join(', ')}`
            });
        }

        const fileRecord = await mediaGenerator.generateChartImage({
            userId: req.user.id,
            toolId,
            data,
            chartType,
            width: parseInt(width),
            height: parseInt(height),
            title,
            filename
        });

        res.json({
            success: true,
            data: {
                fileId: fileRecord.id,
                filename: fileRecord.file_name,
                downloadUrl: `/api/files/${fileRecord.id}/download`,
                previewUrl: `/api/files/${fileRecord.id}/preview`,
                size: fileRecord.file_size
            },
            message: 'Chart generated successfully'
        });
    } catch (error) {
        logger.error('Chart generation error:', error);
        res.status(500).json({
            error: 'Generation failed',
            message: error.message || 'Failed to generate chart'
        });
    }
});

/**
 * @route   POST /api/media/gif
 * @desc    Generate animated GIF
 * @access  Private - requires generate:gif permission
 */
router.post('/gif', authenticate, checkPermission('generate:gif'), async (req, res) => {
    try {
        const {
            toolId,
            frames,
            width = 600,
            height = 400,
            delay = 100,
            filename = 'animation'
        } = req.body;

        if (!frames || !Array.isArray(frames) || frames.length === 0) {
            return res.status(400).json({
                error: 'Invalid frames',
                message: 'Frames must be a non-empty array'
            });
        }

        if (frames.length > 100) {
            return res.status(400).json({
                error: 'Too many frames',
                message: 'Maximum 100 frames allowed'
            });
        }

        const fileRecord = await mediaGenerator.generateGIF({
            userId: req.user.id,
            toolId,
            frames,
            width: parseInt(width),
            height: parseInt(height),
            delay: parseInt(delay),
            filename
        });

        res.json({
            success: true,
            data: {
                fileId: fileRecord.id,
                filename: fileRecord.file_name,
                downloadUrl: `/api/files/${fileRecord.id}/download`,
                size: fileRecord.file_size,
                frameCount: frames.length
            },
            message: 'GIF generated successfully'
        });
    } catch (error) {
        logger.error('GIF generation error:', error);
        res.status(500).json({
            error: 'Generation failed',
            message: error.message || 'Failed to generate GIF'
        });
    }
});

/**
 * @route   GET /api/media/templates
 * @desc    Get available PDF templates
 * @access  Private
 */
router.get('/templates', authenticate, async (req, res) => {
    try {
        const templates = [
            {
                id: 'simple',
                name: 'Simple',
                description: 'Clean and minimal design with essential formatting',
                preview: '/images/templates/simple.png'
            },
            {
                id: 'detailed',
                name: 'Detailed',
                description: 'Professional layout with sections and formatting',
                preview: '/images/templates/detailed.png'
            },
            {
                id: 'branded',
                name: 'Branded',
                description: 'Full branding with Prompt Machine styling',
                preview: '/images/templates/branded.png'
            },
            {
                id: 'report',
                name: 'Report',
                description: 'Professional report style with cover page',
                preview: '/images/templates/report.png'
            }
        ];

        res.json({
            success: true,
            data: templates
        });
    } catch (error) {
        logger.error('Failed to get templates:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: 'Failed to retrieve templates'
        });
    }
});

/**
 * @route   GET /api/media/stats
 * @desc    Get media generation statistics
 * @access  Private
 */
router.get('/stats', authenticate, async (req, res) => {
    try {
        const result = await query(
            `SELECT
                media_type,
                COUNT(*) as count,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
                SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
             FROM media_generation_logs
             WHERE user_id = $1
             GROUP BY media_type`,
            [req.user.id]
        );

        const stats = {
            total: 0,
            byType: {},
            recentGenerations: []
        };

        result.rows.forEach(row => {
            stats.total += parseInt(row.count);
            stats.byType[row.media_type] = {
                total: parseInt(row.count),
                completed: parseInt(row.completed),
                failed: parseInt(row.failed)
            };
        });

        // Get recent generations
        const recentResult = await query(
            `SELECT
                id, media_type, generation_method, status, created_at
             FROM media_generation_logs
             WHERE user_id = $1
             ORDER BY created_at DESC
             LIMIT 10`,
            [req.user.id]
        );

        stats.recentGenerations = recentResult.rows;

        res.json({
            success: true,
            data: stats
        });
    } catch (error) {
        logger.error('Failed to get media stats:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: 'Failed to retrieve statistics'
        });
    }
});

module.exports = router;
