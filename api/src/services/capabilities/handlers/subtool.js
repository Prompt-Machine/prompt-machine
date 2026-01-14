/**
 * Sub-Tool Capability Handler
 * Handles all nested deployment operations
 *
 * Capabilities handled:
 * - subtool.create, subtool.configure, subtool.delete, subtool.list
 * - subtool.db.create, subtool.db.read, subtool.db.write, subtool.db.aggregate
 * - subtool.storage.write, subtool.storage.read, subtool.storage.delete
 * - subtool.session.create, subtool.session.get, subtool.session.update
 * - subtool.share.generate, subtool.share.revoke
 * - subtool.export.data
 */

const pool = require('../../../config/database');
const { logger } = require('../../../utils/logger');
const crypto = require('crypto');

class SubToolHandler {
  /**
   * Execute a sub-tool capability
   */
  async execute(capabilityKey, params, context) {
    const handlers = {
      // Creation & Management
      'subtool.create': () => this.createSubTool(params, context),
      'subtool.configure': () => this.configureSubTool(params, context),
      'subtool.delete': () => this.deleteSubTool(params, context),
      'subtool.list': () => this.listSubTools(params, context),

      // Database operations
      'subtool.db.create': () => this.createTable(params, context),
      'subtool.db.read': () => this.readData(params, context),
      'subtool.db.write': () => this.writeData(params, context),
      'subtool.db.aggregate': () => this.aggregateData(params, context),

      // Storage operations
      'subtool.storage.write': () => this.storeDocument(params, context),
      'subtool.storage.read': () => this.readDocument(params, context),
      'subtool.storage.delete': () => this.deleteDocument(params, context),

      // Session operations
      'subtool.session.create': () => this.createSession(params, context),
      'subtool.session.get': () => this.getSession(params, context),
      'subtool.session.update': () => this.updateSession(params, context),

      // Sharing operations
      'subtool.share.generate': () => this.generateShareLink(params, context),
      'subtool.share.revoke': () => this.revokeShare(params, context),

      // Export
      'subtool.export.data': () => this.exportData(params, context)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown sub-tool capability: ${capabilityKey}`);
    }

    return await handler();
  }

  // ==========================================
  // SUB-TOOL MANAGEMENT
  // ==========================================

  /**
   * Create a new sub-tool deployment
   */
  async createSubTool(params, context) {
    const { name, description, initialData, config, visibility } = params;
    const { toolId, userId, deploymentId } = context;

    if (!userId) {
      throw new Error('Authentication required to create sub-tools');
    }

    if (!name || name.length < 2) {
      throw new Error('Sub-tool name must be at least 2 characters');
    }

    // Get parent deployment with settings
    const parentResult = await pool.query(`
      SELECT pd.id, pd.subdomain, pd.project_id,
             pts.subtool_enabled, pts.max_sub_tools_per_user,
             pts.default_visibility, pts.default_features,
             pts.default_storage_limit_bytes, pts.default_data_rows_limit,
             pts.customization_schema, pts.sub_tool_schema,
             pts.max_total_sub_tools
      FROM pe25_deployments pd
      LEFT JOIN parent_tool_subtool_settings pts ON pts.project_id = pd.project_id
      WHERE pd.id = $1 OR pd.project_id = $2
      LIMIT 1
    `, [deploymentId, toolId]);

    if (parentResult.rows.length === 0) {
      throw new Error('Parent tool not found');
    }

    const parent = parentResult.rows[0];

    if (!parent.subtool_enabled) {
      throw new Error('Sub-tool creation is not enabled for this tool');
    }

    // Check user's sub-tool limit
    const userCountResult = await pool.query(`
      SELECT COUNT(*) as count FROM pe25_sub_deployments
      WHERE parent_deployment_id = $1 AND creator_user_id = $2 AND status != 'deleted'
    `, [parent.id, userId]);

    const maxPerUser = parent.max_sub_tools_per_user || 5;
    if (parseInt(userCountResult.rows[0].count) >= maxPerUser) {
      throw new Error(`Maximum sub-tools limit reached (${maxPerUser})`);
    }

    // Check total sub-tools limit for parent
    const totalCountResult = await pool.query(`
      SELECT COUNT(*) as count FROM pe25_sub_deployments
      WHERE parent_deployment_id = $1 AND status != 'deleted'
    `, [parent.id]);

    const maxTotal = parent.max_total_sub_tools || 1000;
    if (parseInt(totalCountResult.rows[0].count) >= maxTotal) {
      throw new Error('This tool has reached its maximum sub-tool capacity');
    }

    // Generate unique slug
    const slugResult = await pool.query(
      'SELECT generate_sub_tool_slug($1, $2) as slug',
      [parent.id, name]
    );
    const slug = slugResult.rows[0].slug;

    // Generate share token
    const shareToken = crypto.randomBytes(32).toString('hex');

    // Merge default features with any provided config
    const defaultFeatures = parent.default_features || {
      enableDataStorage: true,
      enableFileUploads: false,
      enableExport: true,
      maxDataRows: 1000
    };

    // Create sub-deployment
    const insertResult = await pool.query(`
      INSERT INTO pe25_sub_deployments (
        parent_project_id, parent_deployment_id, creator_user_id,
        slug, name, description, initial_data, config,
        visibility, share_token, features,
        storage_limit_bytes, data_rows_limit
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *
    `, [
      parent.project_id,
      parent.id,
      userId,
      slug,
      name,
      description || '',
      JSON.stringify(initialData || {}),
      JSON.stringify(config || {}),
      visibility || parent.default_visibility || 'private',
      shareToken,
      JSON.stringify(defaultFeatures),
      parent.default_storage_limit_bytes || 104857600,
      parent.default_data_rows_limit || 10000
    ]);

    const subTool = insertResult.rows[0];

    // Auto-create tables from parent schema if defined
    const subToolSchema = parent.sub_tool_schema || {};
    if (subToolSchema.tables && Array.isArray(subToolSchema.tables)) {
      for (const tableDef of subToolSchema.tables) {
        if (tableDef.autoCreate && tableDef.schema) {
          try {
            await this.createTable({
              tableName: tableDef.name,
              schema: tableDef.schema
            }, {
              ...context,
              subDeploymentId: subTool.id
            });
          } catch (tableErr) {
            logger.warn(`Auto-create table ${tableDef.name} failed:`, tableErr.message);
          }
        }
      }
    }

    // Inherit capabilities from parent tool
    await pool.query(`
      INSERT INTO sub_tool_capabilities (sub_deployment_id, capability_key, inheritance_type)
      SELECT $1, capability_key, 'inherited'
      FROM tool_capabilities
      WHERE tool_id = $2 AND status = 'active'
      ON CONFLICT (sub_deployment_id, capability_key) DO NOTHING
    `, [subTool.id, toolId]);

    // Log creation
    await this.logAccess(subTool.id, userId, null, 'create', { name, slug });

    logger.info('Sub-tool created:', {
      subToolId: subTool.id,
      slug,
      parentSubdomain: parent.subdomain,
      creatorUserId: userId
    });

    return {
      success: true,
      subTool: {
        id: subTool.id,
        slug: subTool.slug,
        name: subTool.name,
        url: `https://${parent.subdomain}.tool.prompt-machine.com/${slug}`,
        visibility: subTool.visibility,
        shareToken: visibility === 'unlisted' ? shareToken : null,
        features: defaultFeatures,
        createdAt: subTool.created_at
      }
    };
  }

