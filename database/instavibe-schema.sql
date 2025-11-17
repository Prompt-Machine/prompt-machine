-- ============================================================================
-- InstaVibe v1.0.0-beta Database Schema
-- AI-Powered Conversational Web Application Builder
-- ============================================================================

-- Main InstaVibe projects table
CREATE TABLE IF NOT EXISTS instavibe_projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Basic Information
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,

    -- Conversational Setup
    conversation_history JSONB DEFAULT '[]'::jsonb,
    requirements JSONB DEFAULT '{}'::jsonb, -- Structured requirements from conversation
    conversation_stage VARCHAR(50) DEFAULT 'discovery', -- discovery, requirements, confirmation, generation, refinement, deployed

    -- Generated Code
    html_code TEXT,
    css_code TEXT,
    javascript_code TEXT,
    combined_code TEXT, -- Full single-file HTML for easy deployment

    -- App Metadata
    app_type VARCHAR(50) DEFAULT 'utility', -- utility, game, productivity, calculator, content, creative, other
    features JSONB DEFAULT '[]'::jsonb, -- List of features included
    libraries JSONB DEFAULT '[]'::jsonb, -- External libraries used (Chart.js, etc.)
    color_scheme VARCHAR(50) DEFAULT 'purple', -- purple, blue, green, red, custom
    dark_mode_enabled BOOLEAN DEFAULT true,

    -- Deployment
    is_deployed BOOLEAN DEFAULT false,
    deployment_url TEXT,
    subdomain VARCHAR(100) UNIQUE,
    custom_domain VARCHAR(255),
    ssl_enabled BOOLEAN DEFAULT true,

    -- Monetization
    enable_advertising BOOLEAN DEFAULT true,
    adsense_enabled BOOLEAN DEFAULT false,
    adsense_client_id VARCHAR(255),
    affiliate_links JSONB DEFAULT '[]'::jsonb,

    -- SEO
    meta_title VARCHAR(255),
    meta_description TEXT,
    meta_keywords TEXT[],
    og_image_url TEXT,
    structured_data JSONB, -- Schema.org structured data

    -- Analytics
    views_count INTEGER DEFAULT 0,
    unique_visitors INTEGER DEFAULT 0,
    last_viewed_at TIMESTAMP,
    avg_session_duration INTEGER DEFAULT 0, -- seconds
    bounce_rate DECIMAL(5,2) DEFAULT 0.00,

    -- AI Generation Metadata
    generation_model VARCHAR(100) DEFAULT 'claude-3-5-sonnet-20241022',
    generation_tokens_used INTEGER DEFAULT 0,
    generation_cost DECIMAL(10,4) DEFAULT 0.00,
    generation_duration INTEGER DEFAULT 0, -- milliseconds
    generation_iterations INTEGER DEFAULT 1, -- How many times regenerated

    -- Version Control
    version VARCHAR(20) DEFAULT '1.0.0',
    previous_versions JSONB DEFAULT '[]'::jsonb, -- History of previous code versions

    -- Status
    status VARCHAR(20) DEFAULT 'draft', -- draft, building, ready, deployed, error, archived
    error_message TEXT,

    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    deployed_at TIMESTAMP,

    -- Constraints
    CONSTRAINT valid_app_type CHECK (app_type IN ('utility', 'game', 'productivity', 'calculator', 'content', 'creative', 'other')),
    CONSTRAINT valid_status CHECK (status IN ('draft', 'building', 'ready', 'deployed', 'error', 'archived')),
    CONSTRAINT valid_stage CHECK (conversation_stage IN ('discovery', 'requirements', 'confirmation', 'generation', 'refinement', 'deployed'))
);

-- Conversation messages table
CREATE TABLE IF NOT EXISTS instavibe_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES instavibe_projects(id) ON DELETE CASCADE,

    -- Message Content
    role VARCHAR(20) NOT NULL, -- user, assistant, system
    content TEXT NOT NULL,

    -- Metadata
    metadata JSONB DEFAULT '{}'::jsonb, -- Suggestions, code snippets, questions asked
    tokens_used INTEGER DEFAULT 0,
    response_time INTEGER DEFAULT 0, -- milliseconds

    -- Context
    conversation_index INTEGER NOT NULL, -- Order in conversation
    parent_message_id UUID REFERENCES instavibe_conversations(id),

    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),

    -- Constraints
    CONSTRAINT valid_role CHECK (role IN ('user', 'assistant', 'system'))
);

