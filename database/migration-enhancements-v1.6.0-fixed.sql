-- Prompt Machine Enhancement Migration v1.6.0 (UUID Fixed)
-- Adds: API Keys, Scheduled Jobs, Batch Processing, Marketplace, Model Router
-- Date: October 23, 2025

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- 1. API KEY MANAGEMENT SYSTEM
-- =====================================================

CREATE TABLE IF NOT EXISTS api_keys (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    key_name VARCHAR(100) NOT NULL,
    api_key VARCHAR(64) UNIQUE NOT NULL,
    api_secret_hash VARCHAR(255) NOT NULL,
    permissions JSONB DEFAULT '[]'::jsonb,
    rate_limit_per_hour INTEGER DEFAULT 1000,
    rate_limit_per_day INTEGER DEFAULT 10000,
    last_used_at TIMESTAMP,
    usage_count BIGINT DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_api_keys_user_id ON api_keys(user_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_api_key ON api_keys(api_key) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_api_keys_expires ON api_keys(expires_at) WHERE expires_at IS NOT NULL;

-- API Usage Tracking
CREATE TABLE IF NOT EXISTS api_usage_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    api_key_id UUID REFERENCES api_keys(id) ON DELETE CASCADE,
    endpoint VARCHAR(255) NOT NULL,
    method VARCHAR(10) NOT NULL,
    status_code INTEGER,
    response_time_ms INTEGER,
    request_size BIGINT,
    response_size BIGINT,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_api_usage_key_id ON api_usage_logs(api_key_id);
CREATE INDEX IF NOT EXISTS idx_api_usage_created ON api_usage_logs(created_at);

-- =====================================================
-- 2. SCHEDULED JOBS & AUTOMATION
-- =====================================================

CREATE TABLE IF NOT EXISTS scheduled_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    job_name VARCHAR(200) NOT NULL,
    description TEXT,
    schedule_type VARCHAR(20) NOT NULL, -- 'cron', 'interval', 'once'
    cron_expression VARCHAR(100), -- e.g., '0 9 * * *' for daily at 9am
    interval_minutes INTEGER, -- For interval-based scheduling
    scheduled_time TIMESTAMP, -- For one-time execution
    input_data JSONB,
    is_active BOOLEAN DEFAULT true,
    last_run_at TIMESTAMP,
    next_run_at TIMESTAMP,
    run_count INTEGER DEFAULT 0,
    success_count INTEGER DEFAULT 0,
    failure_count INTEGER DEFAULT 0,
    notification_email VARCHAR(255),
    notification_webhook_url TEXT,
    retry_on_failure BOOLEAN DEFAULT true,
    max_retries INTEGER DEFAULT 3,
    timeout_seconds INTEGER DEFAULT 300,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_scheduled_jobs_user ON scheduled_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_jobs_project ON scheduled_jobs(project_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_jobs_next_run ON scheduled_jobs(next_run_at) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_scheduled_jobs_active ON scheduled_jobs(is_active);

-- Job Execution History
CREATE TABLE IF NOT EXISTS job_executions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    job_id UUID REFERENCES scheduled_jobs(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL, -- 'running', 'completed', 'failed', 'cancelled'
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    execution_time_ms INTEGER,
    output_data JSONB,
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_job_executions_job_id ON job_executions(job_id);
CREATE INDEX IF NOT EXISTS idx_job_executions_status ON job_executions(status);
CREATE INDEX IF NOT EXISTS idx_job_executions_started ON job_executions(started_at);

-- =====================================================
-- 3. BATCH PROCESSING SYSTEM
-- =====================================================

CREATE TABLE IF NOT EXISTS batch_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    batch_name VARCHAR(200) NOT NULL,
    input_file_id UUID REFERENCES user_files(id),
    input_data JSONB, -- Array of inputs if not from file
    total_items INTEGER NOT NULL,
    processed_items INTEGER DEFAULT 0,
    successful_items INTEGER DEFAULT 0,
    failed_items INTEGER DEFAULT 0,
    status VARCHAR(20) NOT NULL, -- 'queued', 'processing', 'completed', 'failed', 'cancelled'
    progress_percentage DECIMAL(5,2) DEFAULT 0,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    estimated_completion_at TIMESTAMP,
    output_file_id UUID REFERENCES user_files(id),
    error_log JSONB,
    priority INTEGER DEFAULT 5, -- 1-10, higher = more priority
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_batch_jobs_user ON batch_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_batch_jobs_project ON batch_jobs(project_id);
CREATE INDEX IF NOT EXISTS idx_batch_jobs_status ON batch_jobs(status);
CREATE INDEX IF NOT EXISTS idx_batch_jobs_priority ON batch_jobs(priority) WHERE status = 'queued';

-- Individual Batch Item Results
CREATE TABLE IF NOT EXISTS batch_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    batch_job_id UUID REFERENCES batch_jobs(id) ON DELETE CASCADE,
    item_index INTEGER NOT NULL,
    input_data JSONB NOT NULL,
    output_data JSONB,
    status VARCHAR(20) NOT NULL, -- 'pending', 'processing', 'completed', 'failed'
    error_message TEXT,
    execution_time_ms INTEGER,
    retries INTEGER DEFAULT 0,
    processed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_batch_items_batch_id ON batch_items(batch_job_id);
CREATE INDEX IF NOT EXISTS idx_batch_items_status ON batch_items(status);

-- =====================================================
-- 4. MARKETPLACE SYSTEM (Enhanced existing table)
-- =====================================================

-- Add new columns to existing marketplace_listings if they don't exist
DO $$
BEGIN
    -- Check and add columns if they don't exist
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='marketplace_listings' AND column_name='seller_id') THEN
        ALTER TABLE marketplace_listings ADD COLUMN seller_id UUID REFERENCES users(id) ON DELETE CASCADE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='marketplace_listings' AND column_name='price_cents') THEN
        ALTER TABLE marketplace_listings ADD COLUMN price_cents INTEGER NOT NULL DEFAULT 0;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='marketplace_listings' AND column_name='total_sales') THEN
        ALTER TABLE marketplace_listings ADD COLUMN total_sales INTEGER DEFAULT 0;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='marketplace_listings' AND column_name='total_revenue_cents') THEN
        ALTER TABLE marketplace_listings ADD COLUMN total_revenue_cents BIGINT DEFAULT 0;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='marketplace_listings' AND column_name='rating_average') THEN
        ALTER TABLE marketplace_listings ADD COLUMN rating_average DECIMAL(3,2) DEFAULT 0;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='marketplace_listings' AND column_name='rating_count') THEN
        ALTER TABLE marketplace_listings ADD COLUMN rating_count INTEGER DEFAULT 0;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='marketplace_listings' AND column_name='tagline') THEN
        ALTER TABLE marketplace_listings ADD COLUMN tagline VARCHAR(255);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='marketplace_listings' AND column_name='subcategory') THEN
        ALTER TABLE marketplace_listings ADD COLUMN subcategory VARCHAR(50);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_marketplace_seller ON marketplace_listings(seller_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_category ON marketplace_listings(category, subcategory);
CREATE INDEX IF NOT EXISTS idx_marketplace_price ON marketplace_listings(price_cents);
CREATE INDEX IF NOT EXISTS idx_marketplace_rating ON marketplace_listings(rating_average DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_sales ON marketplace_listings(total_sales DESC);

-- Marketplace Purchases/Sales
CREATE TABLE IF NOT EXISTS marketplace_purchases (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    listing_id UUID REFERENCES marketplace_listings(id),
    buyer_id UUID REFERENCES users(id),
    seller_id UUID REFERENCES users(id),
    price_cents INTEGER NOT NULL,
    platform_fee_cents INTEGER NOT NULL,
    seller_earnings_cents INTEGER NOT NULL,
    payment_method VARCHAR(50), -- 'stripe', 'paypal', 'credits'
    payment_id VARCHAR(255),
    license_type VARCHAR(50) DEFAULT 'personal', -- 'personal', 'commercial', 'enterprise'
    project_copy_id UUID REFERENCES projects(id), -- The forked/copied project
    refunded BOOLEAN DEFAULT false,
    refund_reason TEXT,
    refunded_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_marketplace_purchases_buyer ON marketplace_purchases(buyer_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_purchases_seller ON marketplace_purchases(seller_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_purchases_listing ON marketplace_purchases(listing_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_purchases_created ON marketplace_purchases(created_at);

-- Reviews and Ratings
CREATE TABLE IF NOT EXISTS marketplace_reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    listing_id UUID REFERENCES marketplace_listings(id) ON DELETE CASCADE,
    purchase_id UUID REFERENCES marketplace_purchases(id),
    user_id UUID REFERENCES users(id),
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    review_title VARCHAR(200),
    review_text TEXT,
    pros TEXT,
    cons TEXT,
    is_verified_purchase BOOLEAN DEFAULT false,
    helpful_count INTEGER DEFAULT 0,
    not_helpful_count INTEGER DEFAULT 0,
    seller_response TEXT,
    seller_responded_at TIMESTAMP,
    status VARCHAR(20) DEFAULT 'published', -- 'pending', 'published', 'hidden', 'flagged'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_marketplace_reviews_listing ON marketplace_reviews(listing_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_reviews_user ON marketplace_reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_reviews_rating ON marketplace_reviews(rating);

-- =====================================================
-- 5. AI MODEL ROUTER
-- =====================================================

CREATE TABLE IF NOT EXISTS ai_model_configs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_name VARCHAR(50) UNIQUE NOT NULL,
    provider VARCHAR(50) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    description TEXT,
    max_tokens INTEGER NOT NULL,
    cost_per_1k_input_tokens DECIMAL(10,6) NOT NULL,
    cost_per_1k_output_tokens DECIMAL(10,6) NOT NULL,
    average_latency_ms INTEGER,
    quality_score DECIMAL(3,2),
    speed_tier VARCHAR(20),
    capabilities JSONB,
    is_active BOOLEAN DEFAULT true,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tool Model Preferences
CREATE TABLE IF NOT EXISTS tool_model_preferences (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    preferred_model VARCHAR(50) REFERENCES ai_model_configs(model_name),
    fallback_model VARCHAR(50) REFERENCES ai_model_configs(model_name),
    auto_route BOOLEAN DEFAULT true,
    max_cost_per_execution_cents INTEGER,
    preferred_speed_tier VARCHAR(20) DEFAULT 'balanced',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(project_id)
);

-- Model Usage Analytics
CREATE TABLE IF NOT EXISTS ai_model_usage (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id),
    project_id UUID REFERENCES projects(id),
    model_name VARCHAR(50) REFERENCES ai_model_configs(model_name),
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    cost_cents INTEGER NOT NULL,
    latency_ms INTEGER NOT NULL,
    was_auto_routed BOOLEAN DEFAULT false,
    execution_date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_model_usage_user ON ai_model_usage(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_model_usage_project ON ai_model_usage(project_id);
CREATE INDEX IF NOT EXISTS idx_ai_model_usage_model ON ai_model_usage(model_name);
CREATE INDEX IF NOT EXISTS idx_ai_model_usage_date ON ai_model_usage(execution_date);

-- =====================================================
-- 6. TOOL CHAINS / WORKFLOWS
-- =====================================================

CREATE TABLE IF NOT EXISTS tool_workflows (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    workflow_name VARCHAR(200) NOT NULL,
    description TEXT,
    workflow_config JSONB NOT NULL,
    is_template BOOLEAN DEFAULT false,
    is_public BOOLEAN DEFAULT false,
    category VARCHAR(50),
    tags JSONB,
    execution_count INTEGER DEFAULT 0,
    average_duration_ms INTEGER,
    success_rate DECIMAL(5,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tool_workflows_user ON tool_workflows(user_id);
CREATE INDEX IF NOT EXISTS idx_tool_workflows_template ON tool_workflows(is_template) WHERE is_template = true;

-- Workflow Executions
CREATE TABLE IF NOT EXISTS workflow_executions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workflow_id UUID REFERENCES tool_workflows(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id),
    status VARCHAR(20) NOT NULL,
    current_step INTEGER,
    total_steps INTEGER,
    input_data JSONB,
    output_data JSONB,
    step_results JSONB,
    error_message TEXT,
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    execution_time_ms INTEGER
);

CREATE INDEX IF NOT EXISTS idx_workflow_executions_workflow ON workflow_executions(workflow_id);
CREATE INDEX IF NOT EXISTS idx_workflow_executions_user ON workflow_executions(user_id);
CREATE INDEX IF NOT EXISTS idx_workflow_executions_status ON workflow_executions(status);

-- =====================================================
-- 7. ENHANCED ANALYTICS
-- =====================================================

CREATE TABLE IF NOT EXISTS user_daily_stats (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    stat_date DATE NOT NULL,
    tools_created INTEGER DEFAULT 0,
    tools_executed INTEGER DEFAULT 0,
    ai_generations INTEGER DEFAULT 0,
    tokens_used INTEGER DEFAULT 0,
    cost_cents INTEGER DEFAULT 0,
    time_saved_minutes INTEGER DEFAULT 0,
    files_uploaded INTEGER DEFAULT 0,
    files_generated INTEGER DEFAULT 0,
    marketplace_sales INTEGER DEFAULT 0,
    marketplace_revenue_cents INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, stat_date)
);

CREATE INDEX IF NOT EXISTS idx_user_daily_stats_user_date ON user_daily_stats(user_id, stat_date);
CREATE INDEX IF NOT EXISTS idx_user_daily_stats_date ON user_daily_stats(stat_date);

-- =====================================================
-- 8. NOTIFICATIONS SYSTEM
-- =====================================================

CREATE TABLE IF NOT EXISTS notification_preferences (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    email_enabled BOOLEAN DEFAULT true,
    push_enabled BOOLEAN DEFAULT true,
    sms_enabled BOOLEAN DEFAULT false,
    notify_job_complete BOOLEAN DEFAULT true,
    notify_job_failed BOOLEAN DEFAULT true,
    notify_marketplace_sale BOOLEAN DEFAULT true,
    notify_marketplace_review BOOLEAN DEFAULT true,
    notify_api_limit BOOLEAN DEFAULT true,
    notify_quota_warning BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 9. SEED DEFAULT AI MODELS
-- =====================================================

INSERT INTO ai_model_configs (model_name, provider, display_name, description, max_tokens, cost_per_1k_input_tokens, cost_per_1k_output_tokens, average_latency_ms, quality_score, speed_tier, is_active, is_default) VALUES
('claude-opus-20240229', 'anthropic', 'Claude Opus', 'Most capable model, best for complex tasks', 200000, 0.015, 0.075, 8000, 9.5, 'best', true, false),
('claude-sonnet-20240229', 'anthropic', 'Claude Sonnet', 'Balanced performance and cost', 200000, 0.003, 0.015, 4000, 8.5, 'balanced', true, true),
('claude-haiku-20240307', 'anthropic', 'Claude Haiku', 'Fastest and most affordable', 200000, 0.00025, 0.00125, 1000, 7.5, 'fast', true, false)
ON CONFLICT (model_name) DO NOTHING;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================

SELECT 'Enhancement Migration v1.6.0 completed successfully!' as status,
       (SELECT COUNT(*) FROM api_keys) as api_keys_count,
       (SELECT COUNT(*) FROM scheduled_jobs) as scheduled_jobs_count,
       (SELECT COUNT(*) FROM batch_jobs) as batch_jobs_count,
       (SELECT COUNT(*) FROM marketplace_listings) as marketplace_listings_count,
       (SELECT COUNT(*) FROM ai_model_configs) as ai_models_count;
