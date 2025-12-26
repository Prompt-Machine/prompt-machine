-- =====================================================
-- CAPABILITY SYSTEM TABLES
-- Migration: 029_capability_system.sql
-- Description: Complete capability system for PE 2.5 AI
-- =====================================================

-- Capability categories for organization
CREATE TABLE IF NOT EXISTS capability_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    icon VARCHAR(50),
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Master list of available capabilities
CREATE TABLE IF NOT EXISTS capabilities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Capability identification
    capability_key VARCHAR(100) UNIQUE NOT NULL,
    category_key VARCHAR(50) NOT NULL REFERENCES capability_categories(key),
    name VARCHAR(100) NOT NULL,
    description TEXT,

    -- Risk and approval settings
    risk_level VARCHAR(20) NOT NULL DEFAULT 'low',
    auto_approve BOOLEAN DEFAULT true,
    requires_conditions JSONB DEFAULT '[]',

    -- Configuration
    default_rate_limit VARCHAR(50),
    credits_per_call INTEGER DEFAULT 0,
    config_schema JSONB,

    -- Implementation
    handler_type VARCHAR(50) NOT NULL DEFAULT 'internal',
    handler_config JSONB,
    endpoint_template VARCHAR(255),

    -- Tier requirements
    min_tier VARCHAR(30) DEFAULT 'free',

    -- Status
    is_active BOOLEAN DEFAULT true,
    is_beta BOOLEAN DEFAULT false,

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Tool capability grants (what capabilities each tool has)
CREATE TABLE IF NOT EXISTS tool_capabilities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    tool_id UUID NOT NULL,
    capability_id UUID REFERENCES capabilities(id),
    capability_key VARCHAR(100) NOT NULL,

    -- Approval info
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    approval_type VARCHAR(20),
    approved_by UUID REFERENCES users(id),
    approved_at TIMESTAMP,

    -- Conditions
    conditions_required JSONB DEFAULT '[]',
    conditions_met JSONB DEFAULT '[]',

    -- Configuration
    custom_config JSONB,
    rate_limit_override VARCHAR(50),

    -- Usage tracking
    usage_count INTEGER DEFAULT 0,
    last_used_at TIMESTAMP,

    -- Metadata
    requested_at TIMESTAMP DEFAULT NOW(),
    justification TEXT,

    UNIQUE(tool_id, capability_key)
);

-- Capability requests (pending and historical)
CREATE TABLE IF NOT EXISTS capability_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id VARCHAR(50) UNIQUE NOT NULL,

    -- Context
    user_id UUID NOT NULL REFERENCES users(id),
    tool_id UUID NOT NULL,
    tool_name VARCHAR(255),
    conversation_id VARCHAR(100),

    -- Request data
    request_payload JSONB NOT NULL,
    capabilities_requested JSONB NOT NULL,

    -- Status
    status VARCHAR(30) NOT NULL DEFAULT 'pending',

    -- Response
    response_payload JSONB,
    capabilities_approved JSONB,
    capabilities_denied JSONB,

    -- Processing
    processed_by VARCHAR(50),
    processed_at TIMESTAMP,
    processing_notes TEXT,

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW()
);

-- Tool-specific API endpoints created dynamically
CREATE TABLE IF NOT EXISTS tool_endpoints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    tool_id UUID NOT NULL,
    capability_id UUID REFERENCES capabilities(id),

    -- Endpoint definition
    method VARCHAR(10) NOT NULL,
    path VARCHAR(255) NOT NULL,
    description TEXT,

    -- Schemas
    input_schema JSONB,
    output_schema JSONB,

    -- Security
    auth_required BOOLEAN DEFAULT true,
    rate_limit VARCHAR(50),

    -- Implementation
    handler_type VARCHAR(50) DEFAULT 'capability',
    handler_config JSONB,

    -- Status
    is_active BOOLEAN DEFAULT true,

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),

    UNIQUE(tool_id, method, path)
);

-- Tool-specific data tables (schema registry)
CREATE TABLE IF NOT EXISTS tool_data_tables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    tool_id UUID NOT NULL,
    user_id UUID REFERENCES users(id),

    -- Table definition
    table_name VARCHAR(100) NOT NULL,
    logical_name VARCHAR(100) NOT NULL,
    description TEXT,

    -- Schema
    schema_definition JSONB NOT NULL,
    indexes JSONB,

    -- Scope
    scope VARCHAR(30) DEFAULT 'user',

    -- Retention
    retention_days INTEGER,
    max_rows_per_user INTEGER,

    -- Status
    status VARCHAR(30) DEFAULT 'active',

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),

    UNIQUE(tool_id, logical_name)
);

-- Domain verifications for SMTP and email capabilities
CREATE TABLE IF NOT EXISTS domain_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    user_id UUID NOT NULL REFERENCES users(id),
    tool_id UUID,

    -- Domain info
    domain VARCHAR(255) NOT NULL,
    verification_token VARCHAR(100) NOT NULL,

    -- Status
    status VARCHAR(30) DEFAULT 'pending',
    verified_at TIMESTAMP,
    expires_at TIMESTAMP,

    -- Verification details
    verification_method VARCHAR(50) DEFAULT 'dns_txt',
    last_check_at TIMESTAMP,
    check_count INTEGER DEFAULT 0,

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),

    UNIQUE(user_id, domain)
);

