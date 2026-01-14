-- =====================================================
-- NESTED TOOL DEPLOYMENTS (SUB-TOOLS) SCHEMA
-- Migration: 044_nested_tool_deployments.sql
-- Description: Schema for second-tier tool deployments
-- Version: 1.0.0
-- Date: 2026-01-05
-- =====================================================

-- ======================
-- PE25 SUB DEPLOYMENTS
-- Core table for sub-tool instances
-- ======================
CREATE TABLE IF NOT EXISTS pe25_sub_deployments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Parent relationship
    parent_project_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,
    parent_deployment_id INTEGER NOT NULL REFERENCES pe25_deployments(id) ON DELETE CASCADE,

    -- Creator (must be registered PM user)
    creator_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Sub-tool identification
    slug VARCHAR(100) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,

    -- Configuration
    config JSONB DEFAULT '{}',
    -- Structure: {
    --   theme: { primaryColor, backgroundColor, ... },
    --   branding: { logo, title, ... },
    --   customizations: { ... tool-specific settings ... }
    -- }

    -- Initial data (provided during creation)
    initial_data JSONB DEFAULT '{}',

    -- Visibility & Access
    visibility VARCHAR(20) DEFAULT 'private',  -- private, unlisted, public
    access_password_hash VARCHAR(255),         -- Optional password protection
    allowed_users JSONB DEFAULT '[]',          -- List of user IDs with access

    -- Sharing settings
    is_shareable BOOLEAN DEFAULT true,
    share_token VARCHAR(100),                  -- For unlisted sharing

    -- Feature flags (inherited or overridden from parent)
    features JSONB DEFAULT '{}',
    -- Structure: {
    --   enableDataStorage: true,
    --   enableFileUploads: false,
    --   enableExport: true,
    --   maxDataRows: 1000
    -- }

    -- Usage metrics
    view_count INTEGER DEFAULT 0,
    last_accessed_at TIMESTAMP,

    -- Quotas
    storage_used_bytes BIGINT DEFAULT 0,
    storage_limit_bytes BIGINT DEFAULT 104857600, -- 100MB default
    data_rows_count INTEGER DEFAULT 0,
    data_rows_limit INTEGER DEFAULT 10000,

    -- Status
    status VARCHAR(30) DEFAULT 'active', -- active, suspended, archived, deleted
    suspended_reason TEXT,

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    -- Unique slug per parent tool
    CONSTRAINT unique_sub_deployment_slug UNIQUE(parent_deployment_id, slug)
);

-- ======================
-- SUB-TOOL DATA TABLES REGISTRY
-- Tracks custom tables created by sub-tools
-- ======================
CREATE TABLE IF NOT EXISTS sub_tool_data_tables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    sub_deployment_id UUID NOT NULL REFERENCES pe25_sub_deployments(id) ON DELETE CASCADE,
    creator_user_id UUID REFERENCES users(id),

    -- Table definition
    table_name VARCHAR(150) NOT NULL,       -- Physical table name
    logical_name VARCHAR(100) NOT NULL,     -- Logical name for API
    description TEXT,

    -- Schema
    schema_definition JSONB NOT NULL,
    -- Structure: {
    --   properties: { fieldName: { type, required, default, ... } },
    --   required: ['field1'],
    --   indexes: [{ columns: [], unique: false }]
    -- }

    indexes JSONB DEFAULT '[]',

    -- Scope determines who can access data
    scope VARCHAR(30) DEFAULT 'sub_tool',   -- sub_tool, creator_only, per_visitor

    -- Stats
    row_count INTEGER DEFAULT 0,

    -- Retention policy
    retention_days INTEGER,                  -- NULL = keep forever

    -- Status
    status VARCHAR(30) DEFAULT 'active',

    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    CONSTRAINT unique_sub_tool_table UNIQUE(sub_deployment_id, logical_name)
);

