-- ========================================
-- PM-Enhanced-Demo v3.5.0 - Database Migration
-- Production-Ready AI Tool Generation with Self-Optimization
-- ========================================
--
-- This migration adds tables for the Enhanced Demo module showcasing:
-- - Multi-layered prompt storage (system, specialist, synthesis)
-- - Tool templates with versioning
-- - Field permissions and premium field management
-- - AI generation logs with cost tracking
-- - Optimization metrics and A/B testing
-- - Enhanced calculation capabilities
-- ========================================

-- Create ENUM types for enhanced demo
DO $$ BEGIN
    CREATE TYPE prompt_layer_type AS ENUM ('master', 'specialist', 'synthesis', 'validation');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE template_complexity AS ENUM ('simple', 'moderate', 'complex', 'expert');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE optimization_status AS ENUM ('pending', 'in_progress', 'completed', 'failed');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- ========================================
-- TOOL TEMPLATES TABLE
-- Stores reusable AI tool configurations
-- ========================================
CREATE TABLE IF NOT EXISTS tool_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    category VARCHAR(100) NOT NULL, -- assessment, creative, utility, business, educational
    complexity_level template_complexity DEFAULT 'moderate',
    icon VARCHAR(50),

    -- Template configuration
    system_instructions TEXT,
    base_prompt TEXT,
    field_suggestions JSONB DEFAULT '[]',
    calculation_config JSONB DEFAULT '{}',
    output_format JSONB DEFAULT '{}',

    -- Versioning
    version VARCHAR(20) DEFAULT '1.0.0',
    parent_template_id UUID REFERENCES tool_templates(id) ON DELETE SET NULL,

    -- Monetization
    is_premium BOOLEAN DEFAULT FALSE,
    price DECIMAL(10,2),

    -- Usage tracking
    usage_count INTEGER DEFAULT 0,
    success_rate DECIMAL(5,2) DEFAULT 0.0,
    avg_completion_time INTEGER, -- seconds

    -- Metadata
    is_active BOOLEAN DEFAULT TRUE,
    is_featured BOOLEAN DEFAULT FALSE,
    tags TEXT[],
    metadata JSONB DEFAULT '{}',

    -- Audit
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ========================================
-- MULTI-LAYERED PROMPTS TABLE
-- Stores hierarchical prompt structures for advanced AI tools
-- ========================================
CREATE TABLE IF NOT EXISTS tool_prompts_layered (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,

    -- Prompt layer information
    layer_type prompt_layer_type NOT NULL,
    layer_name VARCHAR(100) NOT NULL,
    layer_order INTEGER DEFAULT 0,

    -- Prompt content
    prompt_text TEXT NOT NULL,
    system_context TEXT,

    -- AI Configuration
    model VARCHAR(100),
    temperature DECIMAL(3,2) DEFAULT 0.7,
    max_tokens INTEGER DEFAULT 2000,

    -- Chaining
    depends_on UUID REFERENCES tool_prompts_layered(id) ON DELETE SET NULL,
    output_format VARCHAR(50), -- json, text, markdown

    -- Performance metrics
    avg_execution_time INTEGER, -- milliseconds
    success_count INTEGER DEFAULT 0,
    failure_count INTEGER DEFAULT 0,

    -- Metadata
    is_active BOOLEAN DEFAULT TRUE,
    metadata JSONB DEFAULT '{}',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(project_id, layer_type, layer_name)
);

-- ========================================
-- FIELD PERMISSIONS TABLE
-- Controls access to premium fields for monetization
-- ========================================
CREATE TABLE IF NOT EXISTS field_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    field_id UUID REFERENCES project_fields(id) ON DELETE CASCADE,

    -- Access control
    access_level VARCHAR(50) NOT NULL DEFAULT 'free', -- free, premium, enterprise
    required_package_id UUID REFERENCES monetization_packages(id) ON DELETE SET NULL,
    required_plan_id UUID REFERENCES subscription_plans(id) ON DELETE SET NULL,

    -- Upgrade prompts
    upgrade_prompt TEXT,
    upgrade_button_text VARCHAR(100) DEFAULT 'Upgrade Now',
    upgrade_url VARCHAR(255),

    -- Analytics
    view_count INTEGER DEFAULT 0,
    upgrade_click_count INTEGER DEFAULT 0,
    conversion_rate DECIMAL(5,2) DEFAULT 0.0,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(field_id)
);

