// Tools Routes
// Handles AI tool creation, editing, and management

const express = require('express');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { db, query, transaction } = require('../config/database');
const { authenticate, authorize, checkOwnership } = require('../middleware/auth');
const { authenticateFlexible } = require('../middleware/apiKeyAuth');
const { optionalAuth } = require('../middleware/optionalAuth');
const { validateRequest, schemas, validateUUID } = require('../middleware/validation');
const { invalidateCache, cache } = require('../config/redis');
const { generateToolFromAI, executeTool } = require('../services/aiService');
const { logger } = require('../utils/logger');
const { validateExpertiseLimit } = require('../utils/planLimits');
const {
    validateSortField,
    validateOrderDirection,
    validatePagination,
    sanitizeInput,
    sanitizeHTML
} = require('../utils/security');
const domainSettings = require('../services/domainSettings');
const outputGalleryService = require('../services/outputGalleryService');

const router = express.Router();

// Helper function to extract client IP address
function getClientIp(req) {
    // Check if behind proxy and trust proxy is enabled
    if (req.app.get('trust proxy')) {
        // X-Forwarded-For header contains: client, proxy1, proxy2
        const forwarded = req.headers['x-forwarded-for'];
        if (forwarded) {
            // Take the first IP (original client)
            return forwarded.split(',')[0].trim();
        }
        // Fallback to X-Real-IP
        if (req.headers['x-real-ip']) {
            return req.headers['x-real-ip'];
        }
    }
    // Direct connection or proxy not trusted
    return req.socket.remoteAddress || req.connection.remoteAddress || null;
}

