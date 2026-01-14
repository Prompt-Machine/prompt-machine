/**
 * Sub-Tool Routes
 * Handles nested tool deployment operations
 *
 * Base path: /api/subtool
 */

const express = require('express');
const { query } = require('../config/database');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const subtoolHandler = require('../services/capabilities/handlers/subtool');

const router = express.Router();

// ==========================================
// SUB-TOOL MANAGEMENT ENDPOINTS
// ==========================================

/**
 * POST /api/subtool/create
 * Create a new sub-tool deployment
 * Requires authentication
 */
router.post('/create', authenticate, async (req, res) => {
  try {
    const { parentToolId, name, description, initialData, config, visibility } = req.body;

    if (!parentToolId) {
      return res.status(400).json({
        success: false,
        error: 'parentToolId is required'
      });
    }

    if (!name) {
      return res.status(400).json({
        success: false,
        error: 'name is required'
      });
    }

    // Verify parent tool exists and has sub-tools enabled
    const parentResult = await query(`
      SELECT p.id, p.user_id, d.id as deployment_id, d.subdomain,
             pts.subtool_enabled
      FROM pe25_projects p
      LEFT JOIN pe25_deployments d ON d.project_id = p.id AND d.is_active = true
      LEFT JOIN parent_tool_subtool_settings pts ON pts.project_id = p.id
      WHERE p.id = $1
    `, [parentToolId]);

    if (parentResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Parent tool not found'
      });
    }

    const parent = parentResult.rows[0];

    if (!parent.subtool_enabled) {
      return res.status(403).json({
        success: false,
        error: 'Sub-tool creation is not enabled for this tool'
      });
    }

    if (!parent.deployment_id) {
      return res.status(400).json({
        success: false,
        error: 'Parent tool must be deployed before creating sub-tools'
      });
    }

    const result = await subtoolHandler.execute('subtool.create', {
      name,
      description,
      initialData,
      config,
      visibility
    }, {
      toolId: parentToolId,
      userId: req.user.id,
      deploymentId: parent.deployment_id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool creation error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/subtool/list
 * List user's sub-tools
 */
router.get('/list', authenticate, async (req, res) => {
  try {
    const { parentToolId, limit = 50, offset = 0, status = 'active' } = req.query;

    let deploymentId = null;
    if (parentToolId) {
      const deploymentResult = await query(`
        SELECT d.id FROM pe25_deployments d
        WHERE d.project_id = $1 AND d.is_active = true
      `, [parentToolId]);

      if (deploymentResult.rows.length > 0) {
        deploymentId = deploymentResult.rows[0].id;
      }
    }

    const result = await subtoolHandler.execute('subtool.list', {
      limit: parseInt(limit),
      offset: parseInt(offset),
      status
    }, {
      userId: req.user.id,
      deploymentId
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool list error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/subtool/:id
 * Get a specific sub-tool
 */
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { shareToken } = req.query;

    const result = await query(`
      SELECT sd.*, pd.subdomain as parent_subdomain, p.name as parent_name
      FROM pe25_sub_deployments sd
      JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
      JOIN pe25_projects p ON p.id = sd.parent_project_id
      WHERE (sd.id = $1 OR sd.slug = $1)
        AND sd.status = 'active'
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Sub-tool not found'
      });
    }

    const subTool = result.rows[0];

    // Check access
    const hasAccess =
      subTool.visibility === 'public' ||
      (req.user && subTool.creator_user_id === req.user.id) ||
      (shareToken && subTool.share_token === shareToken) ||
      (subTool.visibility === 'unlisted');

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    // Increment view count
    await query(`
      UPDATE pe25_sub_deployments
      SET view_count = view_count + 1, last_accessed_at = NOW()
      WHERE id = $1
    `, [subTool.id]);

    res.json({
      success: true,
      subTool: {
        id: subTool.id,
        slug: subTool.slug,
        name: subTool.name,
        description: subTool.description,
        config: subTool.config,
        initialData: subTool.initial_data,
        visibility: subTool.visibility,
        features: subTool.features,
        parentTool: {
          id: subTool.parent_project_id,
          name: subTool.parent_name,
          subdomain: subTool.parent_subdomain
        },
        url: `https://${subTool.parent_subdomain}.tool.prompt-machine.com/${subTool.slug}`,
        isOwner: req.user && subTool.creator_user_id === req.user.id,
        createdAt: subTool.created_at,
        viewCount: subTool.view_count
      }
    });

  } catch (error) {
    logger.error('Sub-tool get error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * PUT /api/subtool/:id
 * Update a sub-tool
 */
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, config, visibility } = req.body;

    const result = await subtoolHandler.execute('subtool.configure', {
      subToolId: id,
      name,
      description,
      config,
      visibility
    }, {
      userId: req.user.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool update error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * DELETE /api/subtool/:id
 * Delete a sub-tool
 */
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { confirm } = req.body;

    if (!confirm) {
      return res.status(400).json({
        success: false,
        error: 'Set confirm: true to delete sub-tool'
      });
    }

    const result = await subtoolHandler.execute('subtool.delete', {
      subToolId: id,
      confirm: true
    }, {
      userId: req.user.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool delete error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==========================================
// SUB-TOOL DATA ENDPOINTS
// ==========================================

/**
 * POST /api/subtool/:id/data/:table
 * Write data to a sub-tool table
 */
router.post('/:id/data/:table', optionalAuth, async (req, res) => {
  try {
    const { id, table } = req.params;
    const { operation = 'insert', data, where, conflictKey } = req.body;

    // Verify access
    const subTool = await verifySubToolAccess(id, req);

    const result = await subtoolHandler.execute('subtool.db.write', {
      tableName: table,
      operation,
      data,
      where,
      conflictKey
    }, {
      subDeploymentId: subTool.id,
      userId: req.user?.id,
      visitorToken: req.cookies?.visitor_token
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool data write error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/subtool/:id/data/:table
 * Read data from a sub-tool table
 */
router.get('/:id/data/:table', optionalAuth, async (req, res) => {
  try {
    const { id, table } = req.params;
    const { where, select, orderBy, limit = 100, offset = 0 } = req.query;

    const subTool = await verifySubToolAccess(id, req);

    const result = await subtoolHandler.execute('subtool.db.read', {
      tableName: table,
      where: where ? JSON.parse(where) : {},
      select: select ? select.split(',') : '*',
      orderBy: orderBy ? JSON.parse(orderBy) : undefined,
      limit: parseInt(limit),
      offset: parseInt(offset)
    }, {
      subDeploymentId: subTool.id,
      userId: req.user?.id,
      visitorToken: req.cookies?.visitor_token
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool data read error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/subtool/:id/aggregate/:table
 * Run aggregation on sub-tool table
 */
router.post('/:id/aggregate/:table', optionalAuth, async (req, res) => {
  try {
    const { id, table } = req.params;
    const { aggregations, where, groupBy } = req.body;

    const subTool = await verifySubToolAccess(id, req);

    const result = await subtoolHandler.execute('subtool.db.aggregate', {
      tableName: table,
      aggregations,
      where,
      groupBy
    }, {
      subDeploymentId: subTool.id,
      userId: req.user?.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool aggregate error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==========================================
// SUB-TOOL DOCUMENT ENDPOINTS
// ==========================================

/**
 * POST /api/subtool/:id/documents/:collection
 * Store a document
 */
router.post('/:id/documents/:collection', optionalAuth, async (req, res) => {
  try {
    const { id, collection } = req.params;
    const { key, data, metadata, visibility } = req.body;

    const subTool = await verifySubToolAccess(id, req);

    const result = await subtoolHandler.execute('subtool.storage.write', {
      collection,
      key,
      data,
      metadata,
      visibility
    }, {
      subDeploymentId: subTool.id,
      userId: req.user?.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool document store error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/subtool/:id/documents/:collection
 * Get documents from a collection
 */
router.get('/:id/documents/:collection', optionalAuth, async (req, res) => {
  try {
    const { id, collection } = req.params;
    const { key } = req.query;

    const subTool = await verifySubToolAccess(id, req);

    const result = await subtoolHandler.execute('subtool.storage.read', {
      collection,
      key
    }, {
      subDeploymentId: subTool.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool document read error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * DELETE /api/subtool/:id/documents/:collection/:key
 * Delete a document
 */
router.delete('/:id/documents/:collection/:key', authenticate, async (req, res) => {
  try {
    const { id, collection, key } = req.params;

    const subTool = await verifySubToolAccess(id, req, true);

    const result = await subtoolHandler.execute('subtool.storage.delete', {
      collection,
      key
    }, {
      subDeploymentId: subTool.id,
      userId: req.user.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool document delete error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==========================================
// SUB-TOOL SESSION ENDPOINTS
// ==========================================

/**
 * POST /api/subtool/:id/session
 * Create or update visitor session
 */
router.post('/:id/session', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { visitorToken, sessionData } = req.body;

    const subTool = await verifySubToolAccess(id, req);

    const result = await subtoolHandler.execute('subtool.session.create', {
      visitorToken,
      sessionData
    }, {
      subDeploymentId: subTool.id,
      userId: req.user?.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    // Set cookie if new token generated
    if (result.visitorToken && !visitorToken) {
      res.cookie('visitor_token', result.visitorToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
      });
    }

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool session create error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/subtool/:id/session/:token
 * Get visitor session
 */
router.get('/:id/session/:token', optionalAuth, async (req, res) => {
  try {
    const { id, token } = req.params;

    const subTool = await verifySubToolAccess(id, req);

    const result = await subtoolHandler.execute('subtool.session.get', {
      visitorToken: token
    }, {
      subDeploymentId: subTool.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool session get error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * PUT /api/subtool/:id/session/:token
 * Update visitor session
 */
router.put('/:id/session/:token', optionalAuth, async (req, res) => {
  try {
    const { id, token } = req.params;
    const { sessionData } = req.body;

    const subTool = await verifySubToolAccess(id, req);

    const result = await subtoolHandler.execute('subtool.session.update', {
      visitorToken: token,
      sessionData
    }, {
      subDeploymentId: subTool.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool session update error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==========================================
// SUB-TOOL SHARING ENDPOINTS
// ==========================================

/**
 * POST /api/subtool/:id/share
 * Generate share link
 */
router.post('/:id/share', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await subtoolHandler.execute('subtool.share.generate', {
      subToolId: id
    }, {
      userId: req.user.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool share error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * DELETE /api/subtool/:id/share
 * Revoke share access
 */
router.delete('/:id/share', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await subtoolHandler.execute('subtool.share.revoke', {
      subToolId: id
    }, {
      userId: req.user.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool share revoke error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==========================================
// SUB-TOOL EXPORT ENDPOINTS
// ==========================================

/**
 * GET /api/subtool/:id/export
 * Export all sub-tool data
 */
router.get('/:id/export', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { format = 'json' } = req.query;

    const result = await subtoolHandler.execute('subtool.export.data', {
      subToolId: id,
      format
    }, {
      userId: req.user.id
    });

    if (format === 'json') {
      res.json(result);
    } else {
      // Future: CSV export
      res.json(result);
    }

  } catch (error) {
    logger.error('Sub-tool export error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==========================================
// PARENT TOOL SETTINGS ENDPOINTS
// ==========================================

/**
 * GET /api/subtool/parent/:projectId/settings
 * Get parent tool's sub-tool settings
 */
router.get('/parent/:projectId/settings', authenticate, async (req, res) => {
  try {
    const { projectId } = req.params;

    // Verify ownership
    const projectResult = await query(`
      SELECT p.id FROM pe25_projects p
      WHERE p.id = $1 AND p.user_id = $2
    `, [projectId, req.user.id]);

    if (projectResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Project not found or access denied'
      });
    }

    const settingsResult = await query(`
      SELECT * FROM parent_tool_subtool_settings
      WHERE project_id = $1
    `, [projectId]);

    res.json({
      success: true,
      settings: settingsResult.rows[0] || {
        subtool_enabled: false,
        creation_mode: 'registered',
        default_visibility: 'private',
        max_sub_tools_per_user: 5,
        default_features: {
          enableDataStorage: true,
          enableFileUploads: false,
          enableExport: true,
          maxDataRows: 1000
        }
      }
    });

  } catch (error) {
    logger.error('Get parent settings error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * PUT /api/subtool/parent/:projectId/settings
 * Update parent tool's sub-tool settings
 */
router.put('/parent/:projectId/settings', authenticate, async (req, res) => {
  try {
    const { projectId } = req.params;
    const settings = req.body;

    // Verify ownership
    const projectResult = await query(`
      SELECT p.id FROM pe25_projects p
      WHERE p.id = $1 AND p.user_id = $2
    `, [projectId, req.user.id]);

    if (projectResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Project not found or access denied'
      });
    }

    await query(`
      INSERT INTO parent_tool_subtool_settings (
        project_id, subtool_enabled, creation_mode, default_visibility,
        default_features, max_sub_tools_per_user, default_storage_limit_bytes,
        default_data_rows_limit, customization_schema, sub_tool_schema,
        monetization_enabled, monetization_config
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (project_id) DO UPDATE SET
        subtool_enabled = $2,
        creation_mode = $3,
        default_visibility = $4,
        default_features = $5,
        max_sub_tools_per_user = $6,
        default_storage_limit_bytes = $7,
        default_data_rows_limit = $8,
        customization_schema = $9,
        sub_tool_schema = $10,
        monetization_enabled = $11,
        monetization_config = $12,
        updated_at = NOW()
    `, [
      projectId,
      settings.subtool_enabled !== undefined ? settings.subtool_enabled : false,
      settings.creation_mode || 'registered',
      settings.default_visibility || 'private',
      JSON.stringify(settings.default_features || {}),
      settings.max_sub_tools_per_user || 5,
      settings.default_storage_limit_bytes || 104857600,
      settings.default_data_rows_limit || 10000,
      JSON.stringify(settings.customization_schema || {}),
      JSON.stringify(settings.sub_tool_schema || {}),
      settings.monetization_enabled || false,
      JSON.stringify(settings.monetization_config || {})
    ]);

    logger.info('Parent tool sub-tool settings updated:', { projectId, userId: req.user.id });

    res.json({
      success: true,
      message: 'Settings updated'
    });

  } catch (error) {
    logger.error('Update parent settings error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/subtool/parent/:projectId/subtools
 * Get all sub-tools for a parent project (admin view)
 */
router.get('/parent/:projectId/subtools', authenticate, async (req, res) => {
  try {
    const { projectId } = req.params;
    const { limit = 100, offset = 0 } = req.query;

    // Verify ownership
    const projectResult = await query(`
      SELECT p.id FROM pe25_projects p
      WHERE p.id = $1 AND p.user_id = $2
    `, [projectId, req.user.id]);

    if (projectResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Project not found or access denied'
      });
    }

    const result = await query(`
      SELECT sd.*, u.email as creator_email, u.first_name as creator_name
      FROM pe25_sub_deployments sd
      JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
      JOIN users u ON u.id = sd.creator_user_id
      WHERE pd.project_id = $1 AND sd.status != 'deleted'
      ORDER BY sd.created_at DESC
      LIMIT $2 OFFSET $3
    `, [projectId, parseInt(limit), parseInt(offset)]);

    const countResult = await query(`
      SELECT COUNT(*) as total
      FROM pe25_sub_deployments sd
      JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
      WHERE pd.project_id = $1 AND sd.status != 'deleted'
    `, [projectId]);

    res.json({
      success: true,
      subTools: result.rows,
      total: parseInt(countResult.rows[0].total),
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

  } catch (error) {
    logger.error('Get parent sub-tools error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==========================================
// HELPER FUNCTIONS
// ==========================================

async function verifySubToolAccess(idOrSlug, req, requireOwner = false) {
  const result = await query(`
    SELECT sd.*, pd.subdomain
    FROM pe25_sub_deployments sd
    JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
    WHERE (sd.id = $1 OR sd.slug = $1)
      AND sd.status = 'active'
  `, [idOrSlug]);

  if (result.rows.length === 0) {
    throw new Error('Sub-tool not found');
  }

  const subTool = result.rows[0];

  if (requireOwner) {
    if (!req.user || subTool.creator_user_id !== req.user.id) {
      throw new Error('Access denied - you do not own this sub-tool');
    }
  } else {
    // Check general access
    const shareToken = req.query.shareToken || req.body?.shareToken;
    const hasAccess =
      subTool.visibility === 'public' ||
      (req.user && subTool.creator_user_id === req.user.id) ||
      (shareToken && subTool.share_token === shareToken) ||
      subTool.visibility === 'unlisted';

    if (!hasAccess) {
      throw new Error('Access denied');
    }
  }

  return subTool;
}

module.exports = router;