-- App templates (pre-built starting points)
CREATE TABLE IF NOT EXISTS instavibe_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Template Info
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    category VARCHAR(50) NOT NULL, -- Same as app_type

    -- Preview
    thumbnail_url TEXT,
    demo_url TEXT,

    -- Code
    html_code TEXT NOT NULL,
    css_code TEXT NOT NULL,
    javascript_code TEXT NOT NULL,

    -- Metadata
    features JSONB DEFAULT '[]'::jsonb,
    tags TEXT[],
    difficulty_level VARCHAR(20) DEFAULT 'beginner', -- beginner, intermediate, advanced

    -- Usage Stats
    times_used INTEGER DEFAULT 0,
    average_rating DECIMAL(3,2) DEFAULT 0.00,

    -- Status
    is_active BOOLEAN DEFAULT true,
    is_featured BOOLEAN DEFAULT false,

    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),

    -- Constraints
    CONSTRAINT valid_difficulty CHECK (difficulty_level IN ('beginner', 'intermediate', 'advanced'))
);

-- User ratings and feedback
CREATE TABLE IF NOT EXISTS instavibe_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES instavibe_projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Ratings
    conversation_rating INTEGER, -- 1-5 stars
    code_quality_rating INTEGER, -- 1-5 stars
    overall_satisfaction INTEGER, -- 1-5 stars

    -- Feedback
    feedback_text TEXT,
    improvement_suggestions TEXT,

    -- What went well / didn't work
    positive_aspects TEXT[],
    negative_aspects TEXT[],

    -- Context
    generation_iterations INTEGER, -- How many iterations before satisfaction

    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),

    -- Constraints
    CONSTRAINT valid_conversation_rating CHECK (conversation_rating BETWEEN 1 AND 5),
    CONSTRAINT valid_code_rating CHECK (code_quality_rating BETWEEN 1 AND 5),
    CONSTRAINT valid_satisfaction CHECK (overall_satisfaction BETWEEN 1 AND 5),
    CONSTRAINT unique_user_project_feedback UNIQUE (user_id, project_id)
);

-- Analytics events for InstaVibe apps
CREATE TABLE IF NOT EXISTS instavibe_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES instavibe_projects(id) ON DELETE CASCADE,

    -- Event Details
    event_type VARCHAR(50) NOT NULL, -- view, interaction, error, conversion
    event_name VARCHAR(100), -- button_click, form_submit, feature_used, etc.

    -- User Context
    visitor_id VARCHAR(255), -- Anonymous or user ID
    session_id VARCHAR(255),

    -- Technical Details
    user_agent TEXT,
    ip_address VARCHAR(45), -- IPv6 compatible
    referrer TEXT,
    page_url TEXT,

    -- Event Data
    event_data JSONB DEFAULT '{}'::jsonb,

    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),

    -- Indexes will be created below
    CONSTRAINT valid_event_type CHECK (event_type IN ('view', 'interaction', 'error', 'conversion', 'share'))
);

-- Feature usage tracking (which features are popular)
CREATE TABLE IF NOT EXISTS instavibe_feature_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Feature Details
    feature_name VARCHAR(100) NOT NULL, -- localStorage, dark_mode, charts, api_integration, etc.
    category VARCHAR(50) NOT NULL, -- functionality, ui, integration, optimization

    -- Usage Stats
    projects_using_count INTEGER DEFAULT 0,
    total_requests INTEGER DEFAULT 0,

    -- Performance
    avg_generation_time INTEGER DEFAULT 0, -- milliseconds
    success_rate DECIMAL(5,2) DEFAULT 100.00,

    -- User Satisfaction
    avg_satisfaction_rating DECIMAL(3,2) DEFAULT 0.00,

    -- Timestamps
    last_used_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),

    -- Unique constraint
    CONSTRAINT unique_feature_name UNIQUE (feature_name)
);

-- ============================================================================
-- Indexes for Performance
-- ============================================================================