-- ======================
-- SUB-TOOL DOCUMENTS
-- Document/file storage for sub-tools
-- ======================
CREATE TABLE IF NOT EXISTS sub_tool_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    sub_deployment_id UUID NOT NULL REFERENCES pe25_sub_deployments(id) ON DELETE CASCADE,
    creator_user_id UUID REFERENCES users(id),

    -- Collection for organization
    collection_name VARCHAR(100) NOT NULL,
    document_key VARCHAR(255),              -- Optional unique key within collection

    -- Document data
    data JSONB NOT NULL,

    -- File attachment (if any)
    file_path VARCHAR(500),
    file_size_bytes BIGINT,
    file_mime_type VARCHAR(100),

    -- Access control
    visibility VARCHAR(20) DEFAULT 'sub_tool', -- sub_tool, creator_only, public

    -- Metadata
    tags JSONB DEFAULT '[]',
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP,

    CONSTRAINT unique_sub_tool_doc_key UNIQUE(sub_deployment_id, collection_name, document_key)
);

-- ======================
-- SUB-TOOL VISITOR SESSIONS
-- Track visitors and their session data
-- ======================
CREATE TABLE IF NOT EXISTS sub_tool_visitor_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    sub_deployment_id UUID NOT NULL REFERENCES pe25_sub_deployments(id) ON DELETE CASCADE,

    -- Visitor identification
    visitor_token VARCHAR(100) NOT NULL,     -- Anonymous visitor token (cookie)
    user_id UUID REFERENCES users(id),       -- PM user if logged in

    -- Session data
    session_data JSONB DEFAULT '{}',

    -- Access info
    ip_address INET,
    user_agent TEXT,

    -- Timestamps
    first_visit_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_visit_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE,

    CONSTRAINT unique_visitor_session UNIQUE(sub_deployment_id, visitor_token)
);

-- ======================
-- SUB-TOOL ACCESS LOG
-- Audit trail for sub-tool access
-- ======================
CREATE TABLE IF NOT EXISTS sub_tool_access_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    sub_deployment_id UUID NOT NULL REFERENCES pe25_sub_deployments(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id),
    visitor_token VARCHAR(100),

    -- Action
    action VARCHAR(50) NOT NULL,             -- view, execute, data_read, data_write, export

    -- Details
    details JSONB DEFAULT '{}',

    -- Request info
    ip_address INET,
    user_agent TEXT,

    -- Timestamp
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ======================
-- SUB-TOOL CAPABILITIES
-- Capabilities granted to specific sub-tools
-- ======================
CREATE TABLE IF NOT EXISTS sub_tool_capabilities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    sub_deployment_id UUID NOT NULL REFERENCES pe25_sub_deployments(id) ON DELETE CASCADE,
    capability_key VARCHAR(100) NOT NULL,

    -- Inherited from parent or specifically granted
    inheritance_type VARCHAR(20) DEFAULT 'inherited', -- inherited, granted, denied

    -- Custom configuration for this sub-tool
    custom_config JSONB DEFAULT '{}',

    -- Rate limits specific to this sub-tool
    rate_limit_override VARCHAR(50),

    -- Usage tracking
    usage_count INTEGER DEFAULT 0,
    last_used_at TIMESTAMP,

    -- Status
    status VARCHAR(30) DEFAULT 'active',

    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    CONSTRAINT unique_sub_tool_capability UNIQUE(sub_deployment_id, capability_key)
);

-- ======================
-- SUB-TOOL USAGE TRACKING
-- Track capability usage per sub-tool
-- ======================
CREATE TABLE IF NOT EXISTS sub_tool_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    sub_deployment_id UUID NOT NULL REFERENCES pe25_sub_deployments(id) ON DELETE CASCADE,
    capability_key VARCHAR(100),

    -- Usage period
    period_start TIMESTAMP NOT NULL,
    period_type VARCHAR(20) NOT NULL,        -- hourly, daily, monthly

    -- Counts
    request_count INTEGER DEFAULT 0,
    data_reads INTEGER DEFAULT 0,
    data_writes INTEGER DEFAULT 0,
    storage_delta_bytes BIGINT DEFAULT 0,

    -- Metadata
    last_request_at TIMESTAMP,

    CONSTRAINT unique_sub_tool_usage UNIQUE(sub_deployment_id, capability_key, period_start, period_type)
);