  /**
   * Configure an existing sub-tool
   */
  async configureSubTool(params, context) {
    const { subToolId, slug, config, visibility, name, description } = params;
    const { userId } = context;

    // Find sub-tool and verify ownership
    const subTool = await this.getSubToolWithAuth(subToolId || slug, userId, context, true);

    const updates = [];
    const values = [];
    let paramIndex = 1;

    if (config !== undefined) {
      updates.push(`config = $${paramIndex++}`);
      values.push(JSON.stringify(config));
    }
    if (visibility !== undefined) {
      updates.push(`visibility = $${paramIndex++}`);
      values.push(visibility);
    }
    if (name !== undefined) {
      updates.push(`name = $${paramIndex++}`);
      values.push(name);
    }
    if (description !== undefined) {
      updates.push(`description = $${paramIndex++}`);
      values.push(description);
    }

    if (updates.length === 0) {
      throw new Error('No updates provided');
    }

    values.push(subTool.id);

    await pool.query(`
      UPDATE pe25_sub_deployments
      SET ${updates.join(', ')}, updated_at = NOW()
      WHERE id = $${paramIndex}
    `, values);

    await this.logAccess(subTool.id, userId, null, 'configure', { updates: Object.keys(params).filter(k => k !== 'subToolId' && k !== 'slug') });

    return { success: true, message: 'Sub-tool updated' };
  }

  /**
   * Delete a sub-tool
   */
  async deleteSubTool(params, context) {
    const { subToolId, slug, confirm } = params;
    const { userId } = context;

    if (!confirm) {
      throw new Error('Set confirm: true to delete sub-tool');
    }

    const subTool = await this.getSubToolWithAuth(subToolId || slug, userId, context, true);

    // Soft delete
    await pool.query(`
      UPDATE pe25_sub_deployments
      SET status = 'deleted', updated_at = NOW()
      WHERE id = $1
    `, [subTool.id]);

    // Mark associated tables as deleted
    await pool.query(`
      UPDATE sub_tool_data_tables
      SET status = 'deleted'
      WHERE sub_deployment_id = $1
    `, [subTool.id]);

    await this.logAccess(subTool.id, userId, null, 'delete', { slug: subTool.slug });

    logger.info('Sub-tool deleted:', { subToolId: subTool.id, slug: subTool.slug });

    return { success: true, deleted: subTool.slug };
  }

