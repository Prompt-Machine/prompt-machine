/**
 * Storage Capability Handlers
 * Handles user data storage, file storage, and session storage
 */

const pool = require('../../../config/database');
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');

class StorageHandler {
  constructor() {
    this.basePath = process.env.USER_FILES_PATH || '/opt/prompt-machine/user-files';
  }

  async execute(capabilityKey, params, context) {
    const handlers = {
      // Document storage
      'storage.user.documents': () => this.handleDocuments(params, context),
      'storage.user.documents.create': () => this.createDocument(params, context),
      'storage.user.documents.read': () => this.readDocument(params, context),
      'storage.user.documents.update': () => this.updateDocument(params, context),
      'storage.user.documents.delete': () => this.deleteDocument(params, context),
      'storage.user.documents.list': () => this.listDocuments(params, context),
      'storage.user.documents.query': () => this.queryDocuments(params, context),

      // File storage
      'storage.user.files': () => this.handleFiles(params, context),
      'storage.user.files.upload': () => this.uploadFile(params, context),
      'storage.user.files.download': () => this.downloadFile(params, context),
      'storage.user.files.delete': () => this.deleteFile(params, context),
      'storage.user.files.list': () => this.listFiles(params, context),

      // Session storage
      'storage.session': () => this.handleSession(params, context),
      'storage.session.get': () => this.getSession(params, context),
      'storage.session.set': () => this.setSession(params, context),
      'storage.session.delete': () => this.deleteSession(params, context),

      // Cache
      'storage.cache': () => this.handleCache(params, context),
      'storage.cache.get': () => this.getCache(params, context),
      'storage.cache.set': () => this.setCache(params, context),
      'storage.cache.delete': () => this.deleteCache(params, context)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown storage capability: ${capabilityKey}`);
    }

    return await handler();
  }

  // Document operations
  async handleDocuments(params, context) {
    const { operation } = params;
    switch (operation) {
      case 'create': return this.createDocument(params, context);
      case 'read': return this.readDocument(params, context);
      case 'update': return this.updateDocument(params, context);
      case 'delete': return this.deleteDocument(params, context);
      case 'list': return this.listDocuments(params, context);
      case 'query': return this.queryDocuments(params, context);
      default: throw new Error(`Unknown document operation: ${operation}`);
    }
  }

  async createDocument(params, context) {
    const { collection = 'default', key, data } = params;
    const { toolId, userId } = context;

    if (!data) throw new Error('data is required');

    const documentKey = key || this.generateKey();

    const result = await pool.query(`
      INSERT INTO tool_documents (tool_id, user_id, collection_name, document_key, data)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (tool_id, user_id, collection_name, document_key)
      DO UPDATE SET data = $5, updated_at = NOW()
      RETURNING id, document_key, created_at, updated_at
    `, [toolId, userId, collection, documentKey, JSON.stringify(data)]);

    return {
      success: true,
      operation: 'create',
      document: {
        id: result.rows[0].id,
        key: result.rows[0].document_key,
        collection,
        createdAt: result.rows[0].created_at,
        updatedAt: result.rows[0].updated_at
      }
    };
  }

  async readDocument(params, context) {
    const { collection = 'default', key } = params;
    const { toolId, userId } = context;

    if (!key) throw new Error('key is required');

    const result = await pool.query(`
      SELECT id, document_key, data, created_at, updated_at
      FROM tool_documents
      WHERE tool_id = $1 AND user_id = $2 AND collection_name = $3 AND document_key = $4
    `, [toolId, userId, collection, key]);

    if (result.rows.length === 0) {
      return {
        success: false,
        error: 'not_found',
        message: 'Document not found'
      };
    }

    const row = result.rows[0];
    return {
      success: true,
      operation: 'read',
      document: {
        id: row.id,
        key: row.document_key,
        collection,
        data: row.data,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }
    };
  }

  async updateDocument(params, context) {
    const { collection = 'default', key, data, merge = true } = params;
    const { toolId, userId } = context;

    if (!key) throw new Error('key is required');
    if (!data) throw new Error('data is required');

    let query;
    if (merge) {
      query = await pool.query(`
        UPDATE tool_documents
        SET data = data || $5, updated_at = NOW()
        WHERE tool_id = $1 AND user_id = $2 AND collection_name = $3 AND document_key = $4
        RETURNING id, document_key, data, updated_at
      `, [toolId, userId, collection, key, JSON.stringify(data)]);
    } else {
      query = await pool.query(`
        UPDATE tool_documents
        SET data = $5, updated_at = NOW()
        WHERE tool_id = $1 AND user_id = $2 AND collection_name = $3 AND document_key = $4
        RETURNING id, document_key, data, updated_at
      `, [toolId, userId, collection, key, JSON.stringify(data)]);
    }

    if (query.rows.length === 0) {
      return {
        success: false,
        error: 'not_found',
        message: 'Document not found'
      };
    }

    return {
      success: true,
      operation: 'update',
      document: {
        id: query.rows[0].id,
        key: query.rows[0].document_key,
        collection,
        data: query.rows[0].data,
        updatedAt: query.rows[0].updated_at
      }
    };
  }

  async deleteDocument(params, context) {
    const { collection = 'default', key } = params;
    const { toolId, userId } = context;

    if (!key) throw new Error('key is required');

    const result = await pool.query(`
      DELETE FROM tool_documents
      WHERE tool_id = $1 AND user_id = $2 AND collection_name = $3 AND document_key = $4
      RETURNING id
    `, [toolId, userId, collection, key]);

    return {
      success: true,
      operation: 'delete',
      deleted: result.rowCount > 0
    };
  }

  async listDocuments(params, context) {
    const { collection = 'default', limit = 100, offset = 0 } = params;
    const { toolId, userId } = context;

    const result = await pool.query(`
      SELECT id, document_key, created_at, updated_at
      FROM tool_documents
      WHERE tool_id = $1 AND user_id = $2 AND collection_name = $3
      ORDER BY created_at DESC
      LIMIT $4 OFFSET $5
    `, [toolId, userId, collection, limit, offset]);

    const countResult = await pool.query(`
      SELECT COUNT(*) as total
      FROM tool_documents
      WHERE tool_id = $1 AND user_id = $2 AND collection_name = $3
    `, [toolId, userId, collection]);

    return {
      success: true,
      operation: 'list',
      collection,
      documents: result.rows.map(row => ({
        id: row.id,
        key: row.document_key,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      })),
      total: parseInt(countResult.rows[0].total),
      limit,
      offset
    };
  }

  async queryDocuments(params, context) {
    const { collection = 'default', query, limit = 100 } = params;
    const { toolId, userId } = context;

    if (!query) throw new Error('query is required');

    // Build JSONB query
    const result = await pool.query(`
      SELECT id, document_key, data, created_at, updated_at
      FROM tool_documents
      WHERE tool_id = $1 AND user_id = $2 AND collection_name = $3
        AND data @> $4
      ORDER BY created_at DESC
      LIMIT $5
    `, [toolId, userId, collection, JSON.stringify(query), limit]);

    return {
      success: true,
      operation: 'query',
      collection,
      query,
      documents: result.rows.map(row => ({
        id: row.id,
        key: row.document_key,
        data: row.data,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      })),
      count: result.rows.length
    };
  }

  // File operations
  async handleFiles(params, context) {
    const { operation } = params;
    switch (operation) {
      case 'upload': return this.uploadFile(params, context);
      case 'download': return this.downloadFile(params, context);
      case 'delete': return this.deleteFile(params, context);
      case 'list': return this.listFiles(params, context);
      default: throw new Error(`Unknown file operation: ${operation}`);
    }
  }

  async uploadFile(params, context) {
    const { filename, content, contentType, encoding = 'base64' } = params;
    const { toolId, userId } = context;

    if (!filename) throw new Error('filename is required');
    if (!content) throw new Error('content is required');

    // Create directory structure
    const userDir = path.join(this.basePath, 'tools', toolId, userId);
    await fs.mkdir(userDir, { recursive: true });

    // Generate unique filename
    const ext = path.extname(filename);
    const baseName = path.basename(filename, ext);
    const uniqueName = `${baseName}-${Date.now()}${ext}`;
    const filePath = path.join(userDir, uniqueName);

    // Decode and write file
    const buffer = encoding === 'base64' ? Buffer.from(content, 'base64') : Buffer.from(content);
    await fs.writeFile(filePath, buffer);

    // Store metadata in database
    await pool.query(`
      INSERT INTO tool_documents (tool_id, user_id, collection_name, document_key, data)
      VALUES ($1, $2, 'files', $3, $4)
    `, [
      toolId,
      userId,
      uniqueName,
      JSON.stringify({
        originalName: filename,
        storedName: uniqueName,
        contentType: contentType || 'application/octet-stream',
        size: buffer.length,
        path: filePath,
        uploadedAt: new Date().toISOString()
      })
    ]);

    return {
      success: true,
      operation: 'upload',
      file: {
        name: uniqueName,
        originalName: filename,
        size: buffer.length,
        contentType: contentType || 'application/octet-stream'
      }
    };
  }

  async downloadFile(params, context) {
    const { filename } = params;
    const { toolId, userId } = context;

    if (!filename) throw new Error('filename is required');

    // Get file metadata
    const result = await pool.query(`
      SELECT data FROM tool_documents
      WHERE tool_id = $1 AND user_id = $2 AND collection_name = 'files' AND document_key = $3
    `, [toolId, userId, filename]);

    if (result.rows.length === 0) {
      return {
        success: false,
        error: 'not_found',
        message: 'File not found'
      };
    }

    const metadata = result.rows[0].data;
    const filePath = metadata.path;

    try {
      const content = await fs.readFile(filePath);
      return {
        success: true,
        operation: 'download',
        file: {
          name: metadata.storedName,
          originalName: metadata.originalName,
          contentType: metadata.contentType,
          size: content.length,
          content: content.toString('base64'),
          encoding: 'base64'
        }
      };
    } catch (error) {
      return {
        success: false,
        error: 'read_error',
        message: 'Failed to read file'
      };
    }
  }

  async deleteFile(params, context) {
    const { filename } = params;
    const { toolId, userId } = context;

    if (!filename) throw new Error('filename is required');

    // Get file metadata
    const result = await pool.query(`
      DELETE FROM tool_documents
      WHERE tool_id = $1 AND user_id = $2 AND collection_name = 'files' AND document_key = $3
      RETURNING data
    `, [toolId, userId, filename]);

    if (result.rows.length === 0) {
      return {
        success: false,
        error: 'not_found',
        message: 'File not found'
      };
    }

    // Delete actual file
    const metadata = result.rows[0].data;
    try {
      await fs.unlink(metadata.path);
    } catch (e) {
      // File may already be deleted
    }

    return {
      success: true,
      operation: 'delete',
      deleted: true
    };
  }

  async listFiles(params, context) {
    const { limit = 100, offset = 0 } = params;
    const { toolId, userId } = context;

    const result = await pool.query(`
      SELECT document_key, data, created_at
      FROM tool_documents
      WHERE tool_id = $1 AND user_id = $2 AND collection_name = 'files'
      ORDER BY created_at DESC
      LIMIT $3 OFFSET $4
    `, [toolId, userId, limit, offset]);

    return {
      success: true,
      operation: 'list',
      files: result.rows.map(row => ({
        name: row.document_key,
        ...row.data,
        createdAt: row.created_at
      })),
      count: result.rows.length
    };
  }

  // Session operations
  async handleSession(params, context) {
    const { operation } = params;
    switch (operation) {
      case 'get': return this.getSession(params, context);
      case 'set': return this.setSession(params, context);
      case 'delete': return this.deleteSession(params, context);
      default: throw new Error(`Unknown session operation: ${operation}`);
    }
  }

  async getSession(params, context) {
    const { key } = params;
    const { toolId, userId } = context;

    const sessionKey = key ? `session:${key}` : 'session:default';

    const result = await pool.query(`
      SELECT data FROM tool_documents
      WHERE tool_id = $1 AND user_id = $2 AND collection_name = 'sessions' AND document_key = $3
        AND expires_at > NOW()
    `, [toolId, userId, sessionKey]);

    if (result.rows.length === 0) {
      return {
        success: true,
        operation: 'get',
        data: null
      };
    }

    return {
      success: true,
      operation: 'get',
      data: result.rows[0].data
    };
  }

  async setSession(params, context) {
    const { key, data, ttl = 3600 } = params;
    const { toolId, userId } = context;

    if (data === undefined) throw new Error('data is required');

    const sessionKey = key ? `session:${key}` : 'session:default';
    const expiresAt = new Date(Date.now() + ttl * 1000);

    await pool.query(`
      INSERT INTO tool_documents (tool_id, user_id, collection_name, document_key, data, expires_at)
      VALUES ($1, $2, 'sessions', $3, $4, $5)
      ON CONFLICT (tool_id, user_id, collection_name, document_key)
      DO UPDATE SET data = $4, expires_at = $5, updated_at = NOW()
    `, [toolId, userId, sessionKey, JSON.stringify(data), expiresAt]);

    return {
      success: true,
      operation: 'set',
      key: sessionKey,
      expiresAt
    };
  }

  async deleteSession(params, context) {
    const { key } = params;
    const { toolId, userId } = context;

    const sessionKey = key ? `session:${key}` : 'session:default';

    await pool.query(`
      DELETE FROM tool_documents
      WHERE tool_id = $1 AND user_id = $2 AND collection_name = 'sessions' AND document_key = $3
    `, [toolId, userId, sessionKey]);

    return {
      success: true,
      operation: 'delete'
    };
  }

  // Cache operations (in-memory for now, can be replaced with Redis)
  async handleCache(params, context) {
    const { operation } = params;
    switch (operation) {
      case 'get': return this.getCache(params, context);
      case 'set': return this.setCache(params, context);
      case 'delete': return this.deleteCache(params, context);
      default: throw new Error(`Unknown cache operation: ${operation}`);
    }
  }

  async getCache(params, context) {
    // Use session storage as cache for now
    return this.getSession(params, context);
  }

  async setCache(params, context) {
    // Use session storage as cache for now
    return this.setSession(params, context);
  }

  async deleteCache(params, context) {
    return this.deleteSession(params, context);
  }

  generateKey() {
    return crypto.randomBytes(16).toString('hex');
  }
}

module.exports = new StorageHandler();
