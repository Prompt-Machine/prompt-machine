-- ========================================
-- Prompt Engineer 2 v1.0.0-beta
-- Advanced AI Tool Builder with Enhanced Intelligence
-- ========================================

-- PE2 Projects Table (extends existing projects with advanced features)
CREATE TABLE IF NOT EXISTS pe2_projects (
    id SERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    public_description TEXT,
    slug VARCHAR(255) UNIQUE NOT NULL,

    -- AI Configuration
    ai_model VARCHAR(100) DEFAULT 'claude-sonnet-4-5-20250929',
    temperature DECIMAL(3,2) DEFAULT 0.7,
    max_tokens INTEGER DEFAULT 4096,

    -- Multi-layered Prompts
    system_prompt TEXT NOT NULL,
    execution_template TEXT NOT NULL,
    synthesis_prompt TEXT, -- Optional synthesis layer for complex tools

    -- AI Intelligence Features
    ai_optimization_enabled BOOLEAN DEFAULT true,
    ai_chat_history JSONB DEFAULT '[]'::jsonb, -- Stores chat collaboration history
    ai_suggestions JSONB DEFAULT '[]'::jsonb, -- Stores AI recommendations

    -- Performance Prediction
    estimated_tokens_per_run INTEGER,
    estimated_cost_per_run DECIMAL(10,6),
    estimated_response_time_seconds DECIMAL(5,2),

    -- Metadata
    target_audience VARCHAR(50) DEFAULT 'general',
    complexity_level VARCHAR(20) DEFAULT 'moderate', -- simple, moderate, advanced
    output_style VARCHAR(20) DEFAULT 'detailed', -- concise, detailed, creative, professional

    -- Features
    is_public BOOLEAN DEFAULT true,
    enable_public_gallery BOOLEAN DEFAULT false,
    enable_pdf_export BOOLEAN DEFAULT false,
    enable_image_generation BOOLEAN DEFAULT false,
    enable_conditional_logic BOOLEAN DEFAULT false, -- NEW: Conditional field display
    enable_multi_step BOOLEAN DEFAULT false, -- NEW: Multi-step wizard

    -- Analytics
    version INTEGER DEFAULT 1,
    total_executions INTEGER DEFAULT 0,
    avg_rating DECIMAL(3,2),
    total_ratings INTEGER DEFAULT 0,

    -- Status
    status VARCHAR(20) DEFAULT 'draft', -- draft, active, archived
    published_at TIMESTAMP,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pe2_projects_slug_unique UNIQUE (slug)
);

CREATE INDEX idx_pe2_projects_user_id ON pe2_projects(user_id);
CREATE INDEX idx_pe2_projects_status ON pe2_projects(status);
CREATE INDEX idx_pe2_projects_slug ON pe2_projects(slug);