-- ======================
-- PARENT TOOL SUB-DEPLOYMENT SETTINGS
-- Configuration for parent tools enabling sub-deployments
-- ======================
CREATE TABLE IF NOT EXISTS parent_tool_subtool_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Reference to parent project
    project_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE UNIQUE,

    -- Enable/disable sub-deployments
    subtool_enabled BOOLEAN DEFAULT false,

    -- Creation permissions
    creation_mode VARCHAR(30) DEFAULT 'registered', -- registered, invited, admin_only
    invited_users JSONB DEFAULT '[]',                -- List of user emails/IDs

    -- Default settings for new sub-tools
    default_visibility VARCHAR(20) DEFAULT 'private',
    default_features JSONB DEFAULT '{
        "enableDataStorage": true,
        "enableFileUploads": false,
        "enableExport": true,
        "maxDataRows": 1000
    }',

    -- Quotas per sub-tool
    max_sub_tools_per_user INTEGER DEFAULT 5,
    default_storage_limit_bytes BIGINT DEFAULT 104857600, -- 100MB
    default_data_rows_limit INTEGER DEFAULT 10000,

    -- Total limits for this parent tool
    max_total_sub_tools INTEGER DEFAULT 1000,
    total_storage_limit_bytes BIGINT DEFAULT 10737418240, -- 10GB

    -- Customization schema (what users can customize)
    customization_schema JSONB DEFAULT '{}',
    -- Structure: {
    --   allowedFields: ['theme.primaryColor', 'branding.title'],
    --   requiredFields: ['name'],
    --   customFields: [{ name, type, label, options, default }]
    -- }

    -- Sub-tool template/schema
    sub_tool_schema JSONB DEFAULT '{}',
    -- Structure: {
    --   tables: [{ name, schema, autoCreate: true }],
    --   documents: [{ collection, schema }],
    --   capabilities: ['db.query.read', 'db.query.write']
    -- }

    -- Monetization for sub-tools
    monetization_enabled BOOLEAN DEFAULT false,
    monetization_config JSONB DEFAULT '{}',
    -- Structure: {
    --   model: 'free' | 'freemium' | 'premium',
    --   free_limit: 3,
    --   price_per_subtool: 0,
    --   features_by_tier: { free: [...], premium: [...] }
    -- }

    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ======================
-- INDEXES FOR PERFORMANCE
-- ======================

-- Sub-deployments
CREATE INDEX IF NOT EXISTS idx_sub_deployments_parent ON pe25_sub_deployments(parent_deployment_id);
CREATE INDEX IF NOT EXISTS idx_sub_deployments_creator ON pe25_sub_deployments(creator_user_id);
CREATE INDEX IF NOT EXISTS idx_sub_deployments_slug ON pe25_sub_deployments(parent_deployment_id, slug);
CREATE INDEX IF NOT EXISTS idx_sub_deployments_status ON pe25_sub_deployments(status);
CREATE INDEX IF NOT EXISTS idx_sub_deployments_visibility ON pe25_sub_deployments(visibility);
CREATE INDEX IF NOT EXISTS idx_sub_deployments_created ON pe25_sub_deployments(created_at DESC);

-- Sub-tool data tables
CREATE INDEX IF NOT EXISTS idx_sub_tool_tables_deployment ON sub_tool_data_tables(sub_deployment_id);
CREATE INDEX IF NOT EXISTS idx_sub_tool_tables_name ON sub_tool_data_tables(table_name);

