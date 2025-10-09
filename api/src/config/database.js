// Database Configuration - PostgreSQL
// Real connection to the production database

const { Pool } = require('pg');
const { logger } = require('../utils/logger');

// Database configuration from environment variables
// ALWAYS prioritize individual DB_* variables (user's database)
// Only use DATABASE_URL if DB_HOST is not set
let dbConfig;

if (process.env.DB_HOST) {
    // Use individual connection parameters (user's database)
    dbConfig = {
        host: process.env.DB_HOST,
        database: process.env.DB_NAME || 'promptmachine',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD,
        port: process.env.DB_PORT || 5432,
        max: 20,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
        ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
    };
} else if (process.env.DATABASE_URL) {
    // Fallback to DATABASE_URL only if DB_HOST not set
    dbConfig = {
        connectionString: process.env.DATABASE_URL,
        max: 20,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
        ssl: process.env.DATABASE_URL.includes('sslmode=disable') ? false : { rejectUnauthorized: false }
    };
} else {
    // Last resort defaults
    dbConfig = {
        host: 'localhost',
        database: 'promptmachine',
        user: 'postgres',
        password: 'password',
        port: 5432,
        max: 20,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
        ssl: false
    };
}

// Create connection pool
const pool = new Pool(dbConfig);

// Pool error handling
pool.on('error', (err, client) => {
    logger.error('Unexpected database error on idle client', err);
});

// Test database connection
async function testConnection() {
    try {
        const client = await pool.connect();
        const result = await client.query('SELECT NOW()');
        client.release();
        logger.info(`Database connected at ${result.rows[0].now}`);
        return true;
    } catch (error) {
        logger.error('Database connection test failed:', error);
        return false;
    }
}

// Initialize database (create tables if not exists)
async function initializeDatabase() {
    try {
        // Test connection first
        const connected = await testConnection();
        if (!connected) {
            throw new Error('Could not establish database connection');
        }

        // Check if tables exist
        const tablesExist = await checkTablesExist();
        
        if (!tablesExist) {
            logger.info('Database tables not found, running schema setup...');
            // In production, this would run migrations
            // For now, we assume tables are created via the installation script
            logger.warn('Please run the installation script to set up database tables');
        } else {
            logger.info('Database tables verified');
        }

        return true;
    } catch (error) {
        logger.error('Database initialization failed:', error);
        throw error;
    }
}

// Check if required tables exist
async function checkTablesExist() {
    try {
        const result = await pool.query(`
            SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_schema = 'public' 
                AND table_name = 'users'
            );
        `);
        return result.rows[0].exists;
    } catch (error) {
        logger.error('Error checking tables:', error);
        return false;
    }
}

// Query helper with automatic connection handling
async function query(text, params) {
    const start = Date.now();
    try {
        const result = await pool.query(text, params);
        const duration = Date.now() - start;
        
        if (process.env.LOG_QUERIES === 'true') {
            logger.debug('Executed query', { text, duration, rows: result.rowCount });
        }
        
        return result;
    } catch (error) {
        logger.error('Database query error:', { text, error: error.message });
        throw error;
    }
}

