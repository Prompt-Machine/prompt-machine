-- ========================================
-- Unified AI Settings System Migration
-- Version: 1.0.0
-- Date: 2025-11-15
-- Description: Comprehensive AI settings management system
--              Moving all AI configuration from .env to database
--              with super admin control panel
-- ========================================

-- ========================================
-- PART 1: AI PROVIDERS TABLE
-- Stores provider configurations and encrypted API keys
-- ========================================
CREATE TABLE IF NOT EXISTS ai_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_name VARCHAR(50) UNIQUE NOT NULL, -- 'anthropic', 'openai', 'google', etc.
    display_name VARCHAR(100) NOT NULL,

    -- Encrypted credentials
    api_key_encrypted TEXT, -- Encrypted API key
    api_key_iv VARCHAR(32), -- Initialization vector for decryption
    api_key_tag VARCHAR(32), -- Authentication tag for verification

    -- Provider configuration
    base_url TEXT, -- Custom API endpoint if needed
    is_enabled BOOLEAN DEFAULT true,
    is_primary BOOLEAN DEFAULT false, -- Primary provider for fallback chain
    priority_order INTEGER DEFAULT 999, -- Lower number = higher priority

    -- Rate limiting
    rate_limit_requests INTEGER, -- Requests per minute
    rate_limit_tokens INTEGER, -- Tokens per minute

    -- Provider-specific settings (JSON)
    settings JSONB DEFAULT '{}',
    -- Example: {
    --   "organization_id": "org-123",
    --   "project_id": "proj-456",
    --   "region": "us-east-1",
    --   "version": "v1"
    -- }

    -- Audit fields
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id),

    -- Metadata
    last_verified TIMESTAMP,
    verification_status VARCHAR(20) DEFAULT 'pending', -- 'verified', 'failed', 'pending'
    last_error TEXT,

    CONSTRAINT valid_provider_name CHECK (provider_name IN ('anthropic', 'openai', 'google', 'azure', 'cohere', 'huggingface', 'custom'))
);

-- ========================================
-- PART 2: AI MODELS TABLE
-- Catalog of available models per provider
-- ========================================
CREATE TABLE IF NOT EXISTS ai_models (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES ai_providers(id) ON DELETE CASCADE,

    model_name VARCHAR(200) NOT NULL, -- e.g., 'claude-3-opus-20240229'
    display_name VARCHAR(200) NOT NULL, -- e.g., 'Claude 3 Opus'
    model_tier VARCHAR(20) NOT NULL, -- 'fast', 'balanced', 'premium', 'ultra'

    -- Capabilities
    max_tokens INTEGER NOT NULL,
    max_context_window INTEGER,
    supports_vision BOOLEAN DEFAULT false,
    supports_function_calling BOOLEAN DEFAULT false,
    supports_streaming BOOLEAN DEFAULT true,

    -- Cost metrics (per 1K tokens)
    cost_per_1k_input DECIMAL(10, 6),
    cost_per_1k_output DECIMAL(10, 6),

    -- Performance metrics
    avg_latency_ms INTEGER, -- Average response time
    tokens_per_second DECIMAL(10, 2),
    quality_score DECIMAL(3, 2), -- 0.00 to 10.00

    -- Availability
    is_available BOOLEAN DEFAULT true,
    is_deprecated BOOLEAN DEFAULT false,
    deprecation_date TIMESTAMP,
    replacement_model VARCHAR(200),

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    last_tested TIMESTAMP,

    UNIQUE(provider_id, model_name),
    CONSTRAINT valid_model_tier CHECK (model_tier IN ('fast', 'balanced', 'premium', 'ultra'))
);