-- ========================================
-- AI GENERATION LOGS TABLE (Enhanced)
-- Tracks all AI-powered generations with detailed metrics
-- ========================================
CREATE TABLE IF NOT EXISTS ai_generation_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,

    -- Generation details
    generation_type VARCHAR(100) NOT NULL, -- tool_analysis, complete_tool, prompt_optimization, field_generation
    prompt_used TEXT,

    -- AI Service details
    model_used VARCHAR(100),
    provider VARCHAR(50) DEFAULT 'anthropic', -- anthropic, openai, google

    -- Token usage and cost
    tokens_input INTEGER DEFAULT 0,
    tokens_output INTEGER DEFAULT 0,
    tokens_total INTEGER GENERATED ALWAYS AS (tokens_input + tokens_output) STORED,
    cost_estimate DECIMAL(10,6) DEFAULT 0.0,

    -- Response details
    response_text TEXT,
    response_metadata JSONB DEFAULT '{}',
    success BOOLEAN DEFAULT TRUE,
    error_message TEXT,

    -- Performance
    execution_time_ms INTEGER,

    -- Session tracking
    session_id UUID,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ========================================
-- CALCULATION RULES TABLE
-- Stores calculation logic for assessment tools
-- ========================================
CREATE TABLE IF NOT EXISTS calculation_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,

    -- Rule configuration
    rule_name VARCHAR(255) NOT NULL,
    rule_type VARCHAR(50) NOT NULL, -- weighted, scoring, probability, decision_tree, custom

    -- Calculation logic
    base_score DECIMAL(10,2) DEFAULT 0.0,
    score_ranges JSONB DEFAULT '[]', -- Array of {min, max, label, color, description}
    factor_weights JSONB DEFAULT '{}', -- Map of field_name: weight
    outcome_mapping JSONB DEFAULT '{}', -- Map of score ranges to outcomes

    -- Formula (for custom calculations)
    custom_formula TEXT,

    -- Validation
    min_value DECIMAL(10,2),
    max_value DECIMAL(10,2),

    -- Metadata
    is_active BOOLEAN DEFAULT TRUE,
    version VARCHAR(20) DEFAULT '1.0.0',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ========================================