// POST /api/tools/execute - Public endpoint for tool execution
router.post('/execute', async (req, res) => {
    try {
        const { tool_id, inputs, subdomain, stream = false } = req.body;

        // Validate input
        if (!tool_id || !inputs) {
            return res.status(400).json({
                error: 'Missing required fields',
                message: 'tool_id and inputs are required'
            });
        }

        // Get tool configuration
        const toolResult = await query(`
            SELECT p.*,
                   array_agg(
                       json_build_object(
                           'field_name', pf.field_name,
                           'field_label', pf.field_label,
                           'field_type', pf.field_type,
                           'field_required', pf.field_required
                       ) ORDER BY pf.sort_order
                   ) as fields
            FROM projects p
            LEFT JOIN project_fields pf ON pf.project_id = p.id
            WHERE p.id = $1
            GROUP BY p.id
        `, [tool_id]);

        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'The specified tool does not exist'
            });
        }

        const tool = toolResult.rows[0];

        // Validate required fields
        if (tool.fields) {
            for (const field of tool.fields) {
                if (field.field_required && !inputs[field.field_name]) {
                    return res.status(400).json({
                        error: 'Missing required field',
                        message: `${field.field_label} is required`
                    });
                }
            }
        }

        // Get AI optimization settings for cache control
        const { getEffectiveAISettings } = require('../services/aiService');
        const aiSettings = await getEffectiveAISettings(tool);

        // Generate cache key from tool_id and inputs
        const inputHash = crypto.createHash('md5')
            .update(JSON.stringify(inputs))
            .digest('hex');
        const cacheKey = `tool:exec:${tool_id}:${inputHash}`;

        // Check cache (unless skipCache is requested, streaming, or cache disabled for this tool)
        if (!req.body.skipCache && !stream && aiSettings.cache_enabled) {
            const cached = await cache.get(cacheKey);
            if (cached) {
                logger.info(`Cache hit for tool ${tool_id} (TTL: ${aiSettings.cache_ttl}s)`);
                return res.json({
                    ...cached,
                    cached: true,
                    cached_at: cached.timestamp
                });
            }
        }

        // Handle streaming responses
        if (stream) {
            logger.info(`Streaming response for tool ${tool_id}`);

            // Set SSE headers
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');
            res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering

            // Send initial metadata
            res.write(`data: ${JSON.stringify({
                type: 'start',
                tool_name: tool.name,
                timestamp: new Date().toISOString()
            })}\n\n`);

            try {
                // Execute with streaming
                const aiStream = await executeTool(tool, inputs, {
                    stream: true,
                    temperature: tool.settings?.temperature || 0.7,
                    max_tokens: tool.settings?.max_tokens || 2000
                });

                let fullContent = '';

                // Stream chunks to client
                for await (const chunk of aiStream) {
                    if (chunk.type === 'content_block_delta' && chunk.delta?.text) {
                        const text = chunk.delta.text;
                        fullContent += text;

                        res.write(`data: ${JSON.stringify({
                            type: 'content',
                            content: text,
                            timestamp: new Date().toISOString()
                        })}\n\n`);
                    }
                }

                // Save output to gallery if enabled (streaming completed)
                if (tool.enable_public_gallery && fullContent) {
                    try {
                        const galleryOutput = await outputGalleryService.saveOutput({
                            projectId: tool.id,
                            userId: req.user?.id || null,
                            sessionId: req.sessionID || null,
                            inputs: inputs,
                            output: fullContent,
                            tokensUsed: {}, // Token info not available in streaming mode
                            modelUsed: tool.settings?.model || 'claude-3-opus-20240229',
                            cost: 0, // Cost not available in streaming mode
                            generationTimeMs: null,
                            ipAddress: getClientIp(req),
                            userAgent: req.headers['user-agent'] || null,
                            isPublic: true
                        });

                        logger.info(`Streaming output saved to gallery: ${galleryOutput.id}`);

                        // Send gallery info event
                        res.write(`data: ${JSON.stringify({
                            type: 'gallery',
                            share_token: galleryOutput.share_token,
                            share_url: `/o/${galleryOutput.share_token}`,
                            gallery_url: `/gallery/${tool.slug}`
                        })}\n\n`);
                    } catch (galleryError) {
                        logger.error('Failed to save streaming output to gallery:', galleryError);
                    }
                }

                // Send completion event
                res.write(`data: ${JSON.stringify({
                    type: 'done',
                    timestamp: new Date().toISOString()
                })}\n\n`);

                // Cache the complete response (if cache is enabled)
                if (aiSettings.cache_enabled) {
                    const response = {
                        success: true,
                        result: fullContent,
                        tool_name: tool.name,
                        timestamp: new Date().toISOString()
                    };
                    await cache.set(cacheKey, response, aiSettings.cache_ttl);
                    logger.info(`Cached streaming response for tool ${tool_id} (TTL: ${aiSettings.cache_ttl}s)`);
                }

                res.end();
            } catch (streamError) {
                logger.error('Streaming error:', streamError);
                res.write(`data: ${JSON.stringify({
                    type: 'error',
                    message: 'Streaming failed',
                    timestamp: new Date().toISOString()
                })}\n\n`);
                res.end();
            }

            return;
        }

        // Non-streaming execution
        const executionStartTime = Date.now();
        const aiResponse = await executeTool(tool, inputs, {
            temperature: tool.settings?.temperature || 0.7,
            max_tokens: tool.settings?.max_tokens || 2000
        });
        const executionTimeMs = Date.now() - executionStartTime;

        // Note: executeTool already tracks usage in analytics_events

        // Save output to gallery if enabled for this tool
        let galleryOutput = null;
        if (tool.enable_public_gallery) {
            try {
                galleryOutput = await outputGalleryService.saveOutput({
                    projectId: tool.id,
                    userId: req.user?.id || null,
                    sessionId: req.sessionID || null,
                    inputs: inputs,
                    output: aiResponse.result,
                    tokensUsed: aiResponse.usage || {},
                    modelUsed: aiResponse.model || tool.settings?.model || 'claude-3-opus-20240229',
                    cost: aiResponse.cost || 0,
                    generationTimeMs: executionTimeMs,
                    ipAddress: getClientIp(req),
                    userAgent: req.headers['user-agent'] || null,
                    isPublic: true
                });

                logger.info(`Output saved to gallery: ${galleryOutput.id} (${galleryOutput.share_token})`);
            } catch (galleryError) {
                // Log error but don't fail the request
                logger.error('Failed to save output to gallery:', galleryError);
            }
        }

        // Prepare response
        const response = {
            success: true,
            result: aiResponse.result,
            tool_name: tool.name,
            timestamp: new Date().toISOString()
        };

        // Include gallery info if output was saved
        if (galleryOutput) {
            response.gallery = {
                share_token: galleryOutput.share_token,
                share_url: `/o/${galleryOutput.share_token}`,
                gallery_url: `/gallery/${tool.slug}`
            };
        }

        // ========================================
        // UNIVERSAL PDF GENERATION
        // Generate PDF for any tool that has pdf output enabled
        // ========================================
        const outputFormats = tool.output_formats || {};

        if (outputFormats.pdf === true) {
            try {
                // Check for specialized PDF generator (like pumpkin carving)
                let pdfResult;

                if (tool.slug && tool.slug.includes('pumpkin') && tool.slug.includes('carving')) {
                    // Use specialized pumpkin PDF service
                    const pumpkinPdfService = require('../services/pumpkinPdfService');
                    const carvingWidth = parseFloat(inputs.pumpkin_width || inputs.carving_width) || 8;
                    const carvingHeight = parseFloat(inputs.pumpkin_height || inputs.carving_height) || 10;

                    pdfResult = await pumpkinPdfService.generateTemplate({
                        designDescription: aiResponse.result,
                        carvingWidth,
                        carvingHeight,
                        designType: inputs.design_type || 'classic',
                        customDescription: inputs.custom_design_description || '',
                        userId: req.user?.id || 'anonymous',
                        projectId: tool.id
                    });
                } else {
                    // Use universal PDF generator for all other tools
                    const pdfGenerator = require('../services/pdfGenerator');

                    pdfResult = await pdfGenerator.generatePDF({
                        userId: req.user?.id || 'anonymous',
                        toolId: tool.id,
                        toolName: tool.name,
                        output: aiResponse.result,
                        template: tool.pdf_template || 'simple',
                        includeWatermark: tool.enable_watermark || false,
                        metadata: {
                            inputs,
                            tool_category: tool.category,
                            generated_at: new Date().toISOString()
                        }
                    });
                }

                // Save to user's storage if authenticated
                if (req.user?.id) {
                    const storageResponse = await query(`
                        INSERT INTO generated_files (
                            user_id, project_id, file_type, file_path,
                            original_filename, mime_type, file_size_bytes, metadata
                        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                        RETURNING id
                    `, [
                        req.user.id,
                        tool.id,
                        'pdf',
                        pdfResult.relativePath,
                        pdfResult.filename,
                        pdfResult.mimeType || 'application/pdf',
                        pdfResult.fileSize,
                        JSON.stringify({
                            inputs,
                            generated_at: new Date().toISOString()
                        })
                    ]);

                    // Update user storage usage (10MB limit)
                    const newUsageMB = pdfResult.fileSize / (1024 * 1024);
                    await query(`
                        UPDATE users
                        SET storage_used_mb = COALESCE(storage_used_mb, 0) + $1
                        WHERE id = $2
                    `, [newUsageMB, req.user.id]);

                    response.pdf = {
                        file_id: storageResponse.rows[0].id,
                        download_url: `/api/storage/download/${storageResponse.rows[0].id}`,
                        filename: pdfResult.filename,
                        size_bytes: pdfResult.fileSize,
                        saved_to_account: true
                    };

                    logger.info('PDF saved to user account', {
                        userId: req.user.id,
                        toolId: tool.id,
                        fileId: storageResponse.rows[0].id,
                        sizeMB: newUsageMB.toFixed(2)
                    });
                } else {
                    // For anonymous users, provide temporary download link
                    response.pdf = {
                        download_url: `/api/tools/download-temp-pdf?path=${encodeURIComponent(pdfResult.relativePath)}`,
                        filename: pdfResult.filename,
                        size_bytes: pdfResult.fileSize,
                        saved_to_account: false,
                        note: 'Login to save PDFs permanently to your account (10MB storage included)'
                    };

                    logger.info('PDF generated for anonymous user', {
                        toolId: tool.id,
                        tempPath: pdfResult.relativePath
                    });
                }

            } catch (pdfError) {
                logger.error('PDF generation failed:', pdfError);
                // Don't fail the whole request, just log the error
                response.pdf_error = 'PDF generation failed, but text result is available';
            }
        }

        // ========================================
        // UNIVERSAL IMAGE GENERATION
        // Generate images for tools that have image output enabled
        // ========================================
        if (outputFormats.image === true) {
            try {
                // TODO: Implement image generation
                // This would integrate with DALL-E, Stable Diffusion, or Midjourney APIs
                // For now, log that image generation is requested
                logger.info('Image generation requested but not yet implemented', {
                    toolId: tool.id,
                    toolName: tool.name
                });

                response.image_note = 'Image generation feature coming soon. The tool creator enabled image output for this tool.';
            } catch (imageError) {
                logger.error('Image generation failed:', imageError);
                response.image_error = 'Image generation failed';
            }
        }

        // Cache the response (if cache is enabled for this tool)
        if (aiSettings.cache_enabled) {
            await cache.set(cacheKey, response, aiSettings.cache_ttl);
            logger.debug(`Cached response for tool ${tool_id} with TTL ${aiSettings.cache_ttl}s`);
        } else {
            logger.debug(`Cache disabled for tool ${tool_id} - not caching response`);
        }

        res.json(response);

    } catch (error) {
        logger.error('Tool execution error:', error);
        res.status(500).json({
            error: 'Execution failed',
            message: 'Failed to generate response. Please try again.'
        });
    }
});