-- ========================================
-- PART 3: GLOBAL AI SETTINGS TABLE
-- System-wide default settings
-- ========================================
CREATE TABLE IF NOT EXISTS ai_global_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    setting_key VARCHAR(100) UNIQUE NOT NULL,
    setting_value TEXT,
    setting_type VARCHAR(20) NOT NULL, -- 'string', 'number', 'boolean', 'json'
    category VARCHAR(50) NOT NULL, -- 'general', 'optimization', 'fallback', 'cache', 'security'

    description TEXT,
    is_editable BOOLEAN DEFAULT true,
    requires_restart BOOLEAN DEFAULT false,

    -- Validation rules (JSON)
    validation_rules JSONB DEFAULT '{}',
    -- Example: {
    --   "min": 0,
    --   "max": 100,
    --   "pattern": "^[A-Z0-9]+$",
    --   "enum": ["option1", "option2"]
    -- }

    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    updated_by UUID REFERENCES users(id)
);

-- Insert default global settings
INSERT INTO ai_global_settings (setting_key, setting_value, setting_type, category, description) VALUES
    -- General Settings
    ('default_provider', 'anthropic', 'string', 'general', 'Default AI provider for the system'),
    ('default_model_tier', 'balanced', 'string', 'general', 'Default model tier (fast/balanced/premium)'),
    ('max_retries', '3', 'number', 'general', 'Maximum retry attempts on failure'),
    ('timeout_seconds', '30', 'number', 'general', 'Request timeout in seconds'),

    -- Optimization Settings
    ('auto_optimize_enabled', 'true', 'boolean', 'optimization', 'Enable automatic model optimization based on usage'),
    ('cost_optimization_enabled', 'true', 'boolean', 'optimization', 'Prioritize cost-effective models when possible'),
    ('speed_optimization_enabled', 'true', 'boolean', 'optimization', 'Optimize for response speed'),
    ('quality_threshold', '7.0', 'number', 'optimization', 'Minimum quality score (0-10) for model selection'),

    -- Fallback Settings
    ('fallback_enabled', 'true', 'boolean', 'fallback', 'Enable automatic fallback to alternative providers'),
    ('fallback_strategy', 'smart', 'string', 'fallback', 'Fallback strategy: smart, sequential, or none'),
    ('fallback_providers', '["anthropic", "openai", "google"]', 'json', 'fallback', 'Ordered list of fallback providers'),

    -- Cache Settings
    ('cache_enabled', 'true', 'boolean', 'cache', 'Enable response caching'),
    ('cache_ttl_seconds', '3600', 'number', 'cache', 'Cache time-to-live in seconds'),
    ('cache_max_size_mb', '100', 'number', 'cache', 'Maximum cache size in MB'),

    -- Security Settings
    ('audit_logging_enabled', 'true', 'boolean', 'security', 'Log all AI settings changes'),
    ('encrypt_api_keys', 'true', 'boolean', 'security', 'Encrypt API keys in database'),
    ('mask_api_keys_ui', 'true', 'boolean', 'security', 'Mask API keys in user interface')
ON CONFLICT (setting_key) DO NOTHING;

-- ========================================
-- PART 4: MODULE AI SETTINGS TABLE
-- Per-module AI configuration overrides
-- ========================================
CREATE TABLE IF NOT EXISTS ai_module_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module_name VARCHAR(100) UNIQUE NOT NULL, -- 'instavibe', 'pe2', 'prompt_generator', etc.
    display_name VARCHAR(200) NOT NULL,

    -- Override settings
    use_global_settings BOOLEAN DEFAULT true,
    preferred_provider_id UUID REFERENCES ai_providers(id),
    preferred_model VARCHAR(200),
    preferred_tier VARCHAR(20), -- 'fast', 'balanced', 'premium', 'ultra'

    -- Module-specific optimization
    optimize_for VARCHAR(20), -- 'speed', 'cost', 'quality', 'balanced'
    max_tokens_override INTEGER,
    temperature_override DECIMAL(2, 1),

    -- Custom settings (JSON)
    custom_settings JSONB DEFAULT '{}',
    -- Example: {
    --   "streaming": true,
    --   "format": "json",
    --   "system_prompt_override": "Custom system prompt",
    --   "response_format": {"type": "json_object"}
    -- }

    -- Usage tracking
    last_used TIMESTAMP,
    usage_count INTEGER DEFAULT 0,
    total_tokens_used BIGINT DEFAULT 0,
    total_cost DECIMAL(10, 4) DEFAULT 0,

    -- Metadata
    is_enabled BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    updated_by UUID REFERENCES users(id),

    CONSTRAINT valid_optimize_for CHECK (optimize_for IN ('speed', 'cost', 'quality', 'balanced')),
    CONSTRAINT valid_preferred_tier CHECK (preferred_tier IN ('fast', 'balanced', 'premium', 'ultra'))
);

