/**
 * Database Capability Handlers
 * Handles custom database operations for tools
 */

const pool = require('../../../config/database');

class DBHandler {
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

    // Create table
    const createSQL = `
      CREATE TABLE IF NOT EXISTS ${physicalName} (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id),
        ${columns},
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `;

    await pool.query(createSQL);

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
    const { toolId, userId } = context;

    if (!tableName) throw new Error('tableName is required');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

    // Build query
    let query = `SELECT ${Array.isArray(select) ? select.join(', ') : select} FROM ${physicalName}`;
    const queryParams = [];
    let paramIndex = 1;

    // Always filter by user_id for user-scoped tables
    const clauses = [`user_id = $${paramIndex++}`];
    queryParams.push(userId);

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

    query += ` WHERE ${clauses.join(' AND ')}`;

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
    const { toolId, userId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!data) throw new Error('data is required');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

    const records = Array.isArray(data) ? data : [data];
    const insertedIds = [];

    for (const record of records) {
      const columns = Object.keys(record);
      const values = Object.values(record);

      const placeholders = values.map((_, i) => `$${i + 2}`).join(', ');

      const result = await pool.query(`
        INSERT INTO ${physicalName} (user_id, ${columns.join(', ')})
        VALUES ($1, ${placeholders})
        RETURNING id
      `, [userId, ...values]);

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
    const { toolId, userId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!data) throw new Error('data is required');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

    const columns = Object.keys(data);
    const values = Object.values(data);

    let paramIndex = 1;
    const setClauses = columns.map(col => `${col} = $${paramIndex++}`);

    // Always include user_id filter
    const whereClauses = [`user_id = $${paramIndex++}`];
    const whereValues = [userId];

    for (const [key, value] of Object.entries(where)) {
      whereClauses.push(`${key} = $${paramIndex++}`);
      whereValues.push(value);
    }

    const result = await pool.query(`
      UPDATE ${physicalName}
      SET ${setClauses.join(', ')}, updated_at = NOW()
      WHERE ${whereClauses.join(' AND ')}
      RETURNING id
    `, [...values, ...whereValues]);

    return {
      success: true,
      updated: result.rowCount
    };
  }

  async deleteRecord(params, context) {
    const { tableName, where = {} } = params;
    const { toolId, userId } = context;

    if (!tableName) throw new Error('tableName is required');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

    let paramIndex = 1;
    const whereClauses = [`user_id = $${paramIndex++}`];
    const whereValues = [userId];

    for (const [key, value] of Object.entries(where)) {
      whereClauses.push(`${key} = $${paramIndex++}`);
      whereValues.push(value);
    }

    const result = await pool.query(`
      DELETE FROM ${physicalName}
      WHERE ${whereClauses.join(' AND ')}
      RETURNING id
    `, whereValues);

    return {
      success: true,
      deleted: result.rowCount
    };
  }

  async upsertRecord(params, context) {
    const { tableName, data, conflictKey = 'id' } = params;
    const { toolId, userId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!data) throw new Error('data is required');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

    const columns = Object.keys(data);
    const values = Object.values(data);
    const placeholders = values.map((_, i) => `$${i + 2}`).join(', ');
    const updateClauses = columns
      .filter(c => c !== conflictKey)
      .map(c => `${c} = EXCLUDED.${c}`)
      .join(', ');

    const result = await pool.query(`
      INSERT INTO ${physicalName} (user_id, ${columns.join(', ')})
      VALUES ($1, ${placeholders})
      ON CONFLICT (${conflictKey}) DO UPDATE SET ${updateClauses}, updated_at = NOW()
      RETURNING id
    `, [userId, ...values]);

    return {
      success: true,
      id: result.rows[0].id
    };
  }

  async aggregate(params, context) {
    const { tableName, aggregations, where = {}, groupBy } = params;
    const { toolId, userId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!aggregations) throw new Error('aggregations is required');

    const physicalName = await this.getPhysicalTableName(toolId, tableName);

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

    query += ` FROM ${physicalName} WHERE user_id = $1`;
    const queryParams = [userId];
    let paramIndex = 2;

    // Add where conditions
    for (const [key, value] of Object.entries(where)) {
      query += ` AND ${key} = $${paramIndex++}`;
      queryParams.push(value);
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
