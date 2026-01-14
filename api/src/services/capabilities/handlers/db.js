/**
 * Database Capability Handlers
 * Handles custom database operations for tools
 * Supports tool user data scoping for authenticated tools
 */

const pool = require('../../../config/database');

class DBHandler {
  /**
   * Get effective user ID for data scoping
   * Priority: toolUserId (if tool auth) > userId (PM user) > null
   */
  getEffectiveUserId(context) {
    // Tool user ID takes precedence for tool-authenticated requests
    if (context.toolUserId) {
      return context.toolUserId;
    }
    // Fall back to PM user ID
    return context.userId || null;
  }

  /**
   * Check if data scoping should be applied
   * Returns { shouldScope: boolean, userId: string|null, canReadAll: boolean }
   */
  async checkDataScope(context) {
    const dataScopeMode = context.dataScopeMode || 'user';
    const effectiveUserId = this.getEffectiveUserId(context);

    // Shared mode = no scoping
    if (dataScopeMode === 'shared') {
      return { shouldScope: false, userId: effectiveUserId, canReadAll: true };
    }

    // User mode = always scope to current user
    if (dataScopeMode === 'user') {
      return { shouldScope: true, userId: effectiveUserId, canReadAll: false };
    }

    // Role-based mode = check for data.read_all permission
    if (dataScopeMode === 'role_based' && context.toolUserId) {
      try {
        const result = await pool.query(
          'SELECT tool_user_has_permission($1, $2) as has_permission',
          [context.toolUserId, 'data.read_all']
        );
        const canReadAll = result.rows[0]?.has_permission || false;
        return { shouldScope: !canReadAll, userId: effectiveUserId, canReadAll };
      } catch (e) {
        // If check fails, default to scoped
        return { shouldScope: true, userId: effectiveUserId, canReadAll: false };
      }
    }

    // Default to user scoping
    return { shouldScope: true, userId: effectiveUserId, canReadAll: false };
  }