-- InstaVibe Projects Indexes
CREATE INDEX IF NOT EXISTS idx_instavibe_projects_user_id ON instavibe_projects(user_id);
CREATE INDEX IF NOT EXISTS idx_instavibe_projects_slug ON instavibe_projects(slug);
CREATE INDEX IF NOT EXISTS idx_instavibe_projects_subdomain ON instavibe_projects(subdomain);
CREATE INDEX IF NOT EXISTS idx_instavibe_projects_status ON instavibe_projects(status);
CREATE INDEX IF NOT EXISTS idx_instavibe_projects_app_type ON instavibe_projects(app_type);
CREATE INDEX IF NOT EXISTS idx_instavibe_projects_deployed ON instavibe_projects(is_deployed) WHERE is_deployed = true;
CREATE INDEX IF NOT EXISTS idx_instavibe_projects_created_at ON instavibe_projects(created_at DESC);

-- Conversations Indexes
CREATE INDEX IF NOT EXISTS idx_instavibe_conversations_project_id ON instavibe_conversations(project_id);
CREATE INDEX IF NOT EXISTS idx_instavibe_conversations_index ON instavibe_conversations(project_id, conversation_index);
CREATE INDEX IF NOT EXISTS idx_instavibe_conversations_created_at ON instavibe_conversations(created_at);

-- Templates Indexes
CREATE INDEX IF NOT EXISTS idx_instavibe_templates_slug ON instavibe_templates(slug);
CREATE INDEX IF NOT EXISTS idx_instavibe_templates_category ON instavibe_templates(category);
CREATE INDEX IF NOT EXISTS idx_instavibe_templates_featured ON instavibe_templates(is_featured) WHERE is_featured = true;
CREATE INDEX IF NOT EXISTS idx_instavibe_templates_active ON instavibe_templates(is_active) WHERE is_active = true;

-- Feedback Indexes
CREATE INDEX IF NOT EXISTS idx_instavibe_feedback_project_id ON instavibe_feedback(project_id);
CREATE INDEX IF NOT EXISTS idx_instavibe_feedback_user_id ON instavibe_feedback(user_id);