-- Insert default module settings
INSERT INTO ai_module_settings (module_name, display_name, optimize_for, preferred_tier) VALUES
    ('instavibe', 'InstaVibe Social Media Generator', 'speed', 'fast'),
    ('pe2', 'Prompt Engineer 2.0', 'quality', 'premium'),
    ('prompt_generator', 'AI Prompt Generator', 'balanced', 'balanced'),
    ('content_writer', 'Content Writer', 'quality', 'premium'),
    ('code_assistant', 'Code Assistant', 'quality', 'premium'),
    ('image_generator', 'Image Generator', 'balanced', 'balanced'),
    ('chat_assistant', 'Chat Assistant', 'speed', 'fast'),
    ('summarizer', 'Text Summarizer', 'cost', 'fast'),
    ('translator', 'Language Translator', 'balanced', 'balanced'),
    ('analyzer', 'Content Analyzer', 'quality', 'premium')
ON CONFLICT (module_name) DO NOTHING;

-- ========================================
-- PART 5: AI USAGE TRACKING TABLE
-- Track usage for cost analysis and optimization
-- ========================================
CREATE TABLE IF NOT EXISTS ai_usage_tracking (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Reference fields
    user_id UUID REFERENCES users(id),
    module_name VARCHAR(100),
    provider_id UUID REFERENCES ai_providers(id),
    model_name VARCHAR(200),

    -- Request details
    request_id VARCHAR(100) UNIQUE,
    request_type VARCHAR(50), -- 'completion', 'chat', 'embedding', 'vision'

    -- Token counts
    tokens_input INTEGER,
    tokens_output INTEGER,
    tokens_total INTEGER,

    -- Cost calculation
    cost_input DECIMAL(10, 6),
    cost_output DECIMAL(10, 6),
    cost_total DECIMAL(10, 6),

    -- Performance metrics
    latency_ms INTEGER,
    was_cached BOOLEAN DEFAULT false,
    cache_hit_ratio DECIMAL(3, 2),

    -- Error tracking
    was_successful BOOLEAN DEFAULT true,
    error_type VARCHAR(50),
    error_message TEXT,
    fallback_used BOOLEAN DEFAULT false,
    fallback_provider VARCHAR(50),

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),
    request_metadata JSONB DEFAULT '{}'
);

-- ========================================
-- PART 6: AI SETTINGS AUDIT LOG
-- Track all changes to AI settings
-- ========================================
CREATE TABLE IF NOT EXISTS ai_settings_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- What was changed
    table_name VARCHAR(50) NOT NULL,
    record_id UUID,
    action VARCHAR(20) NOT NULL, -- 'insert', 'update', 'delete'

    -- Who made the change
    user_id UUID REFERENCES users(id),
    user_email VARCHAR(255),
    user_role VARCHAR(50),

    -- Change details
    old_values JSONB,
    new_values JSONB,
    changed_fields TEXT[],

    -- Context
    ip_address INET,
    user_agent TEXT,
    request_id VARCHAR(100),

    created_at TIMESTAMP DEFAULT NOW()
);

-- ========================================
-- PART 7: INDEXES FOR PERFORMANCE
-- ========================================
CREATE INDEX IF NOT EXISTS idx_ai_providers_enabled ON ai_providers(is_enabled, priority_order);
CREATE INDEX IF NOT EXISTS idx_ai_providers_verification ON ai_providers(verification_status, last_verified);

CREATE INDEX IF NOT EXISTS idx_ai_models_provider ON ai_models(provider_id, is_available);
CREATE INDEX IF NOT EXISTS idx_ai_models_tier ON ai_models(model_tier, is_available);
CREATE INDEX IF NOT EXISTS idx_ai_models_name ON ai_models(model_name);