  async execute(capabilityKey, params, context) {
    const handlers = {
      'db.table.create': () => this.createTable(params, context),
      'db.table.drop': () => this.dropTable(params, context),
      'db.table.schema': () => this.getTableSchema(params, context),
      'db.query.read': () => this.queryRead(params, context),
      'db.query.write': () => this.queryWrite(params, context),
      'db.record.insert': () => this.insertRecord(params, context),
      'db.record.update': () => this.updateRecord(params, context),
      'db.record.delete': () => this.deleteRecord(params, context),
      'db.record.upsert': () => this.upsertRecord(params, context),
      'db.aggregate': () => this.aggregate(params, context)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown database capability: ${capabilityKey}`);
    }

    return await handler();
  }

  /**
   * Get the physical table name for a tool's logical table
   */
  async getPhysicalTableName(toolId, logicalName) {
    const result = await pool.query(`
      SELECT table_name FROM tool_data_tables
      WHERE tool_id = $1 AND logical_name = $2 AND status = 'active'
    `, [toolId, logicalName]);

    if (result.rows.length === 0) {
      throw new Error(`Table '${logicalName}' not found for this tool`);
    }

    return result.rows[0].table_name;
  }

  async createTable(params, context) {
    const { tableName, schema, indexes = [] } = params;
    const { toolId, userId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!schema || !schema.properties) throw new Error('schema with properties is required');

    // Generate physical table name
    const physicalName = `tool_${toolId.replace(/-/g, '_')}_${tableName}`;

    // Build columns from schema
    const columns = this.buildColumns(schema);

    // Create table with support for both PM users and tool users
    const createSQL = `
      CREATE TABLE IF NOT EXISTS ${physicalName} (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id),
        tool_user_id UUID REFERENCES tool_users(id),
        ${columns},
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `;

    // Create index on tool_user_id for efficient filtering
    const toolUserIndexSQL = `
      CREATE INDEX IF NOT EXISTS idx_${physicalName}_tool_user_id
      ON ${physicalName}(tool_user_id)
    `;

    await pool.query(createSQL);
    await pool.query(toolUserIndexSQL);

    // Create indexes
    for (const idx of indexes) {
      const indexName = `idx_${physicalName}_${idx.columns.join('_')}`;
      const unique = idx.unique ? 'UNIQUE' : '';
      await pool.query(`
        CREATE ${unique} INDEX IF NOT EXISTS ${indexName}
        ON ${physicalName}(${idx.columns.join(', ')})
      `);
    }

    // Register in tool_data_tables
    await pool.query(`
      INSERT INTO tool_data_tables (
        tool_id, user_id, table_name, logical_name,
        description, schema_definition, indexes, scope
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (tool_id, logical_name) DO UPDATE SET
        schema_definition = $6,
        indexes = $7
    `, [
      toolId,
      userId,
      physicalName,
      tableName,
      schema.description || `Custom table: ${tableName}`,
      JSON.stringify(schema),
      JSON.stringify(indexes),
      schema.scope || 'user'
    ]);

    return {
      success: true,
      tableName,
      physicalTable: physicalName,
      columns: Object.keys(schema.properties)
    };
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
      const sqlType = typeMap[def.type] || 'TEXT';
      const notNull = required.includes(name) ? 'NOT NULL' : '';
      const defaultVal = def.default !== undefined
        ? `DEFAULT ${this.formatDefault(def.default, def.type)}`
        : '';

      columns.push(`${name} ${sqlType} ${notNull} ${defaultVal}`.trim());
    }

    return columns.join(',\n        ');
  }

  formatDefault(value, type) {
    if (value === null) return 'NULL';
    if (type === 'boolean') return value ? 'true' : 'false';
    if (type === 'number' || type === 'integer') return value;
    if (type === 'object' || type === 'array') return `'${JSON.stringify(value)}'::jsonb`;
    return `'${value}'`;
  }

  async dropTable(params, context) {
    const { tableName, confirm = false } = params;
    const { toolId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!confirm) throw new Error('Set confirm: true to drop table');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

    // Drop the table
    await pool.query(`DROP TABLE IF EXISTS ${physicalName}`);

    // Update registry
    await pool.query(`
      UPDATE tool_data_tables SET status = 'deleted'
      WHERE tool_id = $1 AND logical_name = $2
    `, [toolId, tableName]);

    return {
      success: true,
      dropped: tableName
    };
  }

  async getTableSchema(params, context) {
    const { tableName } = params;
    const { toolId } = context;

    if (!tableName) throw new Error('tableName is required');

    const result = await pool.query(`
      SELECT schema_definition, indexes, scope
      FROM tool_data_tables
      WHERE tool_id = $1 AND logical_name = $2 AND status = 'active'
    `, [toolId, tableName]);

    if (result.rows.length === 0) {
      return { success: false, error: 'Table not found' };
    }

    return {
      success: true,
      tableName,
      schema: result.rows[0].schema_definition,
      indexes: result.rows[0].indexes,
      scope: result.rows[0].scope
    };
  }

  async queryRead(params, context) {
    const { tableName, where = {}, select = '*', orderBy, limit = 100, offset = 0 } = params;
    const { toolId } = context;

    if (!tableName) throw new Error('tableName is required');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

    // Check data scope settings
    const scopeCheck = await this.checkDataScope(context);

    // Build query
    let query = `SELECT ${Array.isArray(select) ? select.join(', ') : select} FROM ${physicalName}`;
    const queryParams = [];
    let paramIndex = 1;
    const clauses = [];

    // Apply data scoping based on context
    if (scopeCheck.shouldScope && scopeCheck.userId) {
      // Determine which user ID column to filter on
      if (context.toolUserId) {
        clauses.push(`tool_user_id = $${paramIndex++}`);
        queryParams.push(context.toolUserId);
      } else if (context.userId) {
        clauses.push(`user_id = $${paramIndex++}`);
        queryParams.push(context.userId);
      }
    }

    // Add where conditions
    for (const [key, value] of Object.entries(where)) {
      if (typeof value === 'object' && value !== null) {
        // Handle operators
        if (value.$eq !== undefined) {
          clauses.push(`${key} = $${paramIndex++}`);
          queryParams.push(value.$eq);
        }
        if (value.$ne !== undefined) {
          clauses.push(`${key} != $${paramIndex++}`);
          queryParams.push(value.$ne);
        }
        if (value.$gt !== undefined) {
          clauses.push(`${key} > $${paramIndex++}`);
          queryParams.push(value.$gt);
        }
        if (value.$gte !== undefined) {
          clauses.push(`${key} >= $${paramIndex++}`);
          queryParams.push(value.$gte);
        }
        if (value.$lt !== undefined) {
          clauses.push(`${key} < $${paramIndex++}`);
          queryParams.push(value.$lt);
        }
        if (value.$lte !== undefined) {
          clauses.push(`${key} <= $${paramIndex++}`);
          queryParams.push(value.$lte);
        }
        if (value.$like !== undefined) {
          clauses.push(`${key} LIKE $${paramIndex++}`);
          queryParams.push(value.$like);
        }
        if (value.$in !== undefined) {
          clauses.push(`${key} = ANY($${paramIndex++})`);
          queryParams.push(value.$in);
        }
      } else {
        clauses.push(`${key} = $${paramIndex++}`);
        queryParams.push(value);
      }
    }

    if (clauses.length > 0) {
      query += ` WHERE ${clauses.join(' AND ')}`;
    }

    // Order by
    if (orderBy) {
      const orderParts = [];
      for (const [col, dir] of Object.entries(orderBy)) {
        orderParts.push(`${col} ${dir === 'desc' ? 'DESC' : 'ASC'}`);
      }
      query += ` ORDER BY ${orderParts.join(', ')}`;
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

  async queryWrite(params, context) {
    const { tableName, operation, data, where } = params;
    const { toolId, userId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!operation) throw new Error('operation is required');

    switch (operation) {
      case 'insert':
        return this.insertRecord({ tableName, data }, context);
      case 'update':
        return this.updateRecord({ tableName, data, where }, context);
      case 'delete':
        return this.deleteRecord({ tableName, where }, context);
      case 'upsert':
        return this.upsertRecord({ tableName, data, conflictKey: params.conflictKey }, context);
      default:
        throw new Error(`Unknown operation: ${operation}`);
    }
  }

  async insertRecord(params, context) {
    const { tableName, data } = params;
    const { toolId, userId, toolUserId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!data) throw new Error('data is required');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

    const records = Array.isArray(data) ? data : [data];
    const insertedIds = [];

    for (const record of records) {
      const columns = Object.keys(record);
      const values = Object.values(record);

      // Build column list and placeholders based on whether we have tool_user_id
      let userColumns = 'user_id';
      let userPlaceholders = '$1';
      let userValues = [userId];
      let nextParamIndex = 2;

      if (toolUserId) {
        userColumns = 'user_id, tool_user_id';
        userPlaceholders = '$1, $2';
        userValues = [userId, toolUserId];
        nextParamIndex = 3;
      }

      const placeholders = values.map((_, i) => `$${i + nextParamIndex}`).join(', ');

      const result = await pool.query(`
        INSERT INTO ${physicalName} (${userColumns}, ${columns.join(', ')})
        VALUES (${userPlaceholders}, ${placeholders})
        RETURNING id
      `, [...userValues, ...values]);

      insertedIds.push(result.rows[0].id);
    }

    return {
      success: true,
      inserted: insertedIds.length,
      ids: insertedIds
    };
  }

  async updateRecord(params, context) {
    const { tableName, data, where = {} } = params;
    const { toolId, toolUserId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!data) throw new Error('data is required');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

    // Check data scope settings
    const scopeCheck = await this.checkDataScope(context);

    const columns = Object.keys(data);
    const values = Object.values(data);

    let paramIndex = 1;
    const setClauses = columns.map(col => `${col} = $${paramIndex++}`);

    // Apply scoping based on context
    const whereClauses = [];
    const whereValues = [];

    if (scopeCheck.shouldScope && scopeCheck.userId) {
      if (toolUserId) {
        whereClauses.push(`tool_user_id = $${paramIndex++}`);
        whereValues.push(toolUserId);
      } else if (context.userId) {
        whereClauses.push(`user_id = $${paramIndex++}`);
        whereValues.push(context.userId);
      }
    }

    for (const [key, value] of Object.entries(where)) {
      whereClauses.push(`${key} = $${paramIndex++}`);
      whereValues.push(value);
    }

    let query = `UPDATE ${physicalName} SET ${setClauses.join(', ')}, updated_at = NOW()`;
    if (whereClauses.length > 0) {
      query += ` WHERE ${whereClauses.join(' AND ')}`;
    }
    query += ' RETURNING id';

    const result = await pool.query(query, [...values, ...whereValues]);

    return {
      success: true,
      updated: result.rowCount
    };
  }

  async deleteRecord(params, context) {
    const { tableName, where = {} } = params;
    const { toolId, toolUserId } = context;

    if (!tableName) throw new Error('tableName is required');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

    // Check data scope settings
    const scopeCheck = await this.checkDataScope(context);

    let paramIndex = 1;
    const whereClauses = [];
    const whereValues = [];

    // Apply scoping based on context
    if (scopeCheck.shouldScope && scopeCheck.userId) {
      if (toolUserId) {
        whereClauses.push(`tool_user_id = $${paramIndex++}`);
        whereValues.push(toolUserId);
      } else if (context.userId) {
        whereClauses.push(`user_id = $${paramIndex++}`);
        whereValues.push(context.userId);
      }
    }

    for (const [key, value] of Object.entries(where)) {
      whereClauses.push(`${key} = $${paramIndex++}`);
      whereValues.push(value);
    }

    let query = `DELETE FROM ${physicalName}`;
    if (whereClauses.length > 0) {
      query += ` WHERE ${whereClauses.join(' AND ')}`;
    }
    query += ' RETURNING id';

    const result = await pool.query(query, whereValues);

    return {
      success: true,
      deleted: result.rowCount
    };
  }

  async upsertRecord(params, context) {
    const { tableName, data, conflictKey = 'id' } = params;
    const { toolId, userId, toolUserId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!data) throw new Error('data is required');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

    const columns = Object.keys(data);
    const values = Object.values(data);

    // Build column list and placeholders based on whether we have tool_user_id
    let userColumns = 'user_id';
    let userPlaceholders = '$1';
    let userValues = [userId];
    let nextParamIndex = 2;

    if (toolUserId) {
      userColumns = 'user_id, tool_user_id';
      userPlaceholders = '$1, $2';
      userValues = [userId, toolUserId];
      nextParamIndex = 3;
    }

    const placeholders = values.map((_, i) => `$${i + nextParamIndex}`).join(', ');
    const updateClauses = columns
      .filter(c => c !== conflictKey)
      .map(c => `${c} = EXCLUDED.${c}`)
      .join(', ');

    const result = await pool.query(`
      INSERT INTO ${physicalName} (${userColumns}, ${columns.join(', ')})
      VALUES (${userPlaceholders}, ${placeholders})
      ON CONFLICT (${conflictKey}) DO UPDATE SET ${updateClauses}, updated_at = NOW()
      RETURNING id
    `, [...userValues, ...values]);

    return {
      success: true,
      id: result.rows[0].id
    };
  }

  async aggregate(params, context) {
    const { tableName, aggregations, where = {}, groupBy } = params;
    const { toolId, toolUserId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!aggregations) throw new Error('aggregations is required');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

    // Check data scope settings
    const scopeCheck = await this.checkDataScope(context);

    // Build aggregation expressions
    const aggExpressions = [];
    for (const [alias, agg] of Object.entries(aggregations)) {
      const { function: fn, column } = agg;
      const validFns = ['count', 'sum', 'avg', 'min', 'max'];
      if (!validFns.includes(fn.toLowerCase())) {
        throw new Error(`Invalid aggregation function: ${fn}`);
      }
      aggExpressions.push(`${fn.toUpperCase()}(${column || '*'}) as ${alias}`);
    }

    let query = `SELECT ${aggExpressions.join(', ')}`;

    if (groupBy) {
      const groupCols = Array.isArray(groupBy) ? groupBy : [groupBy];
      query = `SELECT ${groupCols.join(', ')}, ${aggExpressions.join(', ')}`;
    }

    query += ` FROM ${physicalName}`;

    const queryParams = [];
    let paramIndex = 1;
    const whereClauses = [];

    // Apply scoping based on context
    if (scopeCheck.shouldScope && scopeCheck.userId) {
      if (toolUserId) {
        whereClauses.push(`tool_user_id = $${paramIndex++}`);
        queryParams.push(toolUserId);
      } else if (context.userId) {
        whereClauses.push(`user_id = $${paramIndex++}`);
        queryParams.push(context.userId);
      }
    }

    // Add where conditions
    for (const [key, value] of Object.entries(where)) {
      whereClauses.push(`${key} = $${paramIndex++}`);
      queryParams.push(value);
    }

    if (whereClauses.length > 0) {
      query += ` WHERE ${whereClauses.join(' AND ')}`;
    }

    if (groupBy) {
      const groupCols = Array.isArray(groupBy) ? groupBy : [groupBy];
      query += ` GROUP BY ${groupCols.join(', ')}`;
    }

    const result = await pool.query(query, queryParams);

    return {
      success: true,
      result: groupBy ? result.rows : result.rows[0]
    };
  }
}

module.exports = new DBHandler();