-- Sub-tool documents
CREATE INDEX IF NOT EXISTS idx_sub_tool_docs_deployment ON sub_tool_documents(sub_deployment_id);
CREATE INDEX IF NOT EXISTS idx_sub_tool_docs_collection ON sub_tool_documents(sub_deployment_id, collection_name);
CREATE INDEX IF NOT EXISTS idx_sub_tool_docs_key ON sub_tool_documents(sub_deployment_id, document_key);

-- Visitor sessions
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_deployment ON sub_tool_visitor_sessions(sub_deployment_id);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_token ON sub_tool_visitor_sessions(visitor_token);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_user ON sub_tool_visitor_sessions(user_id);

-- Access log
CREATE INDEX IF NOT EXISTS idx_sub_tool_access_deployment ON sub_tool_access_log(sub_deployment_id);
CREATE INDEX IF NOT EXISTS idx_sub_tool_access_created ON sub_tool_access_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sub_tool_access_user ON sub_tool_access_log(user_id);

-- Capabilities
CREATE INDEX IF NOT EXISTS idx_sub_tool_caps_deployment ON sub_tool_capabilities(sub_deployment_id);

-- Usage
CREATE INDEX IF NOT EXISTS idx_sub_tool_usage_lookup ON sub_tool_usage(sub_deployment_id, period_start);

-- ======================
-- TRIGGERS
-- ======================

-- Update timestamp trigger
CREATE OR REPLACE FUNCTION update_sub_tool_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS sub_deployments_updated_at ON pe25_sub_deployments;
CREATE TRIGGER sub_deployments_updated_at
    BEFORE UPDATE ON pe25_sub_deployments
    FOR EACH ROW EXECUTE FUNCTION update_sub_tool_updated_at();

DROP TRIGGER IF EXISTS sub_tool_docs_updated_at ON sub_tool_documents;
CREATE TRIGGER sub_tool_docs_updated_at
    BEFORE UPDATE ON sub_tool_documents
    FOR EACH ROW EXECUTE FUNCTION update_sub_tool_updated_at();

DROP TRIGGER IF EXISTS parent_subtool_settings_updated_at ON parent_tool_subtool_settings;
CREATE TRIGGER parent_subtool_settings_updated_at
    BEFORE UPDATE ON parent_tool_subtool_settings
    FOR EACH ROW EXECUTE FUNCTION update_sub_tool_updated_at();

-- ======================
-- HELPER FUNCTIONS
-- ======================

-- Generate unique slug for sub-deployment
CREATE OR REPLACE FUNCTION generate_sub_tool_slug(
    p_parent_deployment_id INTEGER,
    p_base_name VARCHAR
) RETURNS VARCHAR AS $$
DECLARE
    v_slug VARCHAR(100);
    v_counter INTEGER := 0;
    v_base_slug VARCHAR(100);
BEGIN
    -- Create base slug from name
    v_base_slug := lower(regexp_replace(
        regexp_replace(p_base_name, '[^a-zA-Z0-9\s-]', '', 'g'),
        '\s+', '-', 'g'
    ));
    v_base_slug := substring(v_base_slug, 1, 80);

    -- Remove leading/trailing hyphens
    v_base_slug := trim(both '-' from v_base_slug);

    -- Ensure not empty
    IF v_base_slug = '' OR v_base_slug IS NULL THEN
        v_base_slug := 'subtool';
    END IF;

    v_slug := v_base_slug;

    -- Check for uniqueness and add counter if needed
    WHILE EXISTS (
        SELECT 1 FROM pe25_sub_deployments
        WHERE parent_deployment_id = p_parent_deployment_id AND slug = v_slug
    ) LOOP
        v_counter := v_counter + 1;
        v_slug := v_base_slug || '-' || v_counter;
    END LOOP;

    RETURN v_slug;
END;
$$ LANGUAGE plpgsql;

-- Get physical table name for sub-tool
CREATE OR REPLACE FUNCTION get_sub_tool_table_name(
    p_sub_deployment_id UUID,
    p_logical_name VARCHAR
) RETURNS VARCHAR AS $$
DECLARE
    v_table_name VARCHAR;
