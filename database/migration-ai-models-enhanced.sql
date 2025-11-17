-- Enhanced AI Model Configuration Schema
-- Adds dynamic model management capabilities
-- Migration for Prompt Machine v1.7.0

-- Add new columns to ai_model_configs if they don't exist
ALTER TABLE ai_model_configs
ADD COLUMN IF NOT EXISTS context_window INTEGER DEFAULT 4096,
ADD COLUMN IF NOT EXISTS supports_vision BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS supports_tools BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS last_verified TIMESTAMP,
ADD COLUMN IF NOT EXISTS deprecated BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS recommended_for TEXT[],
ADD COLUMN IF NOT EXISTS average_tokens_per_second INTEGER,
ADD COLUMN IF NOT EXISTS model_version VARCHAR(50),
ADD COLUMN IF NOT EXISTS release_date DATE;

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_ai_models_active_provider
ON ai_model_configs(is_active, provider)
WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_ai_models_speed_tier
ON ai_model_configs(speed_tier, quality_score DESC);

CREATE INDEX IF NOT EXISTS idx_ai_models_deprecated
ON ai_model_configs(deprecated)
WHERE deprecated = false;

-- Model sync tracking table
CREATE TABLE IF NOT EXISTS ai_model_sync_history (
    id SERIAL PRIMARY KEY,
    sync_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    provider VARCHAR(50),
    models_synced INTEGER,
    models_failed INTEGER,
    sync_type VARCHAR(20), -- 'manual', 'automatic', 'scheduled'
    initiated_by INTEGER REFERENCES users(id),
    sync_duration_ms INTEGER,
    error_details TEXT,
    metadata JSONB
);

-- Model usage by tool/project
CREATE TABLE IF NOT EXISTS tool_model_usage_stats (
    id SERIAL PRIMARY KEY,
    project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
    model_name VARCHAR(50),
    usage_count INTEGER DEFAULT 0,
    total_input_tokens BIGINT DEFAULT 0,
    total_output_tokens BIGINT DEFAULT 0,
    total_cost_cents INTEGER DEFAULT 0,
    average_latency_ms INTEGER,
    last_used TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(project_id, model_name)
);

-- Model performance tracking
CREATE TABLE IF NOT EXISTS ai_model_performance (
    id SERIAL PRIMARY KEY,
    model_name VARCHAR(50) REFERENCES ai_model_configs(model_name),
    date DATE,
    request_count INTEGER DEFAULT 0,
    error_count INTEGER DEFAULT 0,
    timeout_count INTEGER DEFAULT 0,
    avg_latency_ms INTEGER,
    p95_latency_ms INTEGER,
    p99_latency_ms INTEGER,
    availability_percent DECIMAL(5,2),
    UNIQUE(model_name, date)
);

-- Admin notifications for model updates
CREATE TABLE IF NOT EXISTS ai_model_notifications (
    id SERIAL PRIMARY KEY,
    notification_type VARCHAR(50), -- 'new_model', 'deprecated_model', 'price_change', 'sync_needed'
    model_name VARCHAR(50),
    message TEXT,
    severity VARCHAR(20), -- 'info', 'warning', 'critical'
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP,
    read_by INTEGER REFERENCES users(id)
);

-- User model preferences (per user, not just per tool)
CREATE TABLE IF NOT EXISTS user_model_preferences (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    preferred_quality_tier VARCHAR(20) DEFAULT 'balanced', -- 'fast', 'balanced', 'best'
    max_cost_per_request_cents INTEGER,
    preferred_provider VARCHAR(50),
    auto_select_cheapest BOOLEAN DEFAULT FALSE,
    auto_select_fastest BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id)
);

-- Model comparison cache (for quick comparisons)
CREATE TABLE IF NOT EXISTS ai_model_comparisons (
    id SERIAL PRIMARY KEY,
    comparison_key VARCHAR(255) UNIQUE, -- hash of compared model IDs
    model_ids TEXT[],
    comparison_data JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP DEFAULT (CURRENT_TIMESTAMP + INTERVAL '24 hours')
);

-- Insert/Update current Anthropic models with full metadata
INSERT INTO ai_model_configs (
    model_name, provider, display_name, description,
    max_tokens, cost_per_1k_input_tokens, cost_per_1k_output_tokens,
    quality_score, speed_tier, capabilities,
    context_window, supports_vision, supports_tools,
    last_verified, recommended_for, is_active, deprecated
) VALUES
    -- Claude 3.5 Models (Latest)
    ('claude-3-5-sonnet-20241022', 'anthropic', 'Claude 3.5 Sonnet',
     'Most intelligent model with excellent reasoning and creativity',
     8192, 0.003, 0.015, 9.5, 'balanced',
     '{"vision": true, "tools": true, "long_context": true}'::jsonb,
     200000, true, true, CURRENT_TIMESTAMP,
     ARRAY['quality', 'balanced'], true, false),

    ('claude-3-5-haiku-20241022', 'anthropic', 'Claude 3.5 Haiku',
     'Fast and cost-effective for simpler tasks',
     8192, 0.001, 0.005, 8.0, 'fast',
     '{"vision": true, "tools": true, "long_context": true}'::jsonb,
     200000, true, true, CURRENT_TIMESTAMP,
     ARRAY['speed', 'cost'], true, false),

    -- Claude 3 Models
    ('claude-3-opus-20240229', 'anthropic', 'Claude 3 Opus',
     'Most capable model for complex analysis and tasks',
     4096, 0.015, 0.075, 9.8, 'best',
     '{"vision": true, "tools": true, "long_context": true}'::jsonb,
     200000, true, true, CURRENT_TIMESTAMP,
     ARRAY['quality'], true, false),

    ('claude-3-sonnet-20240229', 'anthropic', 'Claude 3 Sonnet (Legacy)',
     'Previous generation balanced model',
     4096, 0.003, 0.015, 8.5, 'balanced',
     '{"vision": true, "tools": true, "long_context": true}'::jsonb,
     200000, true, true, CURRENT_TIMESTAMP,
     ARRAY['balanced'], true, false),

    ('claude-3-haiku-20240307', 'anthropic', 'Claude 3 Haiku (Legacy)',
     'Previous generation fast model',
     4096, 0.00025, 0.00125, 7.5, 'fast',
     '{"vision": true, "tools": true, "long_context": true}'::jsonb,
     200000, true, true, CURRENT_TIMESTAMP,
     ARRAY['speed', 'cost'], true, false)