-- AI OPTIMIZATION METRICS TABLE
-- Tracks AI self-optimization experiments and improvements
-- ========================================
CREATE TABLE IF NOT EXISTS ai_optimization_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,

    -- Optimization details
    optimization_type VARCHAR(100) NOT NULL, -- prompt_refinement, field_ordering, calculation_tuning, full_optimization
    status optimization_status DEFAULT 'pending',

    -- A/B Testing
    variant_name VARCHAR(100), -- control, variant_a, variant_b, etc.
    test_group_size INTEGER,

    -- State comparison
    before_state JSONB,
    after_state JSONB,

    -- Metrics
    improvement_metrics JSONB DEFAULT '{}', -- {accuracy_delta: 0.15, completion_rate_delta: 0.08}
    user_feedback_score DECIMAL(3,2),
    ai_confidence DECIMAL(5,2), -- 0-100 confidence in optimization

    -- Results
    is_successful BOOLEAN,
    recommendation TEXT,
    applied BOOLEAN DEFAULT FALSE,
    applied_at TIMESTAMP,
    rollback_reason TEXT,

    -- Execution details
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    duration_seconds INTEGER,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ========================================
-- TOOL ANALYTICS v2 TABLE
-- Enhanced analytics for prompt engineer tools
-- ========================================
CREATE TABLE IF NOT EXISTS tool_analytics_v2 (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    session_id UUID NOT NULL,

    -- User interaction
    fields_completed JSONB DEFAULT '[]',
    fields_skipped JSONB DEFAULT '[]',
    time_spent_seconds INTEGER,

    -- Calculation results
    calculation_result JSONB,
    score_achieved DECIMAL(10,2),

    -- Premium field interaction
    premium_fields_viewed INTEGER DEFAULT 0,
    upgrade_prompts_shown INTEGER DEFAULT 0,
    upgrade_clicked BOOLEAN DEFAULT FALSE,
    upgrade_package_id UUID REFERENCES monetization_packages(id) ON DELETE SET NULL,

    -- Outcome tracking
    completed BOOLEAN DEFAULT FALSE,
    satisfaction_rating INTEGER CHECK (satisfaction_rating >= 1 AND satisfaction_rating <= 5),

    -- Metadata
    user_agent TEXT,
    ip_address INET,
    metadata JSONB DEFAULT '{}',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ========================================
-- PROMPT EXPERIMENTS TABLE
-- A/B testing for different prompt strategies
-- ========================================
CREATE TABLE IF NOT EXISTS prompt_experiments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,

    -- Experiment configuration
    experiment_name VARCHAR(255) NOT NULL,
    hypothesis TEXT,
    variants JSONB NOT NULL, -- Array of {id, name, prompt, config}

    -- Traffic allocation
    traffic_split JSONB DEFAULT '{"control": 50, "variant_a": 50}', -- Percentage split

    -- Status
    status VARCHAR(50) DEFAULT 'draft', -- draft, running, paused, completed, cancelled

    -- Results
    results JSONB DEFAULT '{}',
    winner_variant_id VARCHAR(100),
    statistical_significance DECIMAL(5,2),

    -- Lifecycle
    started_at TIMESTAMP,
    ended_at TIMESTAMP,
    min_sample_size INTEGER DEFAULT 100,
    current_sample_size INTEGER DEFAULT 0,

    -- Metadata
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ========================================
-- TOOL VERSIONS TABLE
-- Version control for AI tools
-- ========================================
CREATE TABLE IF NOT EXISTS tool_versions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,

    -- Version information
    version VARCHAR(20) NOT NULL,
    version_name VARCHAR(255),
    description TEXT,

    -- Snapshot of configuration
    configuration JSONB NOT NULL,
    prompts_snapshot JSONB,
    fields_snapshot JSONB,
    calculations_snapshot JSONB,

    -- Change tracking
    changelog TEXT,
    changed_by UUID REFERENCES users(id) ON DELETE SET NULL,

    -- Version status
    is_published BOOLEAN DEFAULT FALSE,
    is_rollback BOOLEAN DEFAULT FALSE,
    parent_version_id UUID REFERENCES tool_versions(id) ON DELETE SET NULL,

    -- Performance
    usage_count INTEGER DEFAULT 0,
    success_rate DECIMAL(5,2),

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(project_id, version)
);

-- ========================================
-- CREATE INDEXES FOR PERFORMANCE
-- ========================================

-- Tool Templates
CREATE INDEX IF NOT EXISTS idx_tool_templates_category ON tool_templates(category);
CREATE INDEX IF NOT EXISTS idx_tool_templates_complexity ON tool_templates(complexity_level);
CREATE INDEX IF NOT EXISTS idx_tool_templates_active ON tool_templates(is_active);
CREATE INDEX IF NOT EXISTS idx_tool_templates_featured ON tool_templates(is_featured);
CREATE INDEX IF NOT EXISTS idx_tool_templates_usage ON tool_templates(usage_count DESC);

-- Layered Prompts
CREATE INDEX IF NOT EXISTS idx_prompts_layered_project ON tool_prompts_layered(project_id);
CREATE INDEX IF NOT EXISTS idx_prompts_layered_type ON tool_prompts_layered(layer_type);
CREATE INDEX IF NOT EXISTS idx_prompts_layered_order ON tool_prompts_layered(project_id, layer_order);

-- Field Permissions
CREATE INDEX IF NOT EXISTS idx_field_permissions_field ON field_permissions(field_id);
CREATE INDEX IF NOT EXISTS idx_field_permissions_level ON field_permissions(access_level);
CREATE INDEX IF NOT EXISTS idx_field_permissions_conversion ON field_permissions(conversion_rate DESC);

-- AI Generation Logs
CREATE INDEX IF NOT EXISTS idx_ai_gen_logs_user ON ai_generation_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_gen_logs_project ON ai_generation_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_ai_gen_logs_type ON ai_generation_logs(generation_type);
CREATE INDEX IF NOT EXISTS idx_ai_gen_logs_created ON ai_generation_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_gen_logs_session ON ai_generation_logs(session_id);
CREATE INDEX IF NOT EXISTS idx_ai_gen_logs_cost ON ai_generation_logs(cost_estimate DESC);

