-- AI Model Optimization System
-- Database migration for model testing and optimization features
-- Created: 2025-10-20

-- Table: model_test_results
-- Stores results from model testing runs (speed, cost, quality tests)
CREATE TABLE IF NOT EXISTS model_test_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tool_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    model_name VARCHAR(100) NOT NULL,
    provider VARCHAR(50) NOT NULL,

    -- Speed metrics (milliseconds)
    speed_avg_ms INTEGER,
    speed_min_ms INTEGER,
    speed_max_ms INTEGER,
    tokens_per_second DECIMAL(10,2),

    -- Cost metrics
    cost_per_execution DECIMAL(10,6),
    tokens_input_avg INTEGER,
    tokens_output_avg INTEGER,
    tokens_total_avg INTEGER,

    -- Quality metrics
    quality_score DECIMAL(3,2),  -- 0.00 to 10.00
    coherence_score DECIMAL(3,2),
    accuracy_score DECIMAL(3,2),

    -- Availability
    is_available BOOLEAN DEFAULT true,
    error_message TEXT,

    -- Test data
    sample_output TEXT,
    sample_input JSONB,
    test_inputs JSONB,

    -- Metadata
    test_count INTEGER DEFAULT 1,
    tested_at TIMESTAMP DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Table: model_availability
-- Tracks which models are available for each provider
CREATE TABLE IF NOT EXISTS model_availability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_name VARCHAR(100) UNIQUE NOT NULL,
    provider VARCHAR(50) NOT NULL,

    -- Availability status
    is_available BOOLEAN DEFAULT true,
    error_message TEXT,
    error_type VARCHAR(50),  -- 'not_found', 'permission_denied', 'api_error', etc.

    -- Tracking
    last_checked TIMESTAMP DEFAULT NOW(),
    last_success TIMESTAMP,
    last_failure TIMESTAMP,
    fail_count INTEGER DEFAULT 0,
    success_count INTEGER DEFAULT 0,

    -- Model metadata
    model_tier VARCHAR(20),  -- 'fast', 'balanced', 'premium'
    cost_multiplier DECIMAL(5,2),
    max_tokens INTEGER,

    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_test_results_tool ON model_test_results(tool_id);
CREATE INDEX IF NOT EXISTS idx_test_results_model ON model_test_results(model_name, provider);
CREATE INDEX IF NOT EXISTS idx_test_results_tested ON model_test_results(tested_at DESC);
CREATE INDEX IF NOT EXISTS idx_test_results_available ON model_test_results(is_available, tool_id);

CREATE INDEX IF NOT EXISTS idx_availability_provider ON model_availability(provider, is_available);
CREATE INDEX IF NOT EXISTS idx_availability_model ON model_availability(model_name);
CREATE INDEX IF NOT EXISTS idx_availability_checked ON model_availability(last_checked DESC);

-- Add AI optimization settings to system_settings if not exists
-- These will be category='ai_optimization'
INSERT INTO system_settings (key, value, category, description, created_at, updated_at)
VALUES
    ('ai_optimizer_enabled', 'true', 'ai_optimization', 'Enable intelligent AI model optimization', NOW(), NOW()),
    ('ai_default_provider', 'anthropic', 'ai_optimization', 'Default AI provider (anthropic or openai)', NOW(), NOW()),
    ('ai_fallback_strategy', 'auto', 'ai_optimization', 'Fallback strategy when model fails (auto or fail)', NOW(), NOW()),
    ('ai_cache_enabled', 'true', 'ai_optimization', 'Enable response caching for AI requests', NOW(), NOW()),
    ('ai_cache_ttl', '3600', 'ai_optimization', 'Cache TTL in seconds', NOW(), NOW())
ON CONFLICT (key) DO NOTHING;

-- Add comment to tables
COMMENT ON TABLE model_test_results IS 'Stores performance test results for AI models on specific tools';
COMMENT ON TABLE model_availability IS 'Tracks availability and reliability of AI models across providers';

-- Success message
DO $$
BEGIN
    RAISE NOTICE 'AI Optimization tables created successfully';
    RAISE NOTICE 'Tables: model_test_results, model_availability';
    RAISE NOTICE 'System settings added for AI optimization';
END $$;