-- Analytics Indexes
CREATE INDEX IF NOT EXISTS idx_instavibe_analytics_project_id ON instavibe_analytics(project_id);
CREATE INDEX IF NOT EXISTS idx_instavibe_analytics_event_type ON instavibe_analytics(event_type);
CREATE INDEX IF NOT EXISTS idx_instavibe_analytics_created_at ON instavibe_analytics(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_instavibe_analytics_visitor_id ON instavibe_analytics(visitor_id);

-- Feature Usage Indexes
CREATE INDEX IF NOT EXISTS idx_instavibe_feature_usage_category ON instavibe_feature_usage(category);
CREATE INDEX IF NOT EXISTS idx_instavibe_feature_usage_popularity ON instavibe_feature_usage(projects_using_count DESC);

-- ============================================================================
-- Functions and Triggers
-- ============================================================================

-- Update updated_at timestamp
CREATE OR REPLACE FUNCTION update_instavibe_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_instavibe_projects_updated_at
    BEFORE UPDATE ON instavibe_projects
    FOR EACH ROW
    EXECUTE FUNCTION update_instavibe_updated_at();

CREATE TRIGGER trigger_instavibe_templates_updated_at
    BEFORE UPDATE ON instavibe_templates
    FOR EACH ROW
    EXECUTE FUNCTION update_instavibe_updated_at();

-- Track deployment
CREATE OR REPLACE FUNCTION track_instavibe_deployment()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.is_deployed = true AND (OLD.is_deployed IS NULL OR OLD.is_deployed = false) THEN
        NEW.deployed_at = NOW();
        NEW.conversation_stage = 'deployed';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_instavibe_deployment
    BEFORE UPDATE ON instavibe_projects
    FOR EACH ROW
    EXECUTE FUNCTION track_instavibe_deployment();

-- ============================================================================
-- Helper Functions
-- ============================================================================

-- Get project statistics for a user
CREATE OR REPLACE FUNCTION get_user_instavibe_stats(p_user_id UUID)
RETURNS TABLE (
    total_projects INTEGER,
    deployed_projects INTEGER,
    total_views INTEGER,
    avg_satisfaction DECIMAL(3,2),
    total_tokens_used INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        COUNT(*)::INTEGER as total_projects,
        COUNT(*) FILTER (WHERE is_deployed = true)::INTEGER as deployed_projects,
        COALESCE(SUM(views_count), 0)::INTEGER as total_views,
        COALESCE(AVG(f.overall_satisfaction), 0.00)::DECIMAL(3,2) as avg_satisfaction,
        COALESCE(SUM(generation_tokens_used), 0)::INTEGER as total_tokens_used
    FROM instavibe_projects p
    LEFT JOIN instavibe_feedback f ON f.project_id = p.id
    WHERE p.user_id = p_user_id;
END;
$$ LANGUAGE plpgsql;

-- Get popular app types
CREATE OR REPLACE FUNCTION get_popular_app_types()
RETURNS TABLE (
    app_type VARCHAR(50),
    project_count BIGINT,
    total_views BIGINT,
    avg_satisfaction DECIMAL(3,2)
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        p.app_type,
        COUNT(*) as project_count,
        COALESCE(SUM(p.views_count), 0) as total_views,
        COALESCE(AVG(f.overall_satisfaction), 0.00)::DECIMAL(3,2) as avg_satisfaction
    FROM instavibe_projects p
    LEFT JOIN instavibe_feedback f ON f.project_id = p.id
    WHERE p.status != 'archived'
    GROUP BY p.app_type
    ORDER BY project_count DESC;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Seed Data: Example Templates
-- ============================================================================

INSERT INTO instavibe_templates (name, slug, description, category, html_code, css_code, javascript_code, features, tags, difficulty_level, is_featured)
VALUES
(
    'Simple Todo List',
    'simple-todo-list',
    'A clean, minimalist task list with localStorage persistence',
    'productivity',
    '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Todo List</title></head><body><div id="app"></div></body></html>',
    'body { font-family: system-ui; margin: 0; padding: 20px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); }',
    '// Todo list JavaScript starter',
    '["localStorage", "add/delete tasks", "mark complete", "mobile responsive"]'::jsonb,
    ARRAY['productivity', 'beginner-friendly', 'localStorage'],
    'beginner',
    true
),
(
    'Unit Converter',
    'unit-converter',
    'Convert between different units (length, weight, temperature)',
    'utility',
    '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Unit Converter</title></head><body><div id="app"></div></body></html>',
    'body { font-family: system-ui; margin: 0; padding: 20px; background: #f0f4f8; }',
    '// Unit converter JavaScript starter',
    '["multiple units", "instant conversion", "copy results", "mobile responsive"]'::jsonb,
    ARRAY['utility', 'calculator', 'conversion'],
    'beginner',
    true
),
(
    'Pomodoro Timer',
    'pomodoro-timer',
    'Productivity timer with work/break intervals and statistics',
    'productivity',
    '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Pomodoro Timer</title></head><body><div id="app"></div></body></html>',
    'body { font-family: system-ui; margin: 0; padding: 20px; background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); }',
    '// Pomodoro timer JavaScript starter',
    '["timer", "work/break intervals", "statistics", "notifications", "localStorage"]'::jsonb,
    ARRAY['productivity', 'timer', 'focus'],
    'intermediate',
    true
);

-- ============================================================================
-- Comments and Documentation
-- ============================================================================

COMMENT ON TABLE instavibe_projects IS 'Main table storing AI-generated web applications';
COMMENT ON TABLE instavibe_conversations IS 'Conversational AI messages during app building';
COMMENT ON TABLE instavibe_templates IS 'Pre-built app templates as starting points';
COMMENT ON TABLE instavibe_feedback IS 'User ratings and feedback on generated apps';
COMMENT ON TABLE instavibe_analytics IS 'Analytics events for deployed InstaVibe apps';
COMMENT ON TABLE instavibe_feature_usage IS 'Tracks which features are most requested/used';

COMMENT ON COLUMN instavibe_projects.conversation_stage IS 'Current stage in conversational building process';
COMMENT ON COLUMN instavibe_projects.combined_code IS 'Single-file HTML with embedded CSS/JS for easy deployment';
COMMENT ON COLUMN instavibe_projects.requirements IS 'Structured JSON of user requirements from conversation';
COMMENT ON COLUMN instavibe_projects.generation_iterations IS 'Number of times user requested regeneration';

-- ============================================================================
-- Grant Permissions (adjust based on your user setup)
-- ============================================================================

-- Assuming your app connects as 'promptmachine' user
-- GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO promptmachine;
-- GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO promptmachine;
-- GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO promptmachine;

-- ============================================================================
-- Schema Version Tracking
-- ============================================================================

INSERT INTO system_settings (key, value, type, description)
VALUES (
    'instavibe_schema_version',
    '1.0.0',
    'string',
    'InstaVibe database schema version'
)
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value, updated_at = NOW();

-- ============================================================================
-- End of InstaVibe Schema
-- ============================================================================