-- Calculation Rules
CREATE INDEX IF NOT EXISTS idx_calc_rules_project ON calculation_rules(project_id);
CREATE INDEX IF NOT EXISTS idx_calc_rules_type ON calculation_rules(rule_type);
CREATE INDEX IF NOT EXISTS idx_calc_rules_active ON calculation_rules(is_active);

-- Optimization Metrics
CREATE INDEX IF NOT EXISTS idx_optimization_metrics_project ON ai_optimization_metrics(project_id);
CREATE INDEX IF NOT EXISTS idx_optimization_metrics_type ON ai_optimization_metrics(optimization_type);
CREATE INDEX IF NOT EXISTS idx_optimization_metrics_status ON ai_optimization_metrics(status);
CREATE INDEX IF NOT EXISTS idx_optimization_metrics_created ON ai_optimization_metrics(created_at DESC);

-- Tool Analytics v2
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_project ON tool_analytics_v2(project_id);
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_user ON tool_analytics_v2(user_id);
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_session ON tool_analytics_v2(session_id);
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_created ON tool_analytics_v2(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_upgraded ON tool_analytics_v2(upgrade_clicked);

-- Prompt Experiments
CREATE INDEX IF NOT EXISTS idx_prompt_experiments_project ON prompt_experiments(project_id);
CREATE INDEX IF NOT EXISTS idx_prompt_experiments_status ON prompt_experiments(status);
CREATE INDEX IF NOT EXISTS idx_prompt_experiments_created ON prompt_experiments(created_at DESC);

-- Tool Versions
CREATE INDEX IF NOT EXISTS idx_tool_versions_project ON tool_versions(project_id);
CREATE INDEX IF NOT EXISTS idx_tool_versions_published ON tool_versions(is_published);
CREATE INDEX IF NOT EXISTS idx_tool_versions_created ON tool_versions(created_at DESC);

-- ========================================
-- CREATE UPDATE TRIGGERS
-- ========================================

-- Tool Templates
CREATE TRIGGER IF NOT EXISTS update_tool_templates_updated_at
BEFORE UPDATE ON tool_templates
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Layered Prompts
CREATE TRIGGER IF NOT EXISTS update_prompts_layered_updated_at
BEFORE UPDATE ON tool_prompts_layered
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Field Permissions
CREATE TRIGGER IF NOT EXISTS update_field_permissions_updated_at
BEFORE UPDATE ON field_permissions
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Calculation Rules
CREATE TRIGGER IF NOT EXISTS update_calculation_rules_updated_at
BEFORE UPDATE ON calculation_rules
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Prompt Experiments
CREATE TRIGGER IF NOT EXISTS update_prompt_experiments_updated_at
BEFORE UPDATE ON prompt_experiments
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ========================================
-- INSERT SAMPLE TEMPLATES
-- Production-ready templates for common use cases
-- ========================================

-- Assessment Tool Template
INSERT INTO tool_templates (
    id, name, slug, description, category, complexity_level,
    system_instructions, base_prompt, field_suggestions, calculation_config,
    is_active, is_featured, tags
) VALUES (
    uuid_generate_v4(),
    'Professional Risk Assessment',
    'professional-risk-assessment',
    'Comprehensive risk evaluation tool with weighted scoring and detailed analysis',
    'assessment',
    'complex',
    'You are an expert risk analyst. Evaluate user inputs carefully and provide detailed risk assessments with actionable recommendations.',
    'Analyze the following factors and calculate a comprehensive risk score: {{factors}}',
    '[
        {"name": "risk_factor_1", "label": "Primary Risk Factor", "type": "select", "required": true, "weight": 40},
        {"name": "risk_factor_2", "label": "Secondary Risk Factor", "type": "select", "required": true, "weight": 30},
        {"name": "mitigation_measures", "label": "Existing Mitigation", "type": "textarea", "required": false, "weight": 20},
        {"name": "industry_context", "label": "Industry Context", "type": "text", "required": true, "weight": 10}
    ]',
    '{"type": "weighted", "baseScore": 50, "interpretation": {"ranges": [{"min": 0, "max": 25, "label": "Low Risk", "color": "green"}, {"min": 26, "max": 50, "label": "Medium Risk", "color": "yellow"}, {"min": 51, "max": 75, "label": "High Risk", "color": "orange"}, {"min": 76, "max": 100, "label": "Critical Risk", "color": "red"}]}}',
    TRUE,
    TRUE,
    ARRAY['assessment', 'risk', 'business', 'professional']
) ON CONFLICT (slug) DO NOTHING;