ON CONFLICT (model_name) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    cost_per_1k_input_tokens = EXCLUDED.cost_per_1k_input_tokens,
    cost_per_1k_output_tokens = EXCLUDED.cost_per_1k_output_tokens,
    quality_score = EXCLUDED.quality_score,
    speed_tier = EXCLUDED.speed_tier,
    capabilities = EXCLUDED.capabilities,
    context_window = EXCLUDED.context_window,
    supports_vision = EXCLUDED.supports_vision,
    supports_tools = EXCLUDED.supports_tools,
    last_verified = EXCLUDED.last_verified,
    recommended_for = EXCLUDED.recommended_for,
    deprecated = EXCLUDED.deprecated;

-- Set default model (Claude 3.5 Haiku for cost-effectiveness)
UPDATE ai_model_configs SET is_default = false;
UPDATE ai_model_configs
SET is_default = true
WHERE model_name = 'claude-3-5-haiku-20241022';

-- Function to check model freshness
CREATE OR REPLACE FUNCTION check_model_freshness()
RETURNS TABLE (
    needs_sync BOOLEAN,
    days_since_sync INTEGER,
    outdated_count INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        COALESCE(MAX(last_verified) < CURRENT_TIMESTAMP - INTERVAL '7 days', true) as needs_sync,
        EXTRACT(DAY FROM CURRENT_TIMESTAMP - MAX(last_verified))::INTEGER as days_since_sync,
        COUNT(CASE WHEN last_verified < CURRENT_TIMESTAMP - INTERVAL '30 days' THEN 1 END)::INTEGER as outdated_count
    FROM ai_model_configs;
END;
$$ LANGUAGE plpgsql;

-- Function to get model cost estimate
CREATE OR REPLACE FUNCTION estimate_model_cost(
    p_model_name VARCHAR,
    p_input_tokens INTEGER,
    p_output_tokens INTEGER
)
RETURNS TABLE (
    total_cost_cents NUMERIC,
    total_cost_usd NUMERIC
) AS $$
DECLARE
    v_input_cost NUMERIC;
    v_output_cost NUMERIC;
BEGIN
    SELECT
        (p_input_tokens::NUMERIC / 1000) * cost_per_1k_input_tokens,
        (p_output_tokens::NUMERIC / 1000) * cost_per_1k_output_tokens
    INTO v_input_cost, v_output_cost
    FROM ai_model_configs
    WHERE model_name = p_model_name;

    RETURN QUERY
    SELECT
        ROUND((v_input_cost + v_output_cost) * 100, 2) as total_cost_cents,
        ROUND(v_input_cost + v_output_cost, 4) as total_cost_usd;
END;
$$ LANGUAGE plpgsql;

-- Create view for model comparison
CREATE OR REPLACE VIEW v_ai_model_comparison AS
SELECT
    model_name,
    provider,
    display_name,
    speed_tier,
    quality_score,
    ROUND(cost_per_1k_input_tokens::NUMERIC, 4) as input_cost,
    ROUND(cost_per_1k_output_tokens::NUMERIC, 4) as output_cost,
    ROUND((cost_per_1k_input_tokens + cost_per_1k_output_tokens)::NUMERIC, 4) as total_cost_per_1k,
    context_window,
    supports_vision,
    supports_tools,
    recommended_for,
    CASE
        WHEN speed_tier = 'fast' THEN 1
        WHEN speed_tier = 'balanced' THEN 2
        WHEN speed_tier = 'best' THEN 3
        ELSE 4
    END as speed_rank,
    RANK() OVER (ORDER BY quality_score DESC) as quality_rank,
    RANK() OVER (ORDER BY (cost_per_1k_input_tokens + cost_per_1k_output_tokens)) as cost_rank,
    deprecated,
    last_verified
FROM ai_model_configs
WHERE is_active = true
ORDER BY quality_score DESC;

-- Grant permissions
GRANT SELECT ON v_ai_model_comparison TO authenticated;
GRANT ALL ON ai_model_sync_history TO authenticated;
GRANT ALL ON tool_model_usage_stats TO authenticated;
GRANT ALL ON ai_model_performance TO authenticated;
GRANT ALL ON ai_model_notifications TO authenticated;
GRANT ALL ON user_model_preferences TO authenticated;
GRANT ALL ON ai_model_comparisons TO authenticated;

-- Add comment
COMMENT ON TABLE ai_model_configs IS 'Dynamic AI model configuration with provider sync capabilities';
COMMENT ON TABLE ai_model_sync_history IS 'Track model sync operations and results';
COMMENT ON TABLE tool_model_usage_stats IS 'Per-tool model usage statistics';
COMMENT ON TABLE ai_model_performance IS 'Track model performance metrics';
COMMENT ON TABLE ai_model_notifications IS 'Admin notifications for model updates';
COMMENT ON VIEW v_ai_model_comparison IS 'Comparative view of all active AI models';