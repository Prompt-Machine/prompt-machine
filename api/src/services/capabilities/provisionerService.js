/**
 * Provisioner Service
 * Provisions resources for approved capabilities (tables, endpoints, storage)
 */

const pool = require('../../config/database');
const { v4: uuidv4 } = require('uuid');

class ProvisionerService {
  /**
   * Provision a capability for a tool
   */
  async provision(toolId, capabilityKey, config = {}) {
    const handlers = {
      // Storage capabilities
      'storage.user.documents': () => this.provisionUserDocuments(toolId, config),
      'storage.user.files': () => this.provisionUserFiles(toolId, config),
      'storage.session': () => this.provisionSessionStorage(toolId, config),
      'storage.cache': () => this.provisionCache(toolId, config),

      // Database capabilities
      'db.table.create': () => this.provisionDatabaseTable(toolId, config),
      'db.query.read': () => this.provisionDatabaseRead(toolId, config),
      'db.query.write': () => this.provisionDatabaseWrite(toolId, config),

      // API capabilities
      'api.endpoint.get': () => this.provisionEndpoint(toolId, 'GET', config),
      'api.endpoint.post': () => this.provisionEndpoint(toolId, 'POST', config),
      'api.endpoint.put': () => this.provisionEndpoint(toolId, 'PUT', config),
      'api.endpoint.delete': () => this.provisionEndpoint(toolId, 'DELETE', config),

      // Webhook capabilities
      'comm.webhook.send': () => this.provisionWebhook(toolId, 'outbound', config),
      'comm.webhook.receive': () => this.provisionWebhook(toolId, 'inbound', config)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      // Many capabilities don't need provisioning
      return { provisioned: false, reason: 'no_provisioning_needed' };
    }

    try {
      const result = await handler();
      return { provisioned: true, ...result };
    } catch (error) {
      return { provisioned: false, error: error.message };
    }
  }

  /**
   * Provision user document storage
   */
  async provisionUserDocuments(toolId, config) {
    const collectionName = config.collectionName || 'default';

    // Register the collection in tool_data_tables
    await pool.query(`
      INSERT INTO tool_data_tables (
        tool_id, table_name, logical_name, description,
        schema_definition, scope, max_rows_per_user
      ) VALUES ($1, $2, $3, $4, $5, 'user', $6)
      ON CONFLICT (tool_id, logical_name) DO UPDATE SET
        description = $4,
        schema_definition = $5,
        max_rows_per_user = $6
    `, [
      toolId,
      `tool_documents`, // All docs go to tool_documents table
      collectionName,
      config.description || `Document collection: ${collectionName}`,
      JSON.stringify(config.schema || { type: 'object' }),
      config.maxDocuments || 1000
    ]);

    return {
      type: 'document_storage',
      collection: collectionName,
      table: 'tool_documents'
    };
  }

  /**
   * Provision user file storage
   */
  async provisionUserFiles(toolId, config) {
    const storagePath = `tools/${toolId}/files`;

    await pool.query(`
      INSERT INTO tool_data_tables (
        tool_id, table_name, logical_name, description,
        schema_definition, scope
      ) VALUES ($1, 'user_files', 'files', $2, $3, 'user')
      ON CONFLICT (tool_id, logical_name) DO NOTHING
    `, [
      toolId,
      config.description || 'User file storage',
      JSON.stringify({
        maxFileSize: config.maxFileSize || 10485760, // 10MB default
        allowedTypes: config.allowedTypes || ['image/*', 'application/pdf', 'text/*'],
        storagePath
      })
    ]);

    return {
      type: 'file_storage',
      path: storagePath,
      maxFileSize: config.maxFileSize || 10485760
    };
  }

  /**
   * Provision session storage
   */
  async provisionSessionStorage(toolId, config) {
    // Session storage is handled dynamically, just register config
    await pool.query(`
      INSERT INTO tool_data_tables (
        tool_id, table_name, logical_name, description,
        schema_definition, scope, retention_days
      ) VALUES ($1, 'sessions', 'session', $2, $3, 'session', $4)
      ON CONFLICT (tool_id, logical_name) DO UPDATE SET
        retention_days = $4
    `, [
      toolId,
      'Session storage',
      JSON.stringify({ type: 'object' }),
      config.retentionDays || 1
    ]);

    return {
      type: 'session_storage',
      retentionDays: config.retentionDays || 1
    };
  }

  /**
   * Provision cache storage
   */
  async provisionCache(toolId, config) {
    return {
      type: 'cache',
      ttl: config.ttl || 3600,
      maxKeys: config.maxKeys || 1000
    };
  }

  /**
   * Provision a custom database table for a tool
   */
  async provisionDatabaseTable(toolId, config) {
    if (!config.tableName || !config.schema) {
      throw new Error('tableName and schema are required for database table provisioning');
    }

    const physicalTableName = `tool_${toolId.replace(/-/g, '_')}_${config.tableName}`;

    // Build CREATE TABLE SQL from schema
    const columns = this.schemaToColumns(config.schema);
    const createSQL = `
      CREATE TABLE IF NOT EXISTS ${physicalTableName} (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id),
        ${columns},
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `;

    await pool.query(createSQL);

    // Register in tool_data_tables
    await pool.query(`
      INSERT INTO tool_data_tables (
        tool_id, table_name, logical_name, description,
        schema_definition, indexes, scope
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (tool_id, logical_name) DO UPDATE SET
        schema_definition = $5,
        indexes = $6
    `, [
      toolId,
      physicalTableName,
      config.tableName,
      config.description || `Custom table: ${config.tableName}`,
      JSON.stringify(config.schema),
      JSON.stringify(config.indexes || []),
      config.scope || 'user'
    ]);

    // Create indexes if specified
    if (config.indexes) {
      for (const idx of config.indexes) {
        const indexName = `idx_${physicalTableName}_${idx.columns.join('_')}`;
        const indexSQL = `CREATE INDEX IF NOT EXISTS ${indexName} ON ${physicalTableName}(${idx.columns.join(', ')})`;
        await pool.query(indexSQL);
      }
    }

    return {
      type: 'database_table',
      tableName: config.tableName,
      physicalTable: physicalTableName
    };
  }