// Transaction helper
async function transaction(callback) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await callback(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

// Get a client for manual transaction handling
async function getClient() {
    return await pool.connect();
}

// Common database operations
const db = {
    // Users
    async findUserByEmail(email) {
        const result = await query(
            'SELECT * FROM users WHERE email = $1',
            [email.toLowerCase()]
        );
        return result.rows[0];
    },

    async findUserById(id) {
        const result = await query(
            'SELECT * FROM users WHERE id = $1',
            [id]
        );
        return result.rows[0];
    },

    async createUser(userData) {
        const {
            email,
            password_hash,
            first_name,
            last_name,
            role = 'user',
            status = 'pending',
            email_verification_token
        } = userData;

        const result = await query(`
            INSERT INTO users (
                email, password_hash, first_name, last_name, 
                role, status, email_verification_token
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING *
        `, [email.toLowerCase(), password_hash, first_name, last_name, role, status, email_verification_token]);
        
        return result.rows[0];
    },

    async updateUser(id, updates) {
        const fields = [];
        const values = [];
        let paramCount = 1;

        for (const [key, value] of Object.entries(updates)) {
            if (value !== undefined) {
                fields.push(`${key} = $${paramCount}`);
                values.push(value);
                paramCount++;
            }
        }

        if (fields.length === 0) {
            return await this.findUserById(id);
        }

        values.push(id);
        const result = await query(`
            UPDATE users 
            SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
            WHERE id = $${paramCount}
            RETURNING *
        `, values);
        
        return result.rows[0];
    },

    // Projects (Tools)
    async findProjectsByUser(userId, limit = 50, offset = 0) {
        const result = await query(`
            SELECT p.*, 
                   COUNT(DISTINCT pf.id) as field_count,
                   COUNT(DISTINCT d.id) as deployment_count
            FROM projects p
            LEFT JOIN project_fields pf ON pf.project_id = p.id
            LEFT JOIN deployments d ON d.project_id = p.id
            WHERE p.user_id = $1
            GROUP BY p.id
            ORDER BY p.created_at DESC
            LIMIT $2 OFFSET $3
        `, [userId, limit, offset]);
        
        return result.rows;
    },

    async findProjectById(id, userId = null) {
        let queryText = `
            SELECT p.*, 
                   u.email as owner_email,
                   u.first_name as owner_first_name,
                   u.last_name as owner_last_name
            FROM projects p
            JOIN users u ON u.id = p.user_id
            WHERE p.id = $1
        `;
        
        const params = [id];
        
        if (userId) {
            queryText += ' AND p.user_id = $2';
            params.push(userId);
        }
        
        const result = await query(queryText, params);
        return result.rows[0];
    },

    async createProject(projectData) {
        const {
            user_id,
            client_id,
            name,
            slug,
            description,
            prompt_system,
            prompt_template,
            settings = {},
            metadata = {},
            category,
            tags = []
        } = projectData;

        const result = await query(`
            INSERT INTO projects (
                user_id, client_id, name, slug, description,
                prompt_system, prompt_template, settings, metadata,
                category, tags
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            RETURNING *
        `, [user_id, client_id, name, slug, description, prompt_system, 
            prompt_template, settings, metadata, category, tags]);
        
        return result.rows[0];
    },

    // Subscriptions
    async findActiveSubscription(userId) {
        const result = await query(`
            SELECT s.*, sp.* 
            FROM subscriptions s
            JOIN subscription_plans sp ON sp.id = s.plan_id
            WHERE s.user_id = $1 
            AND s.status IN ('active', 'trialing')
            ORDER BY s.created_at DESC
            LIMIT 1
        `, [userId]);
        
        return result.rows[0];
    },

    // Analytics
    async trackEvent(eventData) {
        const {
            user_id,
            project_id,
            session_id,
            event_type,
            event_category,
            event_action,
            event_label,
            event_value,
            metadata = {}
        } = eventData;

        const result = await query(`
            INSERT INTO analytics_events (
                user_id, project_id, session_id, event_type,
                event_category, event_action, event_label, event_value,
                metadata
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING id
        `, [user_id, project_id, session_id, event_type, event_category,
            event_action, event_label, event_value, metadata]);
        
        return result.rows[0];
    },

    async getDashboardStats(userId, role) {
        const isAdmin = ['admin', 'superadmin'].includes(role);
        
        // Get user count
        const userCount = isAdmin ? 
            await query('SELECT COUNT(*) FROM users') :
            await query('SELECT COUNT(*) FROM users WHERE id = $1', [userId]);
        
        // Get project count
        const projectCount = isAdmin ?
            await query('SELECT COUNT(*) FROM projects') :
            await query('SELECT COUNT(*) FROM projects WHERE user_id = $1', [userId]);
        
        // Get deployment count
        const deploymentCount = isAdmin ?
            await query('SELECT COUNT(*) FROM deployments WHERE status = $1', ['active']) :
            await query(`
                SELECT COUNT(*) FROM deployments d
                JOIN projects p ON p.id = d.project_id
                WHERE p.user_id = $1 AND d.status = $2
            `, [userId, 'active']);
        
        // Get revenue (admins only)
        let revenue = { total: 0, monthly: 0 };
        if (isAdmin) {
            const revenueResult = await query(`
                SELECT 
                    SUM(amount) as total,
                    SUM(CASE 
                        WHEN created_at >= date_trunc('month', CURRENT_DATE) 
                        THEN amount ELSE 0 
                    END) as monthly
                FROM invoices 
                WHERE status = 'succeeded'
            `);
            revenue = revenueResult.rows[0] || revenue;
        }
        
        // Get recent activity
        const activityQuery = isAdmin ?
            `SELECT ae.*, u.email, p.name as project_name 
             FROM analytics_events ae
             LEFT JOIN users u ON u.id = ae.user_id
             LEFT JOIN projects p ON p.id = ae.project_id
             ORDER BY ae.created_at DESC 
             LIMIT 10` :
            `SELECT ae.*, p.name as project_name 
             FROM analytics_events ae
             LEFT JOIN projects p ON p.id = ae.project_id
             WHERE ae.user_id = $1
             ORDER BY ae.created_at DESC 
             LIMIT 10`;
        
        const activity = await query(activityQuery, isAdmin ? [] : [userId]);
        
        return {
            users: parseInt(userCount.rows[0].count),
            projects: parseInt(projectCount.rows[0].count),
            deployments: parseInt(deploymentCount.rows[0].count),
            revenue: {
                total: parseFloat(revenue.total || 0),
                monthly: parseFloat(revenue.monthly || 0)
            },
            recentActivity: activity.rows
        };
    },

    // System settings
    async getSetting(key) {
        const result = await query(
            'SELECT value, type FROM system_settings WHERE key = $1',
            [key]
        );
        
        if (result.rows.length === 0) return null;
        
        const { value, type } = result.rows[0];
        
        // Parse value based on type
        switch (type) {
            case 'integer':
                return parseInt(value);
            case 'boolean':
                return value === 'true';
            case 'json':
                return JSON.parse(value);
            default:
                return value;
        }
    },

    async setSetting(key, value, type = 'string') {
        // Convert value to string for storage
        const stringValue = type === 'json' ? JSON.stringify(value) : String(value);
        
        const result = await query(`
            INSERT INTO system_settings (key, value, type)
            VALUES ($1, $2, $3)
            ON CONFLICT (key)
            DO UPDATE SET value = $2, type = $3, updated_at = CURRENT_TIMESTAMP
            RETURNING *
        `, [key, stringValue, type]);
        
        return result.rows[0];
    },

    async getAllSettings(isPublic = null) {
        let queryText = 'SELECT * FROM system_settings';
        const params = [];
        
        if (isPublic !== null) {
            queryText += ' WHERE is_public = $1';
            params.push(isPublic);
        }
        
        queryText += ' ORDER BY category, key';
        
        const result = await query(queryText, params);
        
        // Parse values based on type
        return result.rows.map(setting => ({
            ...setting,
            value: this.parseSettingValue(setting.value, setting.type)
        }));
    },

    parseSettingValue(value, type) {
        switch (type) {
            case 'integer':
                return parseInt(value);
            case 'boolean':
                return value === 'true';
            case 'json':
                return JSON.parse(value);
            default:
                return value;
        }
    }
};

module.exports = {
    pool,
    query,
    transaction,
    getClient,
    initializeDatabase,
    db
};