-- Creative Writing Tool Template
INSERT INTO tool_templates (
    id, name, slug, description, category, complexity_level,
    system_instructions, base_prompt, field_suggestions,
    is_active, is_featured, tags
) VALUES (
    uuid_generate_v4(),
    'Creative Story Generator',
    'creative-story-generator',
    'AI-powered story creation with customizable genres, characters, and themes',
    'creative',
    'moderate',
    'You are a creative writing expert specializing in compelling narratives. Generate engaging, original stories based on user preferences.',
    'Create a {{genre}} story featuring {{characters}} with the theme of {{theme}}. Story length: {{length}}',
    '[
        {"name": "genre", "label": "Story Genre", "type": "select", "required": true},
        {"name": "characters", "label": "Main Characters", "type": "text", "required": true},
        {"name": "theme", "label": "Central Theme", "type": "text", "required": true},
        {"name": "length", "label": "Story Length", "type": "select", "required": true},
        {"name": "tone", "label": "Writing Tone", "type": "select", "required": false, "isPremium": true}
    ]',
    TRUE,
    TRUE,
    ARRAY['creative', 'writing', 'storytelling', 'content']
) ON CONFLICT (slug) DO NOTHING;

-- Business Planning Tool Template
INSERT INTO tool_templates (
    id, name, slug, description, category, complexity_level,
    system_instructions, base_prompt, field_suggestions, calculation_config,
    is_active, tags
) VALUES (
    uuid_generate_v4(),
    'Business Viability Calculator',
    'business-viability-calculator',
    'Evaluate business ideas with comprehensive market and financial analysis',
    'business',
    'expert',
    'You are a business consultant with expertise in market analysis and financial modeling. Provide data-driven insights on business viability.',
    'Assess the viability of this business idea: {{business_concept}}. Market: {{target_market}}. Initial Investment: {{investment}}. Revenue Model: {{revenue_model}}',
    '[
        {"name": "business_concept", "label": "Business Concept", "type": "textarea", "required": true, "weight": 25},
        {"name": "target_market", "label": "Target Market", "type": "textarea", "required": true, "weight": 20},
        {"name": "investment", "label": "Initial Investment", "type": "number", "required": true, "weight": 15},
        {"name": "revenue_model", "label": "Revenue Model", "type": "textarea", "required": true, "weight": 20},
        {"name": "competition", "label": "Competitive Analysis", "type": "textarea", "required": false, "weight": 10, "isPremium": true},
        {"name": "timeline", "label": "Launch Timeline", "type": "select", "required": true, "weight": 10}
    ]',
    '{"type": "scoring", "baseScore": 0, "maxScore": 100, "interpretation": {"ranges": [{"min": 0, "max": 40, "label": "Not Viable", "color": "red"}, {"min": 41, "max": 60, "label": "Needs Improvement", "color": "orange"}, {"min": 61, "max": 80, "label": "Promising", "color": "yellow"}, {"min": 81, "max": 100, "label": "Highly Viable", "color": "green"}]}}',
    TRUE,
    ARRAY['business', 'planning', 'assessment', 'financial']
) ON CONFLICT (slug) DO NOTHING;

-- ========================================
-- GRANT PERMISSIONS
-- ========================================
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO promptmachine_userbeta;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO promptmachine_userbeta;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO promptmachine_userbeta;

-- ========================================
-- MIGRATION COMPLETE
-- ========================================

DO $$
BEGIN
    RAISE NOTICE '✅ PM-Enhanced-Demo v3.5.0 migration completed successfully!';
    RAISE NOTICE '📊 Added tables: tool_templates, tool_prompts_layered, field_permissions, ai_generation_logs, calculation_rules, ai_optimization_metrics, tool_analytics_v2, prompt_experiments, tool_versions';
    RAISE NOTICE '🔒 Created 3 sample templates: Risk Assessment, Story Generator, Business Viability Calculator';
    RAISE NOTICE '🚀 Ready for production deployment';
END $$;