-- PE2 Fields Table (enhanced field system)
CREATE TABLE IF NOT EXISTS pe2_fields (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES pe2_projects(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    label VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL, -- text, textarea, number, select, radio, checkbox, slider, date, etc.
    help_text TEXT,
    placeholder VARCHAR(255),

    -- Validation
    required BOOLEAN DEFAULT false,
    min_value DECIMAL(10,2),
    max_value DECIMAL(10,2),
    min_length INTEGER,
    max_length INTEGER,
    pattern VARCHAR(255), -- Regex pattern for validation
    validation_message TEXT, -- Custom error message

    -- AI-Generated Features
    ai_generated BOOLEAN DEFAULT false,
    ai_suggestion_score DECIMAL(3,2), -- How confident AI was about this field (0-1)
    ai_examples JSONB DEFAULT '[]'::jsonb, -- AI-generated example values

    -- Conditional Logic
    conditional_display BOOLEAN DEFAULT false,
    conditional_rules JSONB DEFAULT '[]'::jsonb, -- Rules for when to show field

    -- Multi-step Support
    step_number INTEGER DEFAULT 1, -- Which step in wizard
    step_label VARCHAR(100), -- e.g., "Character Details", "Plot Settings"

    -- UI Configuration
    field_order INTEGER DEFAULT 0,
    field_width VARCHAR(20) DEFAULT 'full', -- full, half, third
    field_icon VARCHAR(50),

    -- Premium Features
    is_premium BOOLEAN DEFAULT false,
    premium_tier VARCHAR(50),

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pe2_fields_project_id ON pe2_fields(project_id);
CREATE INDEX idx_pe2_fields_step_number ON pe2_fields(step_number);
CREATE INDEX idx_pe2_fields_order ON pe2_fields(field_order);

-- PE2 Field Choices (for select, radio, checkbox fields)
CREATE TABLE IF NOT EXISTS pe2_field_choices (
    id SERIAL PRIMARY KEY,
    field_id INTEGER NOT NULL REFERENCES pe2_fields(id) ON DELETE CASCADE,
    choice_value VARCHAR(255) NOT NULL,
    choice_label VARCHAR(255) NOT NULL,
    choice_order INTEGER DEFAULT 0,
    is_default BOOLEAN DEFAULT false,
    ai_generated BOOLEAN DEFAULT false,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pe2_field_choices_field_id ON pe2_field_choices(field_id);

-- PE2 AI Chat Log (stores AI collaboration conversations)
CREATE TABLE IF NOT EXISTS pe2_ai_chat_log (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES pe2_projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message_type VARCHAR(20) NOT NULL, -- user, assistant, system
    message_content TEXT NOT NULL,
    action_taken VARCHAR(100), -- field_added, field_modified, field_removed, suggestion_applied
    action_details JSONB,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pe2_ai_chat_log_project_id ON pe2_ai_chat_log(project_id);
CREATE INDEX idx_pe2_ai_chat_log_created_at ON pe2_ai_chat_log(created_at DESC);

-- PE2 Prompt Optimization History
CREATE TABLE IF NOT EXISTS pe2_prompt_optimization_log (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES pe2_projects(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,

    -- Previous prompt
    previous_system_prompt TEXT,
    previous_execution_template TEXT,

    -- New optimized prompt
    optimized_system_prompt TEXT NOT NULL,
    optimized_execution_template TEXT NOT NULL,

    -- Optimization metrics
    optimization_reason TEXT,
    quality_score_before DECIMAL(3,2),
    quality_score_after DECIMAL(3,2),
    estimated_improvement_percent DECIMAL(5,2),

    -- AI Analysis
    ai_analysis JSONB, -- Detailed AI reasoning for changes

    -- Status
    applied BOOLEAN DEFAULT false,
    applied_at TIMESTAMP,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pe2_prompt_optimization_project_id ON pe2_prompt_optimization_log(project_id);

-- PE2 Field Intelligence (AI suggestions and analysis per field)
CREATE TABLE IF NOT EXISTS pe2_field_intelligence (
    id SERIAL PRIMARY KEY,
    field_id INTEGER NOT NULL REFERENCES pe2_fields(id) ON DELETE CASCADE,

    -- AI Insights
    suggested_type VARCHAR(50), -- AI's recommended field type
    suggested_validation JSONB, -- AI's recommended validation rules
    suggested_options JSONB, -- AI's recommended choices for select/radio/checkbox

    -- Usage Analytics
    completion_rate DECIMAL(5,2), -- How often users complete this field
    avg_time_to_complete_seconds DECIMAL(6,2),
    common_values JSONB DEFAULT '[]'::jsonb, -- Most common user inputs

    -- Quality Metrics
    ai_confidence_score DECIMAL(3,2), -- How confident AI is about this field (0-1)
    user_satisfaction_score DECIMAL(3,2), -- Based on user feedback

    -- Suggestions
    improvement_suggestions JSONB DEFAULT '[]'::jsonb,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pe2_field_intelligence_field_id ON pe2_field_intelligence(field_id);

-- PE2 Test Runs (stores AI-generated test data and results)
CREATE TABLE IF NOT EXISTS pe2_test_runs (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES pe2_projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Test Configuration
    test_type VARCHAR(50) NOT NULL, -- ai_generated, manual, a_b_test
    test_inputs JSONB NOT NULL, -- Field values used for test

    -- Results
    output_text TEXT,
    execution_time_ms INTEGER,
    tokens_used INTEGER,
    cost_incurred DECIMAL(10,6),

    -- Quality Metrics
    quality_score DECIMAL(3,2), -- AI-assessed quality of output
    user_rating INTEGER, -- User's rating of output (1-5)
    user_feedback TEXT,

    -- Status
    success BOOLEAN DEFAULT true,
    error_message TEXT,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pe2_test_runs_project_id ON pe2_test_runs(project_id);
CREATE INDEX idx_pe2_test_runs_created_at ON pe2_test_runs(created_at DESC);

-- PE2 A/B Testing (compare different versions of tools)
CREATE TABLE IF NOT EXISTS pe2_ab_tests (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES pe2_projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    test_name VARCHAR(255) NOT NULL,
    description TEXT,

    -- Variant A (Control)
    variant_a_config JSONB NOT NULL, -- Full project configuration
    variant_a_executions INTEGER DEFAULT 0,
    variant_a_avg_rating DECIMAL(3,2),
    variant_a_avg_completion_time DECIMAL(6,2),

    -- Variant B (Experimental)
    variant_b_config JSONB NOT NULL,
    variant_b_executions INTEGER DEFAULT 0,
    variant_b_avg_rating DECIMAL(3,2),
    variant_b_avg_completion_time DECIMAL(6,2),

    -- Test Configuration
    traffic_split INTEGER DEFAULT 50, -- Percentage to variant B
    min_executions INTEGER DEFAULT 100, -- Minimum runs before declaring winner

    -- Results
    status VARCHAR(20) DEFAULT 'running', -- running, completed, winner_a, winner_b
    confidence_level DECIMAL(5,2), -- Statistical confidence (0-100%)
    winner_declared_at TIMESTAMP,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMP
);

CREATE INDEX idx_pe2_ab_tests_project_id ON pe2_ab_tests(project_id);
CREATE INDEX idx_pe2_ab_tests_status ON pe2_ab_tests(status);

-- PE2 Tool Analytics (detailed analytics per project)
CREATE TABLE IF NOT EXISTS pe2_tool_analytics (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES pe2_projects(id) ON DELETE CASCADE,

    -- Time Period
    date DATE NOT NULL,

    -- Usage Metrics
    total_executions INTEGER DEFAULT 0,
    unique_users INTEGER DEFAULT 0,
    avg_execution_time_ms INTEGER,
    avg_tokens_used INTEGER,
    total_cost DECIMAL(10,6),

    -- Quality Metrics
    avg_rating DECIMAL(3,2),
    total_ratings INTEGER DEFAULT 0,
    completion_rate DECIMAL(5,2),

    -- Engagement Metrics
    avg_fields_completed DECIMAL(5,2),
    bounce_rate DECIMAL(5,2), -- Users who left without completing

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pe2_tool_analytics_unique_project_date UNIQUE (project_id, date)
);

CREATE INDEX idx_pe2_tool_analytics_project_date ON pe2_tool_analytics(project_id, date DESC);

-- PE2 Deployments (extends deployments table with PE2-specific features)
CREATE TABLE IF NOT EXISTS pe2_deployments (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES pe2_projects(id) ON DELETE CASCADE,
    deployment_id UUID REFERENCES deployments(id) ON DELETE CASCADE,

    -- Custom Domain Support
    custom_domain VARCHAR(255),
    custom_domain_verified BOOLEAN DEFAULT false,
    ssl_enabled BOOLEAN DEFAULT true,

    -- Advanced Features
    rate_limiting JSONB, -- Custom rate limits
    custom_branding JSONB, -- Logo, colors, etc.
    analytics_enabled BOOLEAN DEFAULT true,

    -- SEO
    meta_title VARCHAR(255),
    meta_description TEXT,
    meta_keywords TEXT,
    og_image_url VARCHAR(500),

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pe2_deployments_project_id ON pe2_deployments(project_id);

COMMENT ON TABLE pe2_projects IS 'Prompt Engineer 2 v1.0.0-beta: Advanced AI tool projects with intelligent features';
COMMENT ON TABLE pe2_fields IS 'Enhanced field system with AI intelligence, conditional logic, and multi-step support';
COMMENT ON TABLE pe2_ai_chat_log IS 'AI collaboration chat history for conversational tool building';
COMMENT ON TABLE pe2_prompt_optimization_log IS 'History of AI-powered prompt optimizations';
COMMENT ON TABLE pe2_field_intelligence IS 'AI insights and analytics per field';
COMMENT ON TABLE pe2_test_runs IS 'Test execution history with AI-generated test data';
COMMENT ON TABLE pe2_ab_tests IS 'A/B testing framework for tool optimization';
COMMENT ON TABLE pe2_tool_analytics IS 'Comprehensive analytics per tool';
COMMENT ON TABLE pe2_deployments IS 'PE2-specific deployment configurations';