// GET /api/projects/public - Public endpoint to get list of public tools
router.get('/public', async (req, res) => {
    try {
        const { category, limit = 50, offset = 0 } = req.query;

        let whereClause = '(p.is_public = true OR p.is_published = true)';
        const params = [];

        // Add category filter if provided
        if (category) {
            params.push(category);
            whereClause += ` AND p.category = $${params.length}`;
        }

        // Get public tools with deployment info
        const result = await query(`
            SELECT
                p.id,
                p.name,
                p.slug,
                p.description,
                p.category,
                p.icon_url,
                p.metadata,
                p.created_at,
                COUNT(DISTINCT ter.id)::integer as usage_count,
                COALESCE(
                    json_agg(
                        json_build_object(
                            'subdomain', d.subdomain,
                            'custom_domain', d.custom_domain,
                            'status', d.status
                        )
                    ) FILTER (WHERE d.id IS NOT NULL AND d.status = 'active'),
                    '[]'::json
                ) as deployments
            FROM projects p
            LEFT JOIN deployments d ON d.project_id = p.id AND d.status = 'active'
            LEFT JOIN tool_execution_results ter ON ter.project_id = p.id
            WHERE ${whereClause}
            GROUP BY p.id
            ORDER BY p.created_at DESC
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `, [...params, limit, offset]);

        res.json({
            success: true,
            projects: result.rows,
            total: result.rows.length,
            limit: parseInt(limit),
            offset: parseInt(offset)
        });

    } catch (error) {
        logger.error('Get public tools error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve tools',
            message: error.message
        });
    }
});

// GET /api/public/tools/:slug - Public endpoint to get tool details
router.get('/public/:slug', async (req, res) => {
    try {
        const { slug } = req.params;
        
        // Get tool with fields
        const toolResult = await query(`
            SELECT p.id, p.name, p.slug, p.description,
                   p.category, p.is_public, p.version, p.enable_public_gallery,
                   json_build_object(
                       'primary_color', p.settings->'primary_color',
                       'secondary_color', p.settings->'secondary_color',
                       'show_branding', COALESCE((p.settings->>'show_branding')::boolean, true)
                   ) as settings,
                   COALESCE(
                       json_agg(
                           json_build_object(
                               'id', pf.id,
                               'field_name', pf.field_name,
                               'field_label', pf.field_label,
                               'field_type', pf.field_type,
                               'field_placeholder', pf.field_placeholder,
                               'field_description', pf.field_description,
                               'field_required', pf.field_required,
                               'field_default_value', pf.field_default_value,
                               'choices', (
                                   SELECT json_agg(
                                       json_build_object(
                                           'value', pc.choice_value,
                                           'label', pc.choice_label
                                       ) ORDER BY pc.sort_order
                                   )
                                   FROM project_choices pc
                                   WHERE pc.field_id = pf.id
                               )
                           ) ORDER BY pf.sort_order
                       ) FILTER (WHERE pf.id IS NOT NULL),
                       '[]'::json
                   ) as fields
            FROM projects p
            LEFT JOIN project_fields pf ON pf.project_id = p.id
            WHERE p.slug = $1 AND (p.is_public = true OR p.is_published = true)
            GROUP BY p.id
        `, [slug]);
        
        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'The requested tool does not exist or is not public'
            });
        }
        
        const tool = toolResult.rows[0];
        
        // Get deployment status
        const deploymentResult = await query(`
            SELECT subdomain, custom_domain, status
            FROM deployments
            WHERE project_id = $1 AND status = 'active'
            ORDER BY deployed_at DESC
            LIMIT 1
        `, [tool.id]);
        
        if (deploymentResult.rows.length > 0) {
            tool.deployment = deploymentResult.rows[0];
        }
        
        res.json({
            success: true,
            tool: tool
        });
        
    } catch (error) {
        logger.error('Get public tool error:', error);
        res.status(500).json({
            error: 'Failed to retrieve tool',
            message: 'Could not load tool information'
        });
    }
});