  /**
   * Convert JSON schema to SQL columns
   */
  schemaToColumns(schema) {
    const columns = [];
    const typeMap = {
      'string': 'TEXT',
      'number': 'NUMERIC',
      'integer': 'INTEGER',
      'boolean': 'BOOLEAN',
      'object': 'JSONB',
      'array': 'JSONB',
      'date': 'DATE',
      'datetime': 'TIMESTAMP',
      'uuid': 'UUID'
    };

    for (const [name, def] of Object.entries(schema.properties || {})) {
      const sqlType = typeMap[def.type] || 'TEXT';
      const nullable = (schema.required || []).includes(name) ? 'NOT NULL' : '';
      const defaultVal = def.default !== undefined ? `DEFAULT '${def.default}'` : '';
      columns.push(`${name} ${sqlType} ${nullable} ${defaultVal}`.trim());
    }

    return columns.join(',\n        ');
  }

  /**
   * Provision database read access
   */
  async provisionDatabaseRead(toolId, config) {
    // Just register the permission, actual access is handled by capability middleware
    return {
      type: 'database_read',
      tables: config.tables || ['tool_documents']
    };
  }

  /**
   * Provision database write access
   */
  async provisionDatabaseWrite(toolId, config) {
    return {
      type: 'database_write',
      tables: config.tables || ['tool_documents']
    };
  }

  /**
   * Provision a custom API endpoint
   */
  async provisionEndpoint(toolId, method, config) {
    if (!config.path) {
      throw new Error('path is required for endpoint provisioning');
    }

    const path = `/api/tools/${toolId}${config.path}`;

    await pool.query(`
      INSERT INTO tool_endpoints (
        tool_id, method, path, description,
        input_schema, output_schema,
        auth_required, rate_limit,
        handler_type, handler_config
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (tool_id, method, path) DO UPDATE SET
        description = $4,
        input_schema = $5,
        output_schema = $6,
        handler_config = $10
    `, [
      toolId,
      method,
      path,
      config.description || `${method} ${config.path}`,
      JSON.stringify(config.inputSchema || {}),
      JSON.stringify(config.outputSchema || {}),
      config.authRequired !== false,
      config.rateLimit || '100/hour',
      config.handlerType || 'capability',
      JSON.stringify(config.handler || {})
    ]);

    return {
      type: 'endpoint',
      method,
      path,
      authRequired: config.authRequired !== false
    };
  }

  /**
   * Provision webhook capability
   */
  async provisionWebhook(toolId, direction, config) {
    if (direction === 'inbound') {
      // Create incoming webhook endpoint
      const webhookPath = `/api/webhooks/${toolId}/${config.name || 'default'}`;

      await pool.query(`
        INSERT INTO tool_endpoints (
          tool_id, method, path, description,
          auth_required, handler_type, handler_config
        ) VALUES ($1, 'POST', $2, $3, $4, 'webhook', $5)
        ON CONFLICT (tool_id, method, path) DO NOTHING
      `, [
        toolId,
        webhookPath,
        config.description || 'Incoming webhook',
        config.authRequired || false,
        JSON.stringify({ secret: uuidv4(), ...config })
      ]);

      return {
        type: 'webhook_inbound',
        path: webhookPath
      };
    } else {
      // Outbound webhooks don't need special provisioning
      return {
        type: 'webhook_outbound',
        configured: true
      };
    }
  }

  /**
   * Get provisioned resources for a tool
   */
  async getToolResources(toolId) {
    const [tables, endpoints] = await Promise.all([
      pool.query(`
        SELECT * FROM tool_data_tables WHERE tool_id = $1 AND status = 'active'
      `, [toolId]),
      pool.query(`
        SELECT * FROM tool_endpoints WHERE tool_id = $1 AND is_active = true
      `, [toolId])
    ]);

    return {
      tables: tables.rows,
      endpoints: endpoints.rows
    };
  }

  /**
   * Deprovision all resources for a tool
   */
  async deprovision(toolId) {
    // Get all custom tables
    const tables = await pool.query(`
      SELECT table_name FROM tool_data_tables
      WHERE tool_id = $1 AND table_name LIKE 'tool_%'
    `, [toolId]);

    // Drop custom tables
    for (const row of tables.rows) {
      try {
        await pool.query(`DROP TABLE IF EXISTS ${row.table_name}`);
      } catch (e) {
        console.error(`Failed to drop table ${row.table_name}:`, e.message);
      }
    }

    // Delete tool documents
    await pool.query(`DELETE FROM tool_documents WHERE tool_id = $1`, [toolId]);

    // Mark data tables as inactive
    await pool.query(`
      UPDATE tool_data_tables SET status = 'deleted' WHERE tool_id = $1
    `, [toolId]);

    // Mark endpoints as inactive
    await pool.query(`
      UPDATE tool_endpoints SET is_active = false WHERE tool_id = $1
    `, [toolId]);

    return { success: true };
  }
}

module.exports = new ProvisionerService();