  /**
   * List user's sub-tools
   */
  async listSubTools(params, context) {
    const { parentSlug, limit = 50, offset = 0, status = 'active' } = params;
    const { userId, deploymentId } = context;

    let query = `
      SELECT sd.*, pd.subdomain as parent_subdomain
      FROM pe25_sub_deployments sd
      JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
      WHERE sd.creator_user_id = $1
        AND sd.status = $2
    `;
    const queryParams = [userId, status];
    let paramIndex = 3;

    if (deploymentId) {
      query += ` AND sd.parent_deployment_id = $${paramIndex++}`;
      queryParams.push(deploymentId);
    }

    query += ` ORDER BY sd.created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
    queryParams.push(limit, offset);

    const result = await pool.query(query, queryParams);

    return {
      success: true,
      subTools: result.rows.map(st => ({
        id: st.id,
        slug: st.slug,
        name: st.name,
        description: st.description,
        visibility: st.visibility,
        url: `https://${st.parent_subdomain}.tool.prompt-machine.com/${st.slug}`,
        viewCount: st.view_count,
        storageUsed: st.storage_used_bytes,
        dataRowsCount: st.data_rows_count,
        createdAt: st.created_at,
        updatedAt: st.updated_at
      })),
      count: result.rows.length,
      limit,
      offset
    };
  }

  // ==========================================
  // DATABASE OPERATIONS
  // ==========================================

  /**
   * Create a database table for a sub-tool
   */
  async createTable(params, context) {
    const { tableName, schema, indexes = [] } = params;
    const { subDeploymentId, userId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!schema || !schema.properties) throw new Error('schema with properties is required');

    // Validate table name
    if (!/^[a-z][a-z0-9_]*$/.test(tableName)) {
      throw new Error('Table name must start with a letter and contain only lowercase letters, numbers, and underscores');
    }

    // Generate physical table name with UUID prefix for isolation
    const shortId = subDeploymentId.replace(/-/g, '').substring(0, 12);
    const physicalName = `subtool_${shortId}_${tableName}`;

    // Build columns from schema
    const columns = this.buildColumns(schema);

    // Create table with visitor tracking support
    const createSQL = `
      CREATE TABLE IF NOT EXISTS ${physicalName} (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        sub_deployment_id UUID NOT NULL DEFAULT '${subDeploymentId}',
        visitor_token VARCHAR(100),
        user_id UUID REFERENCES users(id),
        ${columns},
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `;

    await pool.query(createSQL);

    // Create sub-deployment index
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_${physicalName}_sub_deployment
      ON ${physicalName}(sub_deployment_id)
    `);

    // Create visitor token index for per-visitor scoping
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_${physicalName}_visitor
      ON ${physicalName}(visitor_token)
    `);

    // Create user-defined indexes
    for (const idx of indexes) {
      if (idx.columns && Array.isArray(idx.columns)) {
        const indexName = `idx_${physicalName}_${idx.columns.join('_')}`;
        const unique = idx.unique ? 'UNIQUE' : '';
        await pool.query(`
          CREATE ${unique} INDEX IF NOT EXISTS ${indexName}
          ON ${physicalName}(${idx.columns.join(', ')})
        `);
      }
    }

    // Register in sub_tool_data_tables
    await pool.query(`
      INSERT INTO sub_tool_data_tables (
        sub_deployment_id, creator_user_id, table_name, logical_name,
        description, schema_definition, indexes, scope
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (sub_deployment_id, logical_name) DO UPDATE SET
        schema_definition = $6, indexes = $7
    `, [
      subDeploymentId,
      userId,
      physicalName,
      tableName,
      schema.description || `Sub-tool table: ${tableName}`,
      JSON.stringify(schema),
      JSON.stringify(indexes),
      schema.scope || 'sub_tool'
    ]);

    logger.info('Sub-tool table created:', { subDeploymentId, tableName, physicalName });

    return {
      success: true,
      tableName,
      physicalTable: physicalName,
      columns: Object.keys(schema.properties)
    };
  }

  /**
   * Read data from sub-tool table
   */
  async readData(params, context) {
    const { tableName, where = {}, select = '*', orderBy, limit = 100, offset = 0 } = params;
    const { subDeploymentId, visitorToken, userId } = context;

    const physicalName = await this.getPhysicalTableName(subDeploymentId, tableName);

    // Validate select columns
    let selectClause = '*';
    if (Array.isArray(select) && select.length > 0 && select[0] !== '*') {
      select.forEach(col => this.sanitizeColumnName(col));
      selectClause = select.map(col => `"${col}"`).join(', ');
    } else if (typeof select === 'string' && select !== '*') {
      this.sanitizeColumnName(select);
      selectClause = `"${select}"`;
    }

    // Build query with automatic sub-tool scoping
    let query = `SELECT ${selectClause} FROM ${physicalName}`;
    const queryParams = [subDeploymentId];
    let paramIndex = 2;
    const clauses = ['sub_deployment_id = $1'];

    // Add where conditions (validate column names)
    for (const [key, value] of Object.entries(where)) {
      const safeKey = this.sanitizeColumnName(key);
      if (typeof value === 'object' && value !== null) {
        // Handle operators
        if (value.$eq !== undefined) {
          clauses.push(`"${safeKey}" = $${paramIndex++}`);
          queryParams.push(value.$eq);
        }
        if (value.$ne !== undefined) {
          clauses.push(`"${safeKey}" != $${paramIndex++}`);
          queryParams.push(value.$ne);
        }
        if (value.$gt !== undefined) {
          clauses.push(`"${safeKey}" > $${paramIndex++}`);
          queryParams.push(value.$gt);
        }
        if (value.$gte !== undefined) {
          clauses.push(`"${safeKey}" >= $${paramIndex++}`);
          queryParams.push(value.$gte);
        }
        if (value.$lt !== undefined) {
          clauses.push(`"${safeKey}" < $${paramIndex++}`);
          queryParams.push(value.$lt);
        }
        if (value.$lte !== undefined) {
          clauses.push(`"${safeKey}" <= $${paramIndex++}`);
          queryParams.push(value.$lte);
        }
        if (value.$like !== undefined) {
          clauses.push(`"${safeKey}" LIKE $${paramIndex++}`);
          queryParams.push(value.$like);
        }
        if (value.$in !== undefined) {
          clauses.push(`"${safeKey}" = ANY($${paramIndex++})`);
          queryParams.push(value.$in);
        }
      } else {
        clauses.push(`"${safeKey}" = $${paramIndex++}`);
        queryParams.push(value);
      }
    }

    query += ` WHERE ${clauses.join(' AND ')}`;

    if (orderBy) {
      const orderParts = Object.entries(orderBy).map(([col, dir]) => {
        const safeCol = this.sanitizeColumnName(col);
        return `"${safeCol}" ${dir === 'desc' ? 'DESC' : 'ASC'}`;
      });
      query += ` ORDER BY ${orderParts.join(', ')}`;
    } else {
      query += ` ORDER BY created_at DESC`;
    }

    query += ` LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
    queryParams.push(limit, offset);

    const result = await pool.query(query, queryParams);

    return {
      success: true,
      rows: result.rows,
      count: result.rows.length,
      limit,
      offset
    };
  }

  /**
   * Write data to sub-tool table
   */
  async writeData(params, context) {
    const { tableName, operation, data, where, conflictKey } = params;
    const { subDeploymentId } = context;

    const physicalName = await this.getPhysicalTableName(subDeploymentId, tableName);

    switch (operation) {
      case 'insert':
        return this.insertData(physicalName, data, context);
      case 'update':
        return this.updateData(physicalName, data, where, context);
      case 'delete':
        return this.deleteData(physicalName, where, context);
      case 'upsert':
        return this.upsertData(physicalName, data, conflictKey, context);
      default:
        throw new Error(`Unknown operation: ${operation}`);
    }
  }

  /**
   * Aggregate data from sub-tool table
   */
  async aggregateData(params, context) {
    const { tableName, aggregations, where = {}, groupBy } = params;
    const { subDeploymentId } = context;

    if (!aggregations || typeof aggregations !== 'object') {
      throw new Error('aggregations object is required');
    }

    const physicalName = await this.getPhysicalTableName(subDeploymentId, tableName);

    // Build aggregation expressions (validate all column names)
    const aggExpressions = [];
    const validFunctions = ['count', 'sum', 'avg', 'min', 'max'];

    for (const [alias, agg] of Object.entries(aggregations)) {
      // Validate alias name
      const safeAlias = this.sanitizeColumnName(alias);
      const fn = (agg.function || 'count').toLowerCase();
      if (!validFunctions.includes(fn)) {
        throw new Error(`Invalid aggregation function: ${fn}`);
      }
      // Validate column name (allow * for count)
      let columnExpr = '*';
      if (agg.column && agg.column !== '*') {
        const safeColumn = this.sanitizeColumnName(agg.column);
        columnExpr = `"${safeColumn}"`;
      }
      aggExpressions.push(`${fn.toUpperCase()}(${columnExpr}) as "${safeAlias}"`);
    }

    let query = `SELECT ${aggExpressions.join(', ')}`;

    if (groupBy) {
      const groupCols = Array.isArray(groupBy) ? groupBy : [groupBy];
      // Validate group by columns
      const safeGroupCols = groupCols.map(col => {
        const safeCol = this.sanitizeColumnName(col);
        return `"${safeCol}"`;
      });
      query = `SELECT ${safeGroupCols.join(', ')}, ${aggExpressions.join(', ')}`;
    }

    query += ` FROM ${physicalName}`;

    const queryParams = [subDeploymentId];
    let paramIndex = 2;
    const whereClauses = ['sub_deployment_id = $1'];

    for (const [key, value] of Object.entries(where)) {
      const safeKey = this.sanitizeColumnName(key);
      whereClauses.push(`"${safeKey}" = $${paramIndex++}`);
      queryParams.push(value);
    }

    query += ` WHERE ${whereClauses.join(' AND ')}`;

    if (groupBy) {
      const groupCols = Array.isArray(groupBy) ? groupBy : [groupBy];
      const safeGroupCols = groupCols.map(col => {
        const safeCol = this.sanitizeColumnName(col);
        return `"${safeCol}"`;
      });
      query += ` GROUP BY ${safeGroupCols.join(', ')}`;
    }

    const result = await pool.query(query, queryParams);

    return {
      success: true,
      result: groupBy ? result.rows : result.rows[0]
    };
  }

  // ==========================================
  // DOCUMENT STORAGE
  // ==========================================

  /**
   * Store a document
   */
  async storeDocument(params, context) {
    const { collection, key, data, metadata, visibility = 'sub_tool' } = params;
    const { subDeploymentId, userId } = context;

    if (!collection) throw new Error('collection is required');
    if (!data) throw new Error('data is required');

    const result = await pool.query(`
      INSERT INTO sub_tool_documents (
        sub_deployment_id, creator_user_id, collection_name, document_key,
        data, metadata, visibility
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (sub_deployment_id, collection_name, document_key)
      DO UPDATE SET data = $5, metadata = $6, visibility = $7, updated_at = NOW()
      RETURNING id
    `, [
      subDeploymentId,
      userId,
      collection,
      key || null,
      JSON.stringify(data),
      JSON.stringify(metadata || {}),
      visibility
    ]);

    // Update storage usage estimate
    const dataSize = JSON.stringify(data).length;
    await pool.query(`SELECT update_sub_tool_storage($1, $2)`, [subDeploymentId, dataSize]);

    return { success: true, collection, key, documentId: result.rows[0].id };
  }

  /**
   * Read a document
   */
  async readDocument(params, context) {
    const { collection, key } = params;
    const { subDeploymentId } = context;

    if (!collection) throw new Error('collection is required');

    let query = `
      SELECT * FROM sub_tool_documents
      WHERE sub_deployment_id = $1 AND collection_name = $2
    `;
    const queryParams = [subDeploymentId, collection];

    if (key) {
      query += ` AND document_key = $3`;
      queryParams.push(key);
    }

    query += ` ORDER BY created_at DESC`;

    const result = await pool.query(query, queryParams);

    if (key) {
      if (result.rows.length === 0) {
        return { success: false, error: 'Document not found' };
      }
      return { success: true, document: result.rows[0] };
    }

    return { success: true, documents: result.rows, count: result.rows.length };
  }

  /**
   * Delete a document
   */
  async deleteDocument(params, context) {
    const { collection, key } = params;
    const { subDeploymentId } = context;

    if (!collection) throw new Error('collection is required');
    if (!key) throw new Error('key is required');

    // Get document size before deletion
    const docResult = await pool.query(`
      SELECT data FROM sub_tool_documents
      WHERE sub_deployment_id = $1 AND collection_name = $2 AND document_key = $3
    `, [subDeploymentId, collection, key]);

    if (docResult.rows.length === 0) {
      return { success: false, error: 'Document not found' };
    }

    const dataSize = JSON.stringify(docResult.rows[0].data).length;

    await pool.query(`
      DELETE FROM sub_tool_documents
      WHERE sub_deployment_id = $1 AND collection_name = $2 AND document_key = $3
    `, [subDeploymentId, collection, key]);

    // Update storage usage
    await pool.query(`SELECT update_sub_tool_storage($1, $2)`, [subDeploymentId, -dataSize]);

    return { success: true, deleted: key };
  }

  // ==========================================
  // SESSION MANAGEMENT
  // ==========================================

  /**
   * Create or update visitor session
   */
  async createSession(params, context) {
    const { visitorToken, sessionData = {} } = params;
    const { subDeploymentId, ipAddress, userAgent, userId } = context;

    const token = visitorToken || crypto.randomBytes(32).toString('hex');

    await pool.query(`
      INSERT INTO sub_tool_visitor_sessions (
        sub_deployment_id, visitor_token, user_id, session_data, ip_address, user_agent
      ) VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (sub_deployment_id, visitor_token)
      DO UPDATE SET
        session_data = $4,
        user_id = COALESCE($3, sub_tool_visitor_sessions.user_id),
        last_visit_at = NOW()
      RETURNING visitor_token
    `, [
      subDeploymentId,
      token,
      userId || null,
      JSON.stringify(sessionData),
      ipAddress || null,
      userAgent || null
    ]);

    return { success: true, visitorToken: token };
  }

  /**
   * Get visitor session
   */
  async getSession(params, context) {
    const { visitorToken } = params;
    const { subDeploymentId } = context;

    if (!visitorToken) {
      throw new Error('visitorToken is required');
    }

    const result = await pool.query(`
      SELECT * FROM sub_tool_visitor_sessions
      WHERE sub_deployment_id = $1 AND visitor_token = $2
    `, [subDeploymentId, visitorToken]);

    if (result.rows.length === 0) {
      return { success: false, error: 'Session not found' };
    }

    // Update last visit
    await pool.query(`
      UPDATE sub_tool_visitor_sessions
      SET last_visit_at = NOW()
      WHERE sub_deployment_id = $1 AND visitor_token = $2
    `, [subDeploymentId, visitorToken]);

    return { success: true, session: result.rows[0] };
  }

  /**
   * Update visitor session data
   */
  async updateSession(params, context) {
    const { visitorToken, sessionData } = params;
    const { subDeploymentId } = context;

    if (!visitorToken) {
      throw new Error('visitorToken is required');
    }
    if (!sessionData) {
      throw new Error('sessionData is required');
    }

    const result = await pool.query(`
      UPDATE sub_tool_visitor_sessions
      SET session_data = session_data || $3, last_visit_at = NOW()
      WHERE sub_deployment_id = $1 AND visitor_token = $2
      RETURNING *
    `, [subDeploymentId, visitorToken, JSON.stringify(sessionData)]);

    if (result.rows.length === 0) {
      return { success: false, error: 'Session not found' };
    }

    return { success: true, session: result.rows[0] };
  }

  // ==========================================
  // SHARING
  // ==========================================

  /**
   * Generate share link
   */
  async generateShareLink(params, context) {
    const { subToolId } = params;
    const { userId } = context;

    const subTool = await this.getSubToolWithAuth(subToolId, userId, context, true);

    // Generate new share token
    const shareToken = crypto.randomBytes(32).toString('hex');

    await pool.query(`
      UPDATE pe25_sub_deployments
      SET share_token = $1, visibility = CASE WHEN visibility = 'private' THEN 'unlisted' ELSE visibility END
      WHERE id = $2
    `, [shareToken, subTool.id]);

    // Get parent subdomain
    const parentResult = await pool.query(`
      SELECT subdomain FROM pe25_deployments WHERE id = $1
    `, [subTool.parent_deployment_id]);

    const parentSubdomain = parentResult.rows[0]?.subdomain;

    return {
      success: true,
      shareUrl: `https://${parentSubdomain}.tool.prompt-machine.com/${subTool.slug}?share=${shareToken}`,
      shareToken
    };
  }

  /**
   * Revoke share access
   */
  async revokeShare(params, context) {
    const { subToolId } = params;
    const { userId } = context;

    const subTool = await this.getSubToolWithAuth(subToolId, userId, context, true);

    // Generate new token to invalidate old links
    const newToken = crypto.randomBytes(32).toString('hex');

    await pool.query(`
      UPDATE pe25_sub_deployments
      SET share_token = $1, visibility = 'private'
      WHERE id = $2
    `, [newToken, subTool.id]);

    return { success: true, message: 'Share access revoked' };
  }

  // ==========================================
  // EXPORT
  // ==========================================

  /**
   * Export all sub-tool data
   */
  async exportData(params, context) {
    const { subToolId, format = 'json' } = params;
    const { userId } = context;

    const subTool = await this.getSubToolWithAuth(subToolId, userId, context, true);

    // Get all tables
    const tablesResult = await pool.query(`
      SELECT logical_name, table_name FROM sub_tool_data_tables
      WHERE sub_deployment_id = $1 AND status = 'active'
    `, [subTool.id]);

    const exportData = {
      subTool: {
        id: subTool.id,
        name: subTool.name,
        slug: subTool.slug,
        exportedAt: new Date().toISOString()
      },
      tables: {},
      documents: []
    };

    // Export each table
    for (const table of tablesResult.rows) {
      const dataResult = await pool.query(`
        SELECT * FROM ${table.table_name} WHERE sub_deployment_id = $1
      `, [subTool.id]);
      exportData.tables[table.logical_name] = dataResult.rows;
    }

    // Export documents
    const docsResult = await pool.query(`
      SELECT collection_name, document_key, data, metadata, created_at
      FROM sub_tool_documents
      WHERE sub_deployment_id = $1
    `, [subTool.id]);
    exportData.documents = docsResult.rows;

    return {
      success: true,
      format,
      data: exportData
    };
  }

  // ==========================================
  // HELPER METHODS
  // ==========================================

  /**
   * Validate a column name to prevent SQL injection
   * Only allows alphanumeric characters and underscores, must start with letter
   */
  validateColumnName(columnName) {
    if (!columnName || typeof columnName !== 'string') {
      return false;
    }
    // Must start with letter, only contain letters, numbers, underscores
    // Max length 63 (PostgreSQL identifier limit)
    const safePattern = /^[a-zA-Z][a-zA-Z0-9_]{0,62}$/;
    return safePattern.test(columnName);
  }

  /**
   * Sanitize column name - throws if invalid
   */
  sanitizeColumnName(columnName) {
    if (!this.validateColumnName(columnName)) {
      throw new Error(`Invalid column name: ${columnName}. Column names must start with a letter and contain only letters, numbers, and underscores.`);
    }
    return columnName;
  }

  /**
   * Validate all column names in an object
   */
  validateColumnNames(obj) {
    if (!obj || typeof obj !== 'object') return;
    for (const key of Object.keys(obj)) {
      this.sanitizeColumnName(key);
    }
  }

  /**
   * Get allowed columns for a table from the schema registry
   */
  async getTableSchema(subDeploymentId, logicalName) {
    const result = await pool.query(`
      SELECT schema_definition FROM sub_tool_data_tables
      WHERE sub_deployment_id = $1 AND logical_name = $2 AND status = 'active'
    `, [subDeploymentId, logicalName]);

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0].schema_definition;
  }

  async getPhysicalTableName(subDeploymentId, logicalName) {
    const result = await pool.query(`
      SELECT table_name FROM sub_tool_data_tables
      WHERE sub_deployment_id = $1 AND logical_name = $2 AND status = 'active'
    `, [subDeploymentId, logicalName]);

    if (result.rows.length === 0) {
      throw new Error(`Table '${logicalName}' not found for this sub-tool`);
    }

    return result.rows[0].table_name;
  }

  async getSubToolWithAuth(idOrSlug, userId, context, requireOwner = false) {
    const result = await pool.query(`
      SELECT sd.*, pd.subdomain as parent_subdomain
      FROM pe25_sub_deployments sd
      JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
      WHERE (sd.id = $1::uuid OR sd.slug = $1::text)
        AND sd.status = 'active'
    `, [idOrSlug]);

    if (result.rows.length === 0) {
      throw new Error('Sub-tool not found');
    }

    const subTool = result.rows[0];

    if (requireOwner && subTool.creator_user_id !== userId) {
      throw new Error('Access denied - you do not own this sub-tool');
    }

    return subTool;
  }

  buildColumns(schema) {
    const typeMap = {
      'string': 'TEXT',
      'number': 'NUMERIC',
      'integer': 'INTEGER',
      'boolean': 'BOOLEAN',
      'object': 'JSONB',
      'array': 'JSONB',
      'date': 'DATE',
      'datetime': 'TIMESTAMP',
      'uuid': 'UUID',
      'email': 'TEXT',
      'url': 'TEXT'
    };

    const columns = [];
    const required = schema.required || [];

    for (const [name, def] of Object.entries(schema.properties)) {
      // Skip reserved column names
      if (['id', 'sub_deployment_id', 'visitor_token', 'user_id', 'created_at', 'updated_at'].includes(name)) {
        continue;
      }

      // Validate column name to prevent SQL injection
      const safeName = this.sanitizeColumnName(name);

      const sqlType = typeMap[def.type] || 'TEXT';
      const notNull = required.includes(name) ? 'NOT NULL' : '';
      const defaultVal = def.default !== undefined
        ? `DEFAULT ${this.formatDefault(def.default, def.type)}`
        : '';

      columns.push(`"${safeName}" ${sqlType} ${notNull} ${defaultVal}`.trim());
    }

    return columns.join(',\n        ');
  }

  formatDefault(value, type) {
    if (value === null) return 'NULL';
    if (type === 'boolean') return value ? 'true' : 'false';
    if (type === 'number' || type === 'integer') return value;
    if (type === 'object' || type === 'array') return `'${JSON.stringify(value)}'::jsonb`;
    return `'${String(value).replace(/'/g, "''")}'`;
  }

  async insertData(tableName, data, context) {
    const { subDeploymentId, visitorToken, userId } = context;
    const records = Array.isArray(data) ? data : [data];
    const insertedIds = [];

    for (const record of records) {
      // Validate all column names from user data
      const userColumns = Object.keys(record);
      userColumns.forEach(col => this.sanitizeColumnName(col));

      const columns = ['sub_deployment_id', ...userColumns.map(col => `"${col}"`)];
      const values = [subDeploymentId, ...Object.values(record)];

      if (visitorToken) {
        columns.push('visitor_token');
        values.push(visitorToken);
      }
      if (userId) {
        columns.push('user_id');
        values.push(userId);
      }

      const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');

      const result = await pool.query(`
        INSERT INTO ${tableName} (${columns.join(', ')})
        VALUES (${placeholders})
        RETURNING id
      `, values);

      insertedIds.push(result.rows[0].id);
    }

    // Update row count
    await pool.query(`SELECT update_sub_tool_row_count($1, $2)`, [subDeploymentId, insertedIds.length]);

    return { success: true, inserted: insertedIds.length, ids: insertedIds };
  }

  async updateData(tableName, data, where, context) {
    const { subDeploymentId } = context;

    if (!data || Object.keys(data).length === 0) {
      throw new Error('data is required for update');
    }

    // Validate all column names
    const columns = Object.keys(data);
    columns.forEach(col => this.sanitizeColumnName(col));

    const values = Object.values(data);
    let paramIndex = 1;

    const setClauses = columns.map(col => `"${col}" = $${paramIndex++}`);
    setClauses.push(`updated_at = NOW()`);

    const whereClauses = [`sub_deployment_id = $${paramIndex++}`];
    const whereValues = [subDeploymentId];

    for (const [key, value] of Object.entries(where || {})) {
      const safeKey = this.sanitizeColumnName(key);
      whereClauses.push(`"${safeKey}" = $${paramIndex++}`);
      whereValues.push(value);
    }

    const result = await pool.query(`
      UPDATE ${tableName}
      SET ${setClauses.join(', ')}
      WHERE ${whereClauses.join(' AND ')}
      RETURNING id
    `, [...values, ...whereValues]);

    return { success: true, updated: result.rowCount };
  }

  async deleteData(tableName, where, context) {
    const { subDeploymentId } = context;

    let paramIndex = 1;
    const whereClauses = [`sub_deployment_id = $${paramIndex++}`];
    const whereValues = [subDeploymentId];

    for (const [key, value] of Object.entries(where || {})) {
      const safeKey = this.sanitizeColumnName(key);
      whereClauses.push(`"${safeKey}" = $${paramIndex++}`);
      whereValues.push(value);
    }

    const result = await pool.query(`
      DELETE FROM ${tableName}
      WHERE ${whereClauses.join(' AND ')}
      RETURNING id
    `, whereValues);

    // Update row count
    await pool.query(`SELECT update_sub_tool_row_count($1, $2)`, [subDeploymentId, -result.rowCount]);

    return { success: true, deleted: result.rowCount };
  }

  async upsertData(tableName, data, conflictKey, context) {
    const { subDeploymentId, visitorToken, userId } = context;

    if (!conflictKey) {
      throw new Error('conflictKey is required for upsert');
    }

    // Validate conflict key and all data column names
    const safeConflictKey = this.sanitizeColumnName(conflictKey);
    const userColumns = Object.keys(data);
    userColumns.forEach(col => this.sanitizeColumnName(col));

    const columns = ['sub_deployment_id', ...userColumns.map(col => `"${col}"`)];
    const values = [subDeploymentId, ...Object.values(data)];

    if (visitorToken) {
      columns.push('visitor_token');
      values.push(visitorToken);
    }
    if (userId) {
      columns.push('user_id');
      values.push(userId);
    }

    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
    const updateClauses = userColumns
      .filter(c => c !== conflictKey)
      .map(c => `"${c}" = EXCLUDED."${c}"`)
      .join(', ');

    const result = await pool.query(`
      INSERT INTO ${tableName} (${columns.join(', ')})
      VALUES (${placeholders})
      ON CONFLICT (sub_deployment_id, "${safeConflictKey}") DO UPDATE SET ${updateClauses}, updated_at = NOW()
      RETURNING id
    `, values);

    return { success: true, id: result.rows[0].id };
  }

  async logAccess(subDeploymentId, userId, visitorToken, action, details, context = {}) {
    try {
      await pool.query(`
        INSERT INTO sub_tool_access_log (
          sub_deployment_id, user_id, visitor_token, action, details, ip_address, user_agent
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [
        subDeploymentId,
        userId || null,
        visitorToken || null,
        action,
        JSON.stringify(details || {}),
        context.ipAddress || null,
        context.userAgent || null
      ]);
    } catch (err) {
      logger.warn('Failed to log sub-tool access:', err.message);
    }
  }
}

module.exports = new SubToolHandler();
