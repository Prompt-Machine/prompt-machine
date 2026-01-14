/**
 * Sub-Tool Runtime Routes
 * Handles execution and rendering of sub-tool pages
 *
 * Base path: /api/subtool-runtime
 */

const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const subtoolHandler = require('../services/capabilities/handlers/subtool');
const Anthropic = require('@anthropic-ai/sdk');
const modelRouter = require('../services/modelRouter');

const router = express.Router();

// Initialize Anthropic client
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || ''
});

/**
 * GET /api/subtool-runtime/resolve
 * Resolve a sub-tool from subdomain and path
 */
router.get('/resolve', async (req, res) => {
  try {
    const { subdomain, slug } = req.query;

    if (!subdomain || !slug) {
      return res.status(400).json({
        success: false,
        error: 'subdomain and slug are required'
      });
    }

    // Find parent deployment
    const parentResult = await query(`
      SELECT d.id, d.project_id, d.subdomain, p.name, p.description
      FROM pe25_deployments d
      JOIN pe25_projects p ON p.id = d.project_id
      WHERE d.subdomain = $1 AND d.is_active = true
    `, [subdomain]);

    if (parentResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Parent tool not found'
      });
    }

    const parent = parentResult.rows[0];

    // Find sub-tool
    const subToolResult = await query(`
      SELECT sd.*
      FROM pe25_sub_deployments sd
      WHERE sd.parent_deployment_id = $1 AND sd.slug = $2 AND sd.status = 'active'
    `, [parent.id, slug]);

    if (subToolResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Sub-tool not found',
        parentTool: parent
      });
    }

    res.json({
      success: true,
      type: 'sub-tool',
      subTool: subToolResult.rows[0],
      parentTool: parent
    });

  } catch (error) {
    logger.error('Sub-tool resolution error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/subtool-runtime/execute/:parentSubdomain/:subSlug
 * Render and serve a sub-tool page
 * Uses regex pattern for Express 5.x compatibility with optional wildcard paths
 */
router.get(/^\/execute\/([^\/]+)\/([^\/]*)(.*)$/, async (req, res) => {
  try {
    // Extract params from regex capture groups
    const parentSubdomain = req.params[0];
    const subSlug = req.params[1];
    const additionalPath = req.params[2] || '';

    // Resolve sub-tool
    const subToolResult = await query(`
      SELECT sd.*, pd.subdomain as parent_subdomain, p.name as parent_name,
             p.system_prompt, p.execution_prompt, p.ai_model, p.max_tokens,
             p.fields
      FROM pe25_sub_deployments sd
      JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
      JOIN pe25_projects p ON p.id = sd.parent_project_id
      WHERE pd.subdomain = $1 AND sd.slug = $2 AND sd.status = 'active'
    `, [parentSubdomain, subSlug]);

    if (subToolResult.rows.length === 0) {
      return res.status(404).send(generate404Page(parentSubdomain, subSlug));
    }

    const subTool = subToolResult.rows[0];

    // Check access
    const shareToken = req.query.share;
    const visitorToken = req.cookies?.visitor_token;

    const accessResult = await query(
      'SELECT check_sub_tool_access($1, $2, $3) as has_access',
      [subTool.id, req.user?.id || null, visitorToken]
    );

    const hasAccess = accessResult.rows[0].has_access ||
                      (shareToken && subTool.share_token === shareToken) ||
                      subTool.visibility === 'public' ||
                      subTool.visibility === 'unlisted';

    if (!hasAccess) {
      return res.status(403).send(generateAccessDeniedPage(subTool));
    }

    // Log access
    try {
      await query(`
        INSERT INTO sub_tool_access_log (sub_deployment_id, user_id, visitor_token, action, ip_address, user_agent)
        VALUES ($1, $2, $3, 'view', $4, $5)
      `, [subTool.id, req.user?.id || null, visitorToken, req.ip, req.headers['user-agent']]);
    } catch (logErr) {
      // Non-critical error
    }

    // Update view count
    await query(`
      UPDATE pe25_sub_deployments
      SET view_count = view_count + 1, last_accessed_at = NOW()
      WHERE id = $1
    `, [subTool.id]);

    // Try to read parent tool's HTML template
    let parentHtml;
    try {
      const deploymentPath = path.join('/opt/prompt-machine/deployed-tools', parentSubdomain, 'index.html');
      parentHtml = await fs.readFile(deploymentPath, 'utf8');
    } catch (e) {
      // Generate default HTML if parent template not found
      parentHtml = null;
    }

    // Generate and serve sub-tool HTML
    const html = generateSubToolHTML(subTool, parentHtml);
    res.send(html);

  } catch (error) {
    logger.error('Sub-tool runtime error:', error);
    res.status(500).send(generateErrorPage(error.message));
  }
});

/**
 * POST /api/subtool-runtime/execute/:parentSubdomain/:subSlug
 * Handle sub-tool form submission / API execution
 */
router.post('/execute/:parentSubdomain/:subSlug', async (req, res) => {
  try {
    const { parentSubdomain, subSlug } = req.params;
    const { action, data } = req.body;

    // Resolve sub-tool
    const subToolResult = await query(`
      SELECT sd.*, p.system_prompt, p.execution_prompt, p.ai_model, p.max_tokens,
             p.fields, pd.subdomain as parent_subdomain
      FROM pe25_sub_deployments sd
      JOIN pe25_projects p ON p.id = sd.parent_project_id
      JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
      WHERE pd.subdomain = $1 AND sd.slug = $2 AND sd.status = 'active'
    `, [parentSubdomain, subSlug]);

    if (subToolResult.rows.length === 0) {
      return res.status(404).json({ error: 'Sub-tool not found' });
    }

    const subTool = subToolResult.rows[0];

    // Handle different actions
    switch (action) {
      case 'execute':
        // Execute parent tool's AI with sub-tool context
        const aiResult = await executeSubToolAI(subTool, data, req);
        return res.json(aiResult);

      case 'save':
        // Save data to sub-tool storage
        const saveResult = await subtoolHandler.execute('subtool.db.write', {
          tableName: data.table,
          operation: data.operation || 'insert',
          data: data.record,
          where: data.where,
          conflictKey: data.conflictKey
        }, {
          subDeploymentId: subTool.id,
          userId: req.user?.id,
          visitorToken: req.cookies?.visitor_token
        });
        return res.json(saveResult);

      case 'load':
        // Load data from sub-tool storage
        const loadResult = await subtoolHandler.execute('subtool.db.read', {
          tableName: data.table,
          where: data.where || {},
          select: data.select,
          orderBy: data.orderBy,
          limit: data.limit || 100,
          offset: data.offset || 0
        }, {
          subDeploymentId: subTool.id,
          userId: req.user?.id,
          visitorToken: req.cookies?.visitor_token
        });
        return res.json(loadResult);

      case 'delete':
        // Delete data from sub-tool storage
        const deleteResult = await subtoolHandler.execute('subtool.db.write', {
          tableName: data.table,
          operation: 'delete',
          where: data.where
        }, {
          subDeploymentId: subTool.id,
          userId: req.user?.id,
          visitorToken: req.cookies?.visitor_token
        });
        return res.json(deleteResult);

      case 'aggregate':
        // Aggregate data
        const aggResult = await subtoolHandler.execute('subtool.db.aggregate', {
          tableName: data.table,
          aggregations: data.aggregations,
          where: data.where,
          groupBy: data.groupBy
        }, {
          subDeploymentId: subTool.id,
          userId: req.user?.id
        });
        return res.json(aggResult);

      case 'store_document':
        // Store document
        const docResult = await subtoolHandler.execute('subtool.storage.write', {
          collection: data.collection,
          key: data.key,
          data: data.document,
          metadata: data.metadata
        }, {
          subDeploymentId: subTool.id,
          userId: req.user?.id
        });
        return res.json(docResult);

      case 'get_document':
        // Get document
        const getDocResult = await subtoolHandler.execute('subtool.storage.read', {
          collection: data.collection,
          key: data.key
        }, {
          subDeploymentId: subTool.id
        });
        return res.json(getDocResult);

      case 'get_session':
        // Get or create session
        const sessionResult = await subtoolHandler.execute('subtool.session.create', {
          visitorToken: req.cookies?.visitor_token,
          sessionData: data.sessionData || {}
        }, {
          subDeploymentId: subTool.id,
          userId: req.user?.id,
          ipAddress: req.ip,
          userAgent: req.headers['user-agent']
        });
        return res.json(sessionResult);

      default:
        return res.status(400).json({ error: `Unknown action: ${action}` });
    }

  } catch (error) {
    logger.error('Sub-tool execution error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// AI EXECUTION
// ==========================================

async function executeSubToolAI(subTool, formData, req) {
  try {
    // Merge sub-tool's initial data and config with form data
    const mergedData = {
      ...subTool.initial_data,
      ...formData,
      _subToolContext: {
        id: subTool.id,
        name: subTool.name,
        slug: subTool.slug
      }
    };

    // Build execution prompt with merged data
    let executionPrompt = subTool.execution_prompt || '';

    // Replace template variables
    for (const [key, value] of Object.entries(mergedData)) {
      if (typeof value === 'string' || typeof value === 'number') {
        executionPrompt = executionPrompt.replace(new RegExp(`{{${key}}}`, 'g'), String(value));
      }
    }

    // Get optimal model
    let model = subTool.ai_model || 'claude-sonnet-4-5-20250929';
    try {
      const selectedModel = await modelRouter.selectModel({
        speedTier: 'balanced',
        toolId: subTool.parent_project_id
      });
      model = selectedModel.model_name;
    } catch (e) {
      // Use default
    }

    // Call AI
    const response = await anthropic.messages.create({
      model,
      max_tokens: subTool.max_tokens || 4096,
      system: subTool.system_prompt || 'You are a helpful assistant.',
      messages: [
        {
          role: 'user',
          content: executionPrompt
        }
      ]
    });

    const aiResponse = response.content[0]?.text || '';

    // Log access
    try {
      await query(`
        INSERT INTO sub_tool_access_log (sub_deployment_id, user_id, visitor_token, action, details, ip_address)
        VALUES ($1, $2, $3, 'execute', $4, $5)
      `, [
        subTool.id,
        req.user?.id || null,
        req.cookies?.visitor_token,
        JSON.stringify({ tokensUsed: response.usage?.output_tokens }),
        req.ip
      ]);
    } catch (e) {
      // Non-critical
    }

    return {
      success: true,
      response: aiResponse,
      usage: response.usage
    };

  } catch (error) {
    logger.error('Sub-tool AI execution error:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

// ==========================================
// HTML GENERATION
// ==========================================

function generateSubToolHTML(subTool, parentHtml = null) {
  const config = subTool.config || {};
  const initialData = subTool.initial_data || {};

  // Sanitize theme colors to prevent CSS injection
  const primaryColor = sanitizeCssColor(config.theme?.primaryColor, '#6B46C1');
  const backgroundColor = sanitizeCssColor(config.theme?.backgroundColor, '#F7FAFC');
  const textColor = sanitizeCssColor(config.theme?.textColor, '#2D3748');

  const baseHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(subTool.name)} | ${escapeHtml(subTool.parent_name || 'Prompt Machine')}</title>
    <meta name="description" content="${escapeHtml(subTool.description || '')}">
    <meta name="robots" content="${subTool.visibility === 'public' ? 'index, follow' : 'noindex, nofollow'}">

    <!-- Open Graph -->
    <meta property="og:title" content="${escapeHtml(subTool.name)}">
    <meta property="og:description" content="${escapeHtml(subTool.description || '')}">
    <meta property="og:url" content="https://${subTool.parent_subdomain}.tool.prompt-machine.com/${subTool.slug}">
    <meta property="og:type" content="website">

    <link rel="canonical" href="https://${subTool.parent_subdomain}.tool.prompt-machine.com/${subTool.slug}">

    <style>
        :root {
            --primary-color: ${primaryColor};
            --background-color: ${backgroundColor};
            --text-color: ${textColor};
        }

        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: var(--background-color);
            color: var(--text-color);
            min-height: 100vh;
            padding: 20px;
        }

        .sub-tool-container {
            max-width: 800px;
            margin: 0 auto;
        }

        .sub-tool-header {
            text-align: center;
            margin-bottom: 30px;
        }

        .sub-tool-header h1 {
            font-size: 2rem;
            margin-bottom: 10px;
            color: var(--primary-color);
        }

        .sub-tool-header p {
            color: #718096;
        }

        .sub-tool-content {
            background: white;
            border-radius: 12px;
            padding: 30px;
            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
        }

        .back-link {
            display: inline-flex;
            align-items: center;
            color: var(--primary-color);
            text-decoration: none;
            margin-bottom: 20px;
        }

        .back-link:hover {
            text-decoration: underline;
        }

        .loading {
            text-align: center;
            padding: 20px;
            color: #718096;
        }

        .error-message {
            background: #FED7D7;
            color: #C53030;
            padding: 15px;
            border-radius: 8px;
            margin-bottom: 20px;
        }
    </style>
</head>
<body>
    <div class="sub-tool-container">
        <a href="/" class="back-link">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" style="margin-right: 5px;">
                <path fill-rule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clip-rule="evenodd"/>
            </svg>
            Back to ${escapeHtml(subTool.parent_name || 'main tool')}
        </a>

        <div class="sub-tool-header">
            <h1>${escapeHtml(subTool.name)}</h1>
            ${subTool.description ? `<p>${escapeHtml(subTool.description)}</p>` : ''}
        </div>

        <div class="sub-tool-content" id="sub-tool-root">
            <div class="loading">Loading...</div>
        </div>
    </div>

    <script>
        // Sub-tool configuration
        window.SUB_TOOL = {
            id: '${subTool.id}',
            slug: '${subTool.slug}',
            name: ${JSON.stringify(subTool.name)},
            description: ${JSON.stringify(subTool.description || '')},
            parentSubdomain: '${subTool.parent_subdomain}',
            config: ${JSON.stringify(config)},
            initialData: ${JSON.stringify(initialData)},
            features: ${JSON.stringify(subTool.features || {})}
        };

        // Sub-tool API helper
        window.SubToolAPI = {
            baseUrl: window.location.href.split('?')[0],

            async request(action, data = {}) {
                try {
                    const response = await fetch(this.baseUrl, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        credentials: 'include',
                        body: JSON.stringify({ action, data })
                    });
                    return response.json();
                } catch (error) {
                    console.error('SubToolAPI error:', error);
                    return { success: false, error: error.message };
                }
            },

            async execute(formData) {
                return this.request('execute', formData);
            },

            async save(table, record, options = {}) {
                return this.request('save', {
                    table,
                    record,
                    operation: options.operation || 'insert',
                    where: options.where,
                    conflictKey: options.conflictKey
                });
            },

            async load(table, options = {}) {
                return this.request('load', {
                    table,
                    where: options.where || {},
                    select: options.select,
                    orderBy: options.orderBy,
                    limit: options.limit || 100,
                    offset: options.offset || 0
                });
            },

            async delete(table, where) {
                return this.request('delete', { table, where });
            },

            async aggregate(table, aggregations, options = {}) {
                return this.request('aggregate', {
                    table,
                    aggregations,
                    where: options.where,
                    groupBy: options.groupBy
                });
            },

            async storeDocument(collection, key, document, metadata = {}) {
                return this.request('store_document', { collection, key, document, metadata });
            },

            async getDocument(collection, key) {
                return this.request('get_document', { collection, key });
            },

            async getSession() {
                return this.request('get_session', {});
            }
        };

        // Initialize sub-tool
        document.addEventListener('DOMContentLoaded', async function() {
            const container = document.getElementById('sub-tool-root');

            try {
                // Get or create session
                const sessionResult = await SubToolAPI.getSession();
                if (sessionResult.success && sessionResult.visitorToken) {
                    window.SUB_TOOL.visitorToken = sessionResult.visitorToken;
                }

                // Check if parent tool.js exists and will initialize
                // Otherwise show initial data
                setTimeout(() => {
                    if (container.innerHTML.includes('Loading...')) {
                        // No parent initialization, show default UI
                        container.innerHTML = \`
                            <div style="text-align: center; padding: 40px;">
                                <h3 style="margin-bottom: 15px;">Welcome to ${escapeHtml(subTool.name)}</h3>
                                <p style="color: #718096; margin-bottom: 20px;">
                                    This is your personal instance. Use the SubToolAPI to interact with your data.
                                </p>
                                <div style="background: #EDF2F7; padding: 15px; border-radius: 8px; text-align: left;">
                                    <code style="font-size: 0.9rem;">
                                        // Example usage<br>
                                        await SubToolAPI.load('items');<br>
                                        await SubToolAPI.save('items', { name: 'Test' });
                                    </code>
                                </div>
                            </div>
                        \`;
                    }
                }, 1000);

            } catch (error) {
                container.innerHTML = \`
                    <div class="error-message">
                        Error initializing sub-tool: \${error.message}
                    </div>
                \`;
            }
        });
    </script>

    <!-- Load parent tool's JavaScript if it exists -->
    <script src="/tool.js" onerror="console.log('No parent tool.js found')"></script>
</body>
</html>`;

  return baseHtml;
}

function generate404Page(subdomain, slug) {
  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Sub-Tool Not Found</title>
    <style>
        body { font-family: system-ui; text-align: center; padding: 50px; background: #F7FAFC; }
        h1 { color: #2D3748; }
        p { color: #718096; margin: 20px 0; }
        a { color: #6B46C1; text-decoration: none; }
        a:hover { text-decoration: underline; }
    </style>
</head>
<body>
    <h1>Sub-Tool Not Found</h1>
    <p>The sub-tool "<strong>${escapeHtml(slug)}</strong>" was not found under ${escapeHtml(subdomain)}.tool.prompt-machine.com</p>
    <p><a href="/">Return to main tool</a></p>
</body>
</html>`;
}

function generateAccessDeniedPage(subTool) {
  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Access Denied</title>
    <style>
        body { font-family: system-ui; text-align: center; padding: 50px; background: #F7FAFC; }
        h1 { color: #2D3748; }
        p { color: #718096; margin: 20px 0; }
        a { color: #6B46C1; text-decoration: none; }
        a:hover { text-decoration: underline; }
    </style>
</head>
<body>
    <h1>Access Denied</h1>
    <p>This sub-tool is private. You need permission to access it.</p>
    <p><a href="/">Return to main tool</a></p>
</body>
</html>`;
}

function generateErrorPage(message) {
  return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Error</title>
    <style>
        body { font-family: system-ui; text-align: center; padding: 50px; background: #F7FAFC; }
        h1 { color: #C53030; }
        p { color: #718096; margin: 20px 0; }
        a { color: #6B46C1; text-decoration: none; }
    </style>
</head>
<body>
    <h1>Something went wrong</h1>
    <p>${escapeHtml(message)}</p>
    <p><a href="/">Return to main tool</a></p>
</body>
</html>`;
}

function escapeHtml(text) {
  if (!text) return '';
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return String(text).replace(/[&<>"']/g, m => map[m]);
}

/**
 * Sanitize CSS color value to prevent CSS injection
 * Only allows hex colors, rgb/rgba, hsl/hsla, and safe CSS color names
 */
function sanitizeCssColor(color, defaultColor) {
  if (!color || typeof color !== 'string') {
    return defaultColor;
  }

  // Trim and lowercase for comparison
  const trimmed = color.trim();

  // Allow hex colors: #RGB, #RRGGBB, #RGBA, #RRGGBBAA
  if (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{4}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/.test(trimmed)) {
    return trimmed;
  }

  // Allow rgb/rgba: rgb(0,0,0) or rgba(0,0,0,0.5)
  if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+))?\s*\)$/i.test(trimmed)) {
    return trimmed;
  }

  // Allow hsl/hsla: hsl(0,0%,0%) or hsla(0,0%,0%,0.5)
  if (/^hsla?\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*(,\s*(0|1|0?\.\d+))?\s*\)$/i.test(trimmed)) {
    return trimmed;
  }

  // Allow safe CSS color names (common subset)
  const safeColorNames = [
    'transparent', 'black', 'white', 'red', 'green', 'blue', 'yellow', 'orange',
    'purple', 'pink', 'gray', 'grey', 'brown', 'cyan', 'magenta', 'lime', 'navy',
    'teal', 'olive', 'maroon', 'silver', 'aqua', 'fuchsia', 'indigo', 'violet',
    'coral', 'salmon', 'tomato', 'gold', 'khaki', 'lavender', 'plum', 'orchid',
    'inherit', 'initial', 'unset', 'currentColor'
  ];

  if (safeColorNames.includes(trimmed.toLowerCase())) {
    return trimmed;
  }

  // Default to safe color if validation fails
  return defaultColor;
}

module.exports = router;