// GET /api/tools
router.get('/', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const userRole = req.user.role;
        const isAdmin = ['admin', 'superadmin'].includes(userRole);
        const userClients = req.user.user_clients || [];
        const userClientIds = userClients.map(c => c.client_id);
        const { 
            page = 1, 
            limit = 20, 
            search, 
            category, 
            expertise_id,
            status,
            sort = 'created_at',
            order = 'desc',
            client_id 
        } = req.query;
        
        const offset = (page - 1) * limit;
        
        let toolsQuery = `
            SELECT 
                p.*,
                u.email as owner_email,
                u.first_name || ' ' || u.last_name as owner_name,
                c.name as client_name,
                c.slug as client_slug,
                COUNT(DISTINCT pf.id) as field_count,
                COUNT(DISTINCT d.id) as deployment_count,
                d.subdomain as active_subdomain,
                d.custom_domain,
                COALESCE(
                    json_agg(
                        DISTINCT jsonb_build_object(
                            'id', e.id,
                            'name', e.name,
                            'slug', e.slug,
                            'icon', e.icon
                        ) ORDER BY jsonb_build_object(
                            'id', e.id,
                            'name', e.name,
                            'slug', e.slug,
                            'icon', e.icon
                        )
                    ) FILTER (WHERE e.id IS NOT NULL),
                    '[]'::json
                ) as expertise
            FROM projects p
            JOIN users u ON u.id = p.user_id
            LEFT JOIN clients c ON c.id = p.client_id
            LEFT JOIN project_fields pf ON pf.project_id = p.id
            LEFT JOIN deployments d ON d.project_id = p.id AND d.status = 'active'
            LEFT JOIN project_expertise pe ON pe.project_id = p.id
            LEFT JOIN ai_expertise e ON e.id = pe.expertise_id
        `;
        
        const conditions = [];
        const queryParams = [];
        let paramCount = 1;

        // Client-based filtering logic with SUPERADMIN BYPASS
        if (userRole === 'superadmin') {
            // SUPERADMIN BYPASS: See ALL tools in the system
            // If client_id is provided, optionally filter by it
            if (client_id) {
                conditions.push(`p.client_id = $${paramCount}`);
                queryParams.push(client_id);
                paramCount++;
            }
            // Otherwise no filter - see EVERYTHING
            logger.debug('Superadmin accessing tools API - showing all tools');
        } else if (isAdmin) {
            // Admin (non-superadmin): if client_id provided, filter by that client; otherwise show all within their scope
            if (client_id) {
                conditions.push(`p.client_id = $${paramCount}`);
                queryParams.push(client_id);
                paramCount++;
            }
        } else {
            // Regular users: ALWAYS filter by their client(s)
            if (userClientIds.length > 0) {
                const clientPlaceholders = userClientIds.map((_, idx) =>
                    `$${paramCount + idx}`
                ).join(', ');
                conditions.push(`p.client_id IN (${clientPlaceholders})`);
                userClientIds.forEach(clientId => {
                    queryParams.push(clientId);
                    paramCount++;
                });
            } else {
                // User has no clients, return empty result
                return res.json({
                    success: true,
                    tools: [],
                    pagination: {
                        page: parseInt(page),
                        limit: parseInt(limit),
                        total: 0,
                        pages: 0
                    }
                });
            }
        }
        
        // Search filter
        if (search) {
            conditions.push(`(p.name ILIKE $${paramCount} OR p.description ILIKE $${paramCount})`);
            queryParams.push(`%${search}%`);
            paramCount++;
        }
        
        // Category filter (legacy)
        if (category) {
            conditions.push(`p.category = $${paramCount}`);
            queryParams.push(category);
            paramCount++;
        }
        
        // Expertise filter
        if (expertise_id) {
            conditions.push(`pe.expertise_id = $${paramCount}`);
            queryParams.push(expertise_id);
            paramCount++;
        }
        
        // Status filter
        if (status === 'published') {
            conditions.push('p.is_published = true');
        } else if (status === 'draft') {
            conditions.push('p.is_published = false');
        } else if (status === 'deployed') {
            conditions.push('d.status = \'active\'');
        }
        
        // Add WHERE clause
        if (conditions.length > 0) {
            toolsQuery += ' WHERE ' + conditions.join(' AND ');
        }
        
        // Add GROUP BY with secure ORDER BY
        const safeSortField = validateSortField('projects', sort);
        const safeOrderDirection = validateOrderDirection(order);
        
        toolsQuery += ` 
            GROUP BY p.id, u.email, u.first_name, u.last_name, c.name, c.slug, d.id, d.subdomain, d.custom_domain
            ORDER BY p.${safeSortField} ${safeOrderDirection}
            LIMIT $${paramCount} OFFSET $${paramCount + 1}
        `;
        
        queryParams.push(limit, offset);
        
        const result = await query(toolsQuery, queryParams);
        
        // Get total count for pagination - must match main query filtering logic
        let countQuery = 'SELECT COUNT(DISTINCT p.id) FROM projects p';
        let countParams = [];

        if (userRole === 'superadmin') {
            // SUPERADMIN BYPASS: Count all tools (or filter by client_id if provided)
            if (client_id) {
                countQuery += ' WHERE p.client_id = $1';
                countParams = [client_id];
            }
            // Otherwise no WHERE clause - count ALL tools
        } else if (isAdmin && client_id) {
            countQuery += ' WHERE p.client_id = $1';
            countParams = [client_id];
        } else if (!isAdmin && userClientIds.length > 0) {
            const clientPlaceholders = userClientIds.map((_, idx) =>
                `$${idx + 1}`
            ).join(', ');
            countQuery += ` WHERE p.client_id IN (${clientPlaceholders})`;
            countParams = userClientIds;
        }
        
        const countResult = await query(countQuery, countParams);
        const totalCount = parseInt(countResult.rows[0].count);
        
        res.json({
            success: true,
            tools: result.rows,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: totalCount,
                pages: Math.ceil(totalCount / limit)
            }
        });
        
    } catch (error) {
        logger.error('Get tools error:', error);
        res.status(500).json({
            error: 'Failed to retrieve tools',
            message: 'Could not load tools list'
        });
    }
});