BEGIN
    SELECT table_name INTO v_table_name
    FROM sub_tool_data_tables
    WHERE sub_deployment_id = p_sub_deployment_id
      AND logical_name = p_logical_name
      AND status = 'active';

    RETURN v_table_name;
END;
$$ LANGUAGE plpgsql;

-- Check if user has access to sub-tool
CREATE OR REPLACE FUNCTION check_sub_tool_access(
    p_sub_deployment_id UUID,
    p_user_id UUID DEFAULT NULL,
    p_visitor_token VARCHAR DEFAULT NULL
) RETURNS BOOLEAN AS $$
DECLARE
    v_sub_tool RECORD;
BEGIN
    SELECT visibility, creator_user_id, allowed_users
    INTO v_sub_tool
    FROM pe25_sub_deployments
    WHERE id = p_sub_deployment_id AND status = 'active';

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    -- Public sub-tools are accessible to everyone
    IF v_sub_tool.visibility = 'public' THEN
        RETURN TRUE;
    END IF;

    -- Creator always has access
    IF p_user_id IS NOT NULL AND v_sub_tool.creator_user_id = p_user_id THEN
        RETURN TRUE;
    END IF;

    -- Check allowed users list (JSONB contains check)
    IF p_user_id IS NOT NULL AND v_sub_tool.allowed_users @> to_jsonb(p_user_id::TEXT) THEN
        RETURN TRUE;
    END IF;

    -- Unlisted requires valid visitor token or user
    IF v_sub_tool.visibility = 'unlisted' THEN
        RETURN p_visitor_token IS NOT NULL OR p_user_id IS NOT NULL;
    END IF;

    -- Private requires explicit access
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- Update storage usage for sub-tool
CREATE OR REPLACE FUNCTION update_sub_tool_storage(
    p_sub_deployment_id UUID,
    p_bytes_delta BIGINT
) RETURNS VOID AS $$
BEGIN
    UPDATE pe25_sub_deployments
    SET storage_used_bytes = storage_used_bytes + p_bytes_delta
    WHERE id = p_sub_deployment_id;
END;
$$ LANGUAGE plpgsql;

-- Update row count for sub-tool
CREATE OR REPLACE FUNCTION update_sub_tool_row_count(
    p_sub_deployment_id UUID,
    p_rows_delta INTEGER
) RETURNS VOID AS $$
BEGIN
    UPDATE pe25_sub_deployments
    SET data_rows_count = data_rows_count + p_rows_delta
    WHERE id = p_sub_deployment_id;
END;
$$ LANGUAGE plpgsql;

-- ======================
-- ADD SUBTOOL CAPABILITY CATEGORY
-- ======================
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('subtool', 'Sub-Tool Management', 'Create and manage nested tool deployments', 'layers', 18)
ON CONFLICT (key) DO NOTHING;