-- Usage tracking for rate limiting and billing
CREATE TABLE IF NOT EXISTS capability_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    user_id UUID NOT NULL REFERENCES users(id),
    tool_id UUID NOT NULL,
    capability_key VARCHAR(100) NOT NULL,

    -- Usage period
    period_start TIMESTAMP NOT NULL,
    period_type VARCHAR(20) NOT NULL,

    -- Counts
    request_count INTEGER DEFAULT 0,
    credits_used INTEGER DEFAULT 0,

    -- Status
    limit_exceeded BOOLEAN DEFAULT false,

    -- Metadata
    last_request_at TIMESTAMP,

    UNIQUE(user_id, tool_id, capability_key, period_start, period_type)
);

-- Audit log for all capability operations
CREATE TABLE IF NOT EXISTS capability_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Context
    user_id UUID REFERENCES users(id),
    tool_id UUID,
    capability_key VARCHAR(100),
    request_id VARCHAR(50),

    -- Action
    action VARCHAR(50) NOT NULL,

    -- Details
    details JSONB,
    ip_address INET,
    user_agent TEXT,

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW()
);

-- Tool document storage (for storage.user.documents capability)
CREATE TABLE IF NOT EXISTS tool_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    tool_id UUID NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id),
    collection_name VARCHAR(100) NOT NULL,

    -- Document data
    document_key VARCHAR(255),
    data JSONB NOT NULL,

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP,

    UNIQUE(tool_id, user_id, collection_name, document_key)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_capabilities_category ON capabilities(category_key);
CREATE INDEX IF NOT EXISTS idx_capabilities_risk ON capabilities(risk_level);
CREATE INDEX IF NOT EXISTS idx_capabilities_active ON capabilities(is_active);

CREATE INDEX IF NOT EXISTS idx_tool_capabilities_tool ON tool_capabilities(tool_id);
CREATE INDEX IF NOT EXISTS idx_tool_capabilities_status ON tool_capabilities(status);
CREATE INDEX IF NOT EXISTS idx_tool_capabilities_key ON tool_capabilities(capability_key);

CREATE INDEX IF NOT EXISTS idx_capability_requests_status ON capability_requests(status);
CREATE INDEX IF NOT EXISTS idx_capability_requests_user ON capability_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_capability_requests_tool ON capability_requests(tool_id);

CREATE INDEX IF NOT EXISTS idx_tool_endpoints_tool ON tool_endpoints(tool_id);
CREATE INDEX IF NOT EXISTS idx_tool_endpoints_path ON tool_endpoints(path);

CREATE INDEX IF NOT EXISTS idx_tool_data_tables_tool ON tool_data_tables(tool_id);

CREATE INDEX IF NOT EXISTS idx_domain_verifications_user ON domain_verifications(user_id);
CREATE INDEX IF NOT EXISTS idx_domain_verifications_domain ON domain_verifications(domain);
CREATE INDEX IF NOT EXISTS idx_domain_verifications_status ON domain_verifications(status);

CREATE INDEX IF NOT EXISTS idx_capability_usage_lookup ON capability_usage(user_id, tool_id, capability_key, period_start);

CREATE INDEX IF NOT EXISTS idx_capability_audit_created ON capability_audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_capability_audit_user ON capability_audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_capability_audit_tool ON capability_audit_log(tool_id);

CREATE INDEX IF NOT EXISTS idx_tool_documents_lookup ON tool_documents(tool_id, user_id, collection_name);
CREATE INDEX IF NOT EXISTS idx_tool_documents_key ON tool_documents(tool_id, user_id, document_key);

-- Insert capability categories
INSERT INTO capability_categories (key, name, description, icon, sort_order) VALUES
('storage', 'Data & Storage', 'Store and retrieve user data, files, and documents', 'database', 1),
('dns', 'DNS & Network', 'DNS lookups, network testing, and connectivity checks', 'globe', 2),
('smtp', 'Email & SMTP', 'SMTP testing, email validation, and sending', 'mail', 3),
('ai', 'AI & ML Services', 'Text generation, image processing, and AI analysis', 'cpu', 4),
('process', 'Data Processing', 'PDF generation, image manipulation, file conversion', 'cog', 5),
('comm', 'Communication', 'Webhooks, notifications, and messaging', 'message-circle', 6),
('schedule', 'Scheduling', 'Delayed tasks, cron jobs, and automation', 'clock', 7),
('user', 'User & Auth', 'User preferences, authentication, and profiles', 'user', 8),
('validate', 'Validation', 'Input validation, format checking, and verification', 'check-circle', 9),
('security', 'Security', 'Encryption, hashing, and security utilities', 'shield', 10),
('reputation', 'Reputation', 'IP/domain reputation, blacklist checking', 'award', 11),
('payment', 'Financial', 'Payments, subscriptions, and billing', 'credit-card', 12),
('integrate', 'Integrations', 'External service integrations and APIs', 'link', 13),
('realtime', 'Real-time', 'Live updates, presence, and collaboration', 'zap', 14),
('tool', 'Tool Ecosystem', 'Analytics, sharing, and cross-tool features', 'tool', 15),
('db', 'Database', 'Direct database operations for tools', 'server', 16),
('api', 'Custom API', 'Create custom API endpoints for tools', 'code', 17)
ON CONFLICT (key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    icon = EXCLUDED.icon,
    sort_order = EXCLUDED.sort_order;

-- Log migration
INSERT INTO system_settings (key, value, type, description)
VALUES ('migration_029_capability_system', 'completed', 'string', 'Capability system tables created')
ON CONFLICT (key) DO UPDATE SET value = 'completed', updated_at = NOW();