// GET /api/tools/:id
router.get('/:id', authenticate, validateUUID('id'), checkOwnership('project'), async (req, res) => {
    try {
        const { id } = req.params;

        // Execute all queries in parallel for better performance
        const [
            tool,
            fieldsResult,
            deploymentsResult,
            analyticsResult,
            expertiseResult
        ] = await Promise.all([
            // Get tool details
            db.findProjectById(id),

            // Get tool fields with choices
            query(`
                SELECT pf.*,
                       array_agg(
                           json_build_object(
                               'id', pc.id,
                               'value', pc.choice_value,
                               'label', pc.choice_label,
                               'weight', pc.choice_weight,
                               'sort_order', pc.sort_order
                           ) ORDER BY pc.sort_order
                       ) FILTER (WHERE pc.id IS NOT NULL) as choices
                FROM project_fields pf
                LEFT JOIN project_choices pc ON pc.field_id = pf.id
                WHERE pf.project_id = $1
                GROUP BY pf.id
                ORDER BY pf.sort_order
            `, [id]),

            // Get deployments
            query(
                'SELECT * FROM deployments WHERE project_id = $1 ORDER BY created_at DESC',
                [id]
            ),

            // Get analytics summary
            query(`
                SELECT
                    COUNT(*) as total_events,
                    COUNT(DISTINCT session_id) as unique_sessions,
                    COUNT(CASE WHEN event_type = 'tool_execution' THEN 1 END) as executions
                FROM analytics_events
                WHERE project_id = $1
            `, [id]),

            // Get expertise
            query(`
                SELECT
                    e.id,
                    e.name,
                    e.slug,
                    e.description,
                    e.icon,
                    e.is_default,
                    pe.sort_order
                FROM project_expertise pe
                JOIN ai_expertise e ON e.id = pe.expertise_id
                WHERE pe.project_id = $1
                ORDER BY pe.sort_order
            `, [id])
        ]);

        if (!tool) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'The requested tool does not exist'
            });
        }

        res.json({
            success: true,
            tool: {
                ...tool,
                fields: fieldsResult.rows,
                deployments: deploymentsResult.rows,
                analytics: analyticsResult.rows[0],
                expertise: expertiseResult.rows
            }
        });

    } catch (error) {
        logger.error('Get tool error:', error);
        res.status(500).json({
            error: 'Failed to retrieve tool',
            message: 'Could not load tool details'
        });
    }
});

// POST /api/tools
router.post('/', authenticate, validateRequest(schemas.projectCreate), invalidateCache(['tools:*', 'dashboard:*']), async (req, res) => {
    try {
        const userId = req.user.id;
        const userClients = req.user.user_clients || [];
        const userClientIds = userClients.map(c => c.client_id);
        const defaultClientId = req.user.default_client_id;
        
        let {
            name,
            slug,
            description,
            prompt_system,
            prompt_template,
            category,
            expertise_ids = [],
            tags,
            is_public,
            settings,
            client_id,
            fields = [],
            enable_public_gallery = false,
            gallery_settings = {}
        } = req.body;
        
        // Get client_id from request body or use user's default client
        if (!client_id) {
            if (!defaultClientId) {
                return res.status(400).json({
                    error: 'Client required',
                    message: 'You must belong to a client to create tools. Please contact support.'
                });
            }
            client_id = defaultClientId;
        }
        
        // Validate client membership (except for superadmin)
        const userRole = req.user.role;
        if (userRole !== 'superadmin') {
            const userBelongsToClient = req.user.user_clients?.some(c => c.client_id === client_id);
            if (!userBelongsToClient) {
                return res.status(403).json({
                    error: 'Access denied',
                    message: 'You do not belong to this client'
                });
            }
        }
        
        // Check if slug is unique for client
        const existingTool = await query(
            'SELECT id FROM projects WHERE client_id = $1 AND slug = $2',
            [client_id, slug]
        );
        
        if (existingTool.rows.length > 0) {
            return res.status(409).json({
                error: 'Duplicate slug',
                message: 'A tool with this slug already exists for this client'
            });
        }
        
        // Check user's tool limit (bypass for superadmin)
        if (userRole !== 'superadmin') {
            const subscription = await db.findActiveSubscription(userId);
            const toolLimit = subscription?.limits?.tools || 3; // Free tier default
            
            if (toolLimit !== -1) { // -1 means unlimited
                const toolCount = await query(
                    'SELECT COUNT(*) FROM projects WHERE user_id = $1',
                    [userId]
                );
                
                if (parseInt(toolCount.rows[0].count) >= toolLimit) {
                    return res.status(403).json({
                        error: 'Tool limit reached',
                        message: `Your plan allows only ${toolLimit} tools. Please upgrade to create more.`
                    });
                }
            }
        }
        
        // Validate expertise count against plan limits based on CLIENT plan, not user
        if (expertise_ids && expertise_ids.length > 0) {
            const expertiseValidation = await validateExpertiseLimit(client_id, expertise_ids.length);
            if (!expertiseValidation.valid) {
                return res.status(403).json({
                    error: 'Plan limit exceeded',
                    message: expertiseValidation.message
                });
            }
        }
        
        // Create tool with transaction
        const result = await transaction(async (client) => {
            // Create project
            const projectResult = await client.query(`
                INSERT INTO projects (
                    user_id, client_id, name, slug, description,
                    prompt_system, prompt_template, settings, metadata,
                    category, tags, is_public, enable_public_gallery, gallery_settings
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
                RETURNING *
            `, [userId, client_id, name, slug, description, prompt_system,
                prompt_template, settings || {}, {}, category, tags || [], is_public || false,
                enable_public_gallery, gallery_settings || {}]);
            
            const project = projectResult.rows[0];
            
            // Create fields if provided
            for (let i = 0; i < fields.length; i++) {
                const field = fields[i];
                
                const fieldResult = await client.query(`
                    INSERT INTO project_fields (
                        project_id, field_type, field_name, field_label,
                        field_placeholder, field_description, field_required,
                        field_validation, field_options, field_default_value,
                        field_weight, is_premium, sort_order
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                    RETURNING *
                `, [project.id, field.field_type, field.field_name, field.field_label,
                    field.field_placeholder, field.field_description, field.field_required || false,
                    field.field_validation || {}, field.field_options || [], field.field_default_value,
                    field.field_weight || 1.0, field.is_premium || false, i]);
                
                // Create choices for select/radio/checkbox fields
                if (['select', 'radio', 'checkbox'].includes(field.field_type) && field.choices) {
                    for (let j = 0; j < field.choices.length; j++) {
                        const choice = field.choices[j];
                        await client.query(`
                            INSERT INTO project_choices (
                                field_id, choice_value, choice_label, choice_weight, sort_order
                            ) VALUES ($1, $2, $3, $4, $5)
                        `, [fieldResult.rows[0].id, choice.value, choice.label, 
                            choice.weight || 1.0, j]);
                    }
                }
            }
            
            // Create project expertise associations
            if (expertise_ids && expertise_ids.length > 0) {
                for (let i = 0; i < expertise_ids.length; i++) {
                    await client.query(`
                        INSERT INTO project_expertise (project_id, expertise_id, sort_order)
                        VALUES ($1, $2, $3)
                    `, [project.id, expertise_ids[i], i]);
                }
            }
            
            return project;
        });
        
        // Track event
        await db.trackEvent({
            user_id: userId,
            project_id: result.id,
            event_type: 'tool_created',
            event_category: 'tools',
            event_action: 'create',
            metadata: { tool_name: name }
        });
        
        // Create notification
        await query(`
            INSERT INTO notifications (user_id, type, title, message, data)
            VALUES ($1, $2, $3, $4, $5)
        `, [userId, 'tool_created', 'Tool Created Successfully', 
            `Your tool "${name}" has been created successfully.`, 
            { tool_id: result.id, tool_name: name }]);
        
        logger.info(`Tool created: ${name} by user ${req.user.email}`);
        
        res.status(201).json({
            success: true,
            message: 'Tool created successfully',
            tool: result
        });
        
    } catch (error) {
        logger.error('Create tool error:', error);
        res.status(500).json({
            error: 'Failed to create tool',
            message: 'Could not create the tool'
        });
    }
});