-- ======================
-- ADD SUBTOOL CAPABILITIES
-- ======================
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
-- Sub-tool creation & management
(
    'subtool.create',
    'subtool',
    'Create Sub-Deployment',
    'Create a new sub-tool deployment under this parent tool',
    'medium',
    true,
    '10/hour',
    'free',
    'internal',
    '{"requires_auth": true}'
),
(
    'subtool.configure',
    'subtool',
    'Configure Sub-Deployment',
    'Update settings and configuration of a sub-tool',
    'low',
    true,
    '100/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.delete',
    'subtool',
    'Delete Sub-Deployment',
    'Permanently delete a sub-tool and all its data',
    'medium',
    true,
    '5/hour',
    'free',
    'internal',
    '{"requires_confirm": true}'
),
(
    'subtool.list',
    'subtool',
    'List Sub-Deployments',
    'List all sub-tools created by a user',
    'low',
    true,
    '100/hour',
    'free',
    'internal',
    '{}'
),
-- Sub-tool database operations
(
    'subtool.db.create',
    'subtool',
    'Create Sub-Tool Table',
    'Create a database table for sub-tool data storage',
    'medium',
    true,
    '5/hour',
    'free',
    'internal',
    '{"max_tables": 5}'
),
(
    'subtool.db.read',
    'subtool',
    'Read Sub-Tool Data',
    'Query data from sub-tool tables',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.db.write',
    'subtool',
    'Write Sub-Tool Data',
    'Insert, update, or delete data in sub-tool tables',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.db.aggregate',
    'subtool',
    'Aggregate Sub-Tool Data',
    'Run aggregate queries on sub-tool data',
    'low',
    true,
    '100/hour',
    'free',
    'internal',
    '{}'
),
-- Sub-tool document/file storage
(
    'subtool.storage.write',
    'subtool',
    'Store Sub-Tool Document',
    'Store documents or files for a sub-tool',
    'low',
    true,
    '200/hour',
    'free',
    'internal',
    '{"max_size_mb": 10}'
),
(
    'subtool.storage.read',
    'subtool',
    'Read Sub-Tool Document',
    'Retrieve documents from sub-tool storage',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.storage.delete',
    'subtool',
    'Delete Sub-Tool Document',
    'Remove documents from sub-tool storage',
    'low',
    true,
    '100/hour',
    'free',
    'internal',
    '{}'
),
-- Sub-tool visitor/session management
(
    'subtool.session.create',
    'subtool',
    'Create Visitor Session',
    'Create a session for tracking sub-tool visitors',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.session.get',
    'subtool',
    'Get Visitor Session',
    'Retrieve session data for a visitor',
    'low',
    true,
    '5000/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.session.update',
    'subtool',
    'Update Visitor Session',
    'Update session data for a visitor',
    'low',
    true,
    '2000/hour',
    'free',
    'internal',
    '{}'
),
-- Sub-tool sharing
(
    'subtool.share.generate',
    'subtool',
    'Generate Share Link',
    'Generate a shareable link for a sub-tool',
    'low',
    true,
    '50/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.share.revoke',
    'subtool',
    'Revoke Share Access',
    'Revoke sharing access for a sub-tool',
    'low',
    true,
    '50/hour',
    'free',
    'internal',
    '{}'
),
-- Sub-tool export
(
    'subtool.export.data',
    'subtool',
    'Export Sub-Tool Data',
    'Export all data from a sub-tool as JSON or CSV',
    'low',
    true,
    '10/hour',
    'free',
    'internal',
    '{}'
)
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level,
    default_rate_limit = EXCLUDED.default_rate_limit;

-- ======================
-- LOG MIGRATION
-- ======================
INSERT INTO system_settings (key, value, type, description)
VALUES ('migration_044_nested_tool_deployments', 'completed', 'string', 'Nested tool deployments schema created')
ON CONFLICT (key) DO UPDATE SET value = 'completed', updated_at = NOW();

-- ======================
-- COMPLETION MESSAGE
-- ======================
DO $$
BEGIN
    RAISE NOTICE 'Nested Tool Deployments Schema Created Successfully!';
    RAISE NOTICE 'Tables: pe25_sub_deployments, sub_tool_data_tables, sub_tool_documents,';
    RAISE NOTICE '        sub_tool_visitor_sessions, sub_tool_access_log, sub_tool_capabilities,';
    RAISE NOTICE '        sub_tool_usage, parent_tool_subtool_settings';
    RAISE NOTICE '';
    RAISE NOTICE 'New capability category: subtool (18 capabilities added)';
    RAISE NOTICE '';
    RAISE NOTICE 'Helper functions: generate_sub_tool_slug, get_sub_tool_table_name,';
    RAISE NOTICE '                  check_sub_tool_access, update_sub_tool_storage,';
    RAISE NOTICE '                  update_sub_tool_row_count';
END $$;