CREATE INDEX IF NOT EXISTS idx_ai_global_settings_category ON ai_global_settings(category);
CREATE INDEX IF NOT EXISTS idx_ai_global_settings_key ON ai_global_settings(setting_key);

CREATE INDEX IF NOT EXISTS idx_ai_module_settings_module ON ai_module_settings(module_name, is_enabled);
CREATE INDEX IF NOT EXISTS idx_ai_module_settings_usage ON ai_module_settings(last_used DESC, usage_count);

CREATE INDEX IF NOT EXISTS idx_ai_usage_tracking_user ON ai_usage_tracking(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_tracking_module ON ai_usage_tracking(module_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_tracking_provider ON ai_usage_tracking(provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_tracking_cost ON ai_usage_tracking(cost_total DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_tracking_date ON ai_usage_tracking(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_settings_audit_user ON ai_settings_audit(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_settings_audit_table ON ai_settings_audit(table_name, record_id);
CREATE INDEX IF NOT EXISTS idx_ai_settings_audit_date ON ai_settings_audit(created_at DESC);

-- ========================================
-- PART 8: TRIGGERS FOR AUDIT LOGGING
-- ========================================

-- Trigger function for audit logging
CREATE OR REPLACE FUNCTION ai_settings_audit_trigger()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO ai_settings_audit (
        table_name,
        record_id,
        action,
        user_id,
        old_values,
        new_values,
        changed_fields,
        created_at
    ) VALUES (
        TG_TABLE_NAME,
        COALESCE(NEW.id, OLD.id),
        TG_OP,
        COALESCE(NEW.updated_by, current_setting('app.current_user_id')::UUID),
        CASE WHEN TG_OP = 'DELETE' OR TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END,
        CASE WHEN TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN to_jsonb(NEW) ELSE NULL END,
        CASE
            WHEN TG_OP = 'UPDATE' THEN
                ARRAY(
                    SELECT jsonb_object_keys(to_jsonb(NEW))
                    WHERE to_jsonb(NEW) != to_jsonb(OLD)
                )
            ELSE NULL
        END,
        NOW()
    );

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Apply audit triggers to all AI settings tables
CREATE TRIGGER ai_providers_audit
    AFTER INSERT OR UPDATE OR DELETE ON ai_providers
    FOR EACH ROW EXECUTE FUNCTION ai_settings_audit_trigger();

CREATE TRIGGER ai_global_settings_audit
    AFTER INSERT OR UPDATE OR DELETE ON ai_global_settings
    FOR EACH ROW EXECUTE FUNCTION ai_settings_audit_trigger();

CREATE TRIGGER ai_module_settings_audit
    AFTER INSERT OR UPDATE OR DELETE ON ai_module_settings
    FOR EACH ROW EXECUTE FUNCTION ai_settings_audit_trigger();

-- ========================================
-- PART 9: FUNCTIONS FOR API KEY ENCRYPTION
-- ========================================

-- Function to safely display masked API key
CREATE OR REPLACE FUNCTION mask_api_key(api_key TEXT)
RETURNS TEXT AS $$
BEGIN
    IF api_key IS NULL OR LENGTH(api_key) < 8 THEN
        RETURN '***hidden***';
    END IF;
    RETURN SUBSTRING(api_key, 1, 6) || '...' || SUBSTRING(api_key FROM LENGTH(api_key) - 3);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ========================================
-- PART 10: VIEWS FOR EASIER ACCESS
-- ========================================

-- View for active AI providers with masked keys
CREATE OR REPLACE VIEW ai_providers_view AS
SELECT
    id,
    provider_name,
    display_name,
    mask_api_key(api_key_encrypted) as api_key_masked,
    base_url,
    is_enabled,
    is_primary,
    priority_order,
    verification_status,
    last_verified,
    last_error,
    created_at,
    updated_at
FROM ai_providers
WHERE is_enabled = true
ORDER BY priority_order, provider_name;

-- View for module settings with provider details
CREATE OR REPLACE VIEW ai_module_settings_view AS
SELECT
    ams.*,
    ap.provider_name,
    ap.display_name as provider_display_name
FROM ai_module_settings ams
LEFT JOIN ai_providers ap ON ams.preferred_provider_id = ap.id
ORDER BY ams.module_name;

-- View for usage statistics by day
CREATE OR REPLACE VIEW ai_usage_daily_stats AS
SELECT
    DATE(created_at) as date,
    module_name,
    provider_id,
    COUNT(*) as request_count,
    SUM(tokens_total) as total_tokens,
    SUM(cost_total) as total_cost,
    AVG(latency_ms) as avg_latency_ms,
    SUM(CASE WHEN was_successful THEN 1 ELSE 0 END)::FLOAT / COUNT(*) as success_rate,
    SUM(CASE WHEN was_cached THEN 1 ELSE 0 END)::FLOAT / COUNT(*) as cache_hit_rate
FROM ai_usage_tracking
GROUP BY DATE(created_at), module_name, provider_id
ORDER BY date DESC, module_name;

-- ========================================
-- PART 11: PERMISSIONS FOR SUPER ADMIN
-- ========================================

-- Add AI settings permissions to the permissions table if it doesn't exist
INSERT INTO permissions (name, description, category, created_at, updated_at)
VALUES
    ('ai_settings_view', 'View AI settings and configurations', 'AI Settings', NOW(), NOW()),
    ('ai_settings_manage', 'Manage AI settings (Super Admin only)', 'AI Settings', NOW(), NOW()),
    ('ai_settings_api_keys', 'Manage AI provider API keys', 'AI Settings', NOW(), NOW()),
    ('ai_settings_audit', 'View AI settings audit logs', 'AI Settings', NOW(), NOW())
ON CONFLICT (name) DO NOTHING;

-- Grant AI settings permissions to super admin role
INSERT INTO role_permissions (role_id, permission_id)
SELECT
    r.id,
    p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'super_admin'
    AND p.name IN ('ai_settings_view', 'ai_settings_manage', 'ai_settings_api_keys', 'ai_settings_audit')
ON CONFLICT DO NOTHING;

-- ========================================
-- PART 12: TABLE COMMENTS
-- ========================================
COMMENT ON TABLE ai_providers IS 'Stores AI provider configurations and encrypted API keys';
COMMENT ON TABLE ai_models IS 'Catalog of available AI models per provider with performance metrics';
COMMENT ON TABLE ai_global_settings IS 'System-wide AI configuration settings';
COMMENT ON TABLE ai_module_settings IS 'Per-module AI configuration overrides for optimization';
COMMENT ON TABLE ai_usage_tracking IS 'Tracks AI API usage for cost analysis and optimization';
COMMENT ON TABLE ai_settings_audit IS 'Audit log for all changes to AI settings';

-- ========================================
-- SUCCESS MESSAGE
-- ========================================
DO $$
BEGIN
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'Unified AI Settings Migration Complete';
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'Tables created:';
    RAISE NOTICE '  - ai_providers (API keys and provider config)';
    RAISE NOTICE '  - ai_models (Model catalog and metrics)';
    RAISE NOTICE '  - ai_global_settings (System-wide defaults)';
    RAISE NOTICE '  - ai_module_settings (Module-specific overrides)';
    RAISE NOTICE '  - ai_usage_tracking (Usage and cost tracking)';
    RAISE NOTICE '  - ai_settings_audit (Change audit log)';
    RAISE NOTICE '';
    RAISE NOTICE 'Views created:';
    RAISE NOTICE '  - ai_providers_view (Masked API keys)';
    RAISE NOTICE '  - ai_module_settings_view (Module with provider)';
    RAISE NOTICE '  - ai_usage_daily_stats (Daily usage statistics)';
    RAISE NOTICE '';
    RAISE NOTICE 'Permissions added for super admin role';
    RAISE NOTICE 'Audit triggers configured for all tables';
    RAISE NOTICE '==========================================';
END $$;