// PUT /api/tools/:id
router.put('/:id', validateUUID('id'), checkOwnership('project'), validateRequest(schemas.projectUpdate), 
    invalidateCache(['tools:*', 'dashboard:*']), async (req, res) => {
    try {
        const { id } = req.params;
        const updates = req.body;
        
        // Update tool
        const result = await query(`
            UPDATE projects
            SET ${Object.keys(updates).map((key, i) => `${key} = $${i + 2}`).join(', ')},
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
            RETURNING *
        `, [id, ...Object.values(updates)]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'The requested tool does not exist'
            });
        }
        
        // Track event
        await db.trackEvent({
            user_id: req.user.id,
            project_id: id,
            event_type: 'tool_updated',
            event_category: 'tools',
            event_action: 'update',
            metadata: { changes: Object.keys(updates) }
        });
        
        logger.info(`Tool updated: ${id} by user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Tool updated successfully',
            tool: result.rows[0]
        });
        
    } catch (error) {
        logger.error('Update tool error:', error);
        res.status(500).json({
            error: 'Failed to update tool',
            message: 'Could not update the tool'
        });
    }
});

// DELETE /api/tools/:id
router.delete('/:id', validateUUID('id'), checkOwnership('project'), 
    invalidateCache(['tools:*', 'dashboard:*']), async (req, res) => {
    try {
        const { id } = req.params;
        
        // Check if tool has active deployments
        const deploymentCheck = await query(
            'SELECT COUNT(*) FROM deployments WHERE project_id = $1 AND status = $2',
            [id, 'active']
        );
        
        if (parseInt(deploymentCheck.rows[0].count) > 0) {
            return res.status(400).json({
                error: 'Cannot delete',
                message: 'Tool has active deployments. Please deactivate them first.'
            });
        }
        
        // Delete tool (cascades to fields, choices, deployments)
        await query('DELETE FROM projects WHERE id = $1', [id]);
        
        // Track event
        await db.trackEvent({
            user_id: req.user.id,
            event_type: 'tool_deleted',
            event_category: 'tools',
            event_action: 'delete',
            metadata: { tool_id: id }
        });
        
        logger.info(`Tool deleted: ${id} by user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Tool deleted successfully'
        });
        
    } catch (error) {
        logger.error('Delete tool error:', error);
        res.status(500).json({
            error: 'Failed to delete tool',
            message: 'Could not delete the tool'
        });
    }
});

// POST /api/tools/:id/deploy - Direct deployment endpoint
router.post('/:id/deploy', validateUUID('id'), checkOwnership('project'), async (req, res) => {
    try {
        const { id } = req.params;
        const { subdomain, custom_domain } = req.body;
        
        // Validate subdomain
        if (!subdomain) {
            return res.status(400).json({
                error: 'Subdomain required',
                message: 'Please provide a subdomain for deployment'
            });
        }
        
        // Get tool details
        const toolResult = await query(
            'SELECT * FROM projects WHERE id = $1',
            [id]
        );
        
        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'The specified tool does not exist'
            });
        }
        
        const tool = toolResult.rows[0];
        
        // Check if subdomain is available
        const subdomainCheck = await query(
            'SELECT id FROM deployments WHERE subdomain = $1 AND status = $2',
            [subdomain, 'active']
        );
        
        if (subdomainCheck.rows.length > 0) {
            return res.status(409).json({
                error: 'Subdomain taken',
                message: 'This subdomain is already in use'
            });
        }
        
        // Create deployment
        const deployment = await transaction(async (client) => {
            // Deactivate any existing deployments for this tool
            await client.query(
                'UPDATE deployments SET status = $1 WHERE project_id = $2 AND status = $3',
                ['inactive', id, 'active']
            );
            
            // Create new deployment
            const result = await client.query(`
                INSERT INTO deployments (
                    project_id, version, subdomain, custom_domain,
                    ssl_enabled, status, deployment_config
                ) VALUES ($1, $2, $3, $4, $5, $6, $7)
                RETURNING *
            `, [id, tool.version || '1.0.0', subdomain, custom_domain,
                true, 'pending', {}]);
            
            return result.rows[0];
        });
        
        // Deploy the tool asynchronously
        const { deployTool } = require('../services/deploymentService');
        deployTool(deployment.id, tool, subdomain)
            .then(() => {
                // Update deployment status
                query(
                    'UPDATE deployments SET status = $1, deployed_at = NOW() WHERE id = $2',
                    ['active', deployment.id]
                );
                
                logger.info(`Tool ${id} deployed to ${subdomain} via direct deploy`);
            })
            .catch(error => {
                // Update deployment status
                query(
                    'UPDATE deployments SET status = $1, error_log = $2 WHERE id = $3',
                    ['failed', error.message, deployment.id]
                );
                
                logger.error(`Deployment failed for tool ${id}:`, error);
            });

        const deploymentUrl = await domainSettings.buildToolUrl(subdomain);

        logger.info(`Deployment initiated for tool ${id} by user ${req.user.email}`);
        
        res.status(201).json({
            success: true,
            message: 'Deployment initiated',
            deployment: {
                ...deployment,
                url: deploymentUrl
            }
        });
        
    } catch (error) {
        logger.error('Deploy tool error:', error);
        res.status(500).json({
            error: 'Deployment failed',
            message: 'Could not deploy the tool'
        });
    }
});

// POST /api/tools/:id/fields
router.post('/:id/fields', validateUUID('id'), checkOwnership('project'), 
    validateRequest(schemas.fieldCreate), async (req, res) => {
    try {
        const { id } = req.params;
        const fieldData = req.body;
        
        // Get current field count for sort order
        const fieldCount = await query(
            'SELECT COUNT(*) FROM project_fields WHERE project_id = $1',
            [id]
        );
        
        const sortOrder = fieldData.sort_order ?? parseInt(fieldCount.rows[0].count);
        
        // Create field
        const result = await transaction(async (client) => {
            const fieldResult = await client.query(`
                INSERT INTO project_fields (
                    project_id, field_type, field_name, field_label,
                    field_placeholder, field_description, field_required,
                    field_validation, field_options, field_default_value,
                    field_weight, is_premium, sort_order
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                RETURNING *
            `, [id, fieldData.field_type, fieldData.field_name, fieldData.field_label,
                fieldData.field_placeholder, fieldData.field_description, 
                fieldData.field_required || false, fieldData.field_validation || {},
                fieldData.field_options || [], fieldData.field_default_value,
                fieldData.field_weight || 1.0, fieldData.is_premium || false, sortOrder]);
            
            const field = fieldResult.rows[0];
            
            // Create choices if provided
            if (fieldData.choices && ['select', 'radio', 'checkbox'].includes(fieldData.field_type)) {
                const choices = [];
                for (let i = 0; i < fieldData.choices.length; i++) {
                    const choice = fieldData.choices[i];
                    const choiceResult = await client.query(`
                        INSERT INTO project_choices (
                            field_id, choice_value, choice_label, choice_weight, sort_order
                        ) VALUES ($1, $2, $3, $4, $5)
                        RETURNING *
                    `, [field.id, choice.value, choice.label, choice.weight || 1.0, i]);
                    choices.push(choiceResult.rows[0]);
                }
                field.choices = choices;
            }
            
            return field;
        });
        
        logger.info(`Field added to tool ${id} by user ${req.user.email}`);
        
        res.status(201).json({
            success: true,
            message: 'Field added successfully',
            field: result
        });
        
    } catch (error) {
        logger.error('Add field error:', error);
        res.status(500).json({
            error: 'Failed to add field',
            message: 'Could not add field to tool'
        });
    }
});

// PUT /api/tools/:id/fields/:fieldId
router.put('/:id/fields/:fieldId', validateUUID('id'), validateUUID('fieldId'), 
    checkOwnership('project'), async (req, res) => {
    try {
        const { id, fieldId } = req.params;
        const updates = req.body;
        
        // Verify field belongs to project
        const fieldCheck = await query(
            'SELECT * FROM project_fields WHERE id = $1 AND project_id = $2',
            [fieldId, id]
        );
        
        if (fieldCheck.rows.length === 0) {
            return res.status(404).json({
                error: 'Field not found',
                message: 'The requested field does not exist'
            });
        }
        
        // Update field
        const result = await query(`
            UPDATE project_fields
            SET ${Object.keys(updates).map((key, i) => `${key} = $${i + 2}`).join(', ')},
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
            RETURNING *
        `, [fieldId, ...Object.values(updates)]);
        
        logger.info(`Field ${fieldId} updated in tool ${id} by user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Field updated successfully',
            field: result.rows[0]
        });
        
    } catch (error) {
        logger.error('Update field error:', error);
        res.status(500).json({
            error: 'Failed to update field',
            message: 'Could not update the field'
        });
    }
});

// DELETE /api/tools/:id/fields/:fieldId
router.delete('/:id/fields/:fieldId', validateUUID('id'), validateUUID('fieldId'), 
    checkOwnership('project'), async (req, res) => {
    try {
        const { id, fieldId } = req.params;
        
        // Verify field belongs to project
        const fieldCheck = await query(
            'SELECT * FROM project_fields WHERE id = $1 AND project_id = $2',
            [fieldId, id]
        );
        
        if (fieldCheck.rows.length === 0) {
            return res.status(404).json({
                error: 'Field not found',
                message: 'The requested field does not exist'
            });
        }
        
        // Delete field (cascades to choices)
        await query('DELETE FROM project_fields WHERE id = $1', [fieldId]);
        
        logger.info(`Field ${fieldId} deleted from tool ${id} by user ${req.user.email}`);
        
        res.json({
            success: true,
            message: 'Field deleted successfully'
        });
        
    } catch (error) {
        logger.error('Delete field error:', error);
        res.status(500).json({
            error: 'Failed to delete field',
            message: 'Could not delete the field'
        });
    }
});

// POST /api/tools/:id/duplicate
router.post('/:id/duplicate', validateUUID('id'), checkOwnership('project'), async (req, res) => {
    try {
        const { id } = req.params;
        const { name, slug } = req.body;
        
        // Get original tool
        const originalTool = await db.findProjectById(id);
        
        if (!originalTool) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'The requested tool does not exist'
            });
        }
        
        // Create duplicate
        const newTool = await transaction(async (client) => {
            // Duplicate project
            const projectResult = await client.query(`
                INSERT INTO projects (
                    user_id, client_id, name, slug, description,
                    prompt_system, prompt_template, settings, metadata,
                    category, tags, is_public
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                RETURNING *
            `, [req.user.id, originalTool.client_id, name || `${originalTool.name} (Copy)`, 
                slug || `${originalTool.slug}-copy-${Date.now()}`, originalTool.description,
                originalTool.prompt_system, originalTool.prompt_template, 
                originalTool.settings, originalTool.metadata, originalTool.category, 
                originalTool.tags, false]);
            
            const project = projectResult.rows[0];
            
            // Duplicate fields
            const fieldsResult = await client.query(
                'SELECT * FROM project_fields WHERE project_id = $1 ORDER BY sort_order',
                [id]
            );
            
            for (const field of fieldsResult.rows) {
                const newFieldResult = await client.query(`
                    INSERT INTO project_fields (
                        project_id, field_type, field_name, field_label,
                        field_placeholder, field_description, field_required,
                        field_validation, field_options, field_default_value,
                        field_weight, is_premium, sort_order
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                    RETURNING *
                `, [project.id, field.field_type, field.field_name, field.field_label,
                    field.field_placeholder, field.field_description, field.field_required,
                    field.field_validation, field.field_options, field.field_default_value,
                    field.field_weight, field.is_premium, field.sort_order]);
                
                // Duplicate choices
                const choicesResult = await client.query(
                    'SELECT * FROM project_choices WHERE field_id = $1 ORDER BY sort_order',
                    [field.id]
                );
                
                for (const choice of choicesResult.rows) {
                    await client.query(`
                        INSERT INTO project_choices (
                            field_id, choice_value, choice_label, choice_weight, sort_order
                        ) VALUES ($1, $2, $3, $4, $5)
                    `, [newFieldResult.rows[0].id, choice.choice_value, choice.choice_label,
                        choice.choice_weight, choice.sort_order]);
                }
            }
            
            return project;
        });
        
        logger.info(`Tool ${id} duplicated as ${newTool.id} by user ${req.user.email}`);
        
        res.status(201).json({
            success: true,
            message: 'Tool duplicated successfully',
            tool: newTool
        });
        
    } catch (error) {
        logger.error('Duplicate tool error:', error);
        res.status(500).json({
            error: 'Failed to duplicate tool',
            message: 'Could not duplicate the tool'
        });
    }
});

// POST /api/tools/generate
router.post('/generate', async (req, res) => {
    try {
        const { description, type, audience, features } = req.body;

        // Use AI to generate tool configuration
        const generatedTool = await generateToolFromAI({
            description,
            type,
            audience,
            features
        });

        res.json({
            success: true,
            message: 'Tool configuration generated',
            tool: generatedTool
        });

    } catch (error) {
        logger.error('Generate tool error:', error);
        res.status(500).json({
            error: 'Failed to generate tool',
            message: 'Could not generate tool configuration'
        });
    }
});

// GET /api/tools/:id/ai-settings
// Get AI optimization settings for a specific tool
router.get('/:id/ai-settings', authenticate, async (req, res) => {
    try {
        const toolId = req.params.id;

        // Get tool with ownership check
        const toolResult = await query(
            'SELECT id, user_id, name, settings FROM projects WHERE id = $1',
            [toolId]
        );

        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Not found',
                message: 'Tool not found'
            });
        }

        const tool = toolResult.rows[0];

        // Check ownership (unless admin/superadmin)
        if (req.user.role !== 'admin' && req.user.role !== 'superadmin' && tool.user_id !== req.user.id) {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'You do not have permission to view this tool'
            });
        }

        // Get AI optimization settings from tool settings
        const aiSettings = tool.settings?.ai_optimization || {
            use_global: true,
            model: null,
            provider: null,
            cache_enabled: null,
            cache_ttl: null
        };

        res.json({
            success: true,
            data: {
                tool_id: tool.id,
                tool_name: tool.name,
                ai_settings: aiSettings
            }
        });

    } catch (error) {
        logger.error('Get tool AI settings error:', error);
        res.status(500).json({
            error: 'Failed to retrieve settings',
            message: 'Could not retrieve AI optimization settings'
        });
    }
});

// PUT /api/tools/:id/ai-settings
// Update AI optimization settings for a specific tool
router.put('/:id/ai-settings', authenticate, async (req, res) => {
    try {
        const toolId = req.params.id;
        const {
            use_global = true,
            model = null,
            provider = null,
            cache_enabled = null,
            cache_ttl = null
        } = req.body;

        // Get tool with ownership check
        const toolResult = await query(
            'SELECT id, user_id, name, settings FROM projects WHERE id = $1',
            [toolId]
        );

        if (toolResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Not found',
                message: 'Tool not found'
            });
        }

        const tool = toolResult.rows[0];

        // Check ownership (unless admin/superadmin)
        if (req.user.role !== 'admin' && req.user.role !== 'superadmin' && tool.user_id !== req.user.id) {
            return res.status(403).json({
                error: 'Forbidden',
                message: 'You do not have permission to modify this tool'
            });
        }

        // Validate provider if specified
        if (provider && !['anthropic', 'openai'].includes(provider)) {
            return res.status(400).json({
                error: 'Validation error',
                message: 'Provider must be "anthropic" or "openai"'
            });
        }

        // Validate cache_ttl if specified
        if (cache_ttl !== null && (isNaN(cache_ttl) || cache_ttl < 0 || cache_ttl > 86400)) {
            return res.status(400).json({
                error: 'Validation error',
                message: 'cache_ttl must be a number between 0 and 86400'
            });
        }

        // Build AI optimization settings object
        const aiSettings = {
            use_global,
            model,
            provider,
            cache_enabled,
            cache_ttl
        };

        // Get current settings and merge
        const currentSettings = tool.settings || {};
        const updatedSettings = {
            ...currentSettings,
            ai_optimization: aiSettings
        };

        // Update tool settings
        await query(
            `UPDATE projects
             SET settings = $1, updated_at = NOW()
             WHERE id = $2`,
            [JSON.stringify(updatedSettings), toolId]
        );

        logger.info(`Tool AI settings updated: ${tool.name}`, {
            toolId,
            userId: req.user.id,
            use_global,
            model,
            provider,
            cache_enabled
        });

        res.json({
            success: true,
            message: 'AI optimization settings updated',
            data: {
                tool_id: toolId,
                ai_settings: aiSettings
            }
        });

    } catch (error) {
        logger.error('Update tool AI settings error:', error);
        res.status(500).json({
            error: 'Failed to update settings',
            message: 'Could not update AI optimization settings'
        });
    }
});

module.exports = router;
