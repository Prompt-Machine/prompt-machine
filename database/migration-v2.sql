-- ========================================
-- PROMPT ENGINEER v2.0.0 DATABASE MIGRATION
-- ========================================
-- This migration adds the v2 Universal Generator tables and enhancements
-- Created: 2025-10-08

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ========================================
-- NEW TABLES FOR V2 SYSTEM
-- ========================================

-- Tool Templates for AI-powered generation
CREATE TABLE IF NOT EXISTS tool_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL, -- 'assessment', 'creative', 'utility', 'business', 'educational'
    description TEXT,
    base_prompt TEXT NOT NULL,
    system_instructions TEXT,
    field_suggestions JSONB DEFAULT '[]'::jsonb,
    calculation_type VARCHAR(50) DEFAULT 'none', -- 'weighted', 'scoring', 'probability', 'decision_tree', 'none'
    example_outputs JSONB DEFAULT '[]'::jsonb,
    complexity_level INTEGER DEFAULT 1 CHECK (complexity_level >= 1 AND complexity_level <= 5),
    is_premium BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    metadata JSONB DEFAULT '{}'::jsonb,
    usage_count INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Field-level permission control for monetization
CREATE TABLE IF NOT EXISTS field_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    field_id UUID NOT NULL,
    package_id UUID,
    access_level VARCHAR(50) DEFAULT 'free', -- 'free', 'registered', 'premium', 'enterprise'
    upgrade_prompt TEXT,
    visibility_rules JSONB DEFAULT '{}'::jsonb,
    display_conditions JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(field_id, package_id)
);

-- AI Generation Logs for tracking and optimization
CREATE TABLE IF NOT EXISTS ai_generation_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    project_id UUID,
    generation_type VARCHAR(50) NOT NULL, -- 'tool', 'field', 'prompt', 'calculation', 'report'
    prompt_used TEXT,
    model_used VARCHAR(100),
    response_metadata JSONB DEFAULT '{}'::jsonb,
    tokens_input INTEGER DEFAULT 0,
    tokens_output INTEGER DEFAULT 0,
    cost_estimate DECIMAL(10,6),
    duration_ms INTEGER,
    success BOOLEAN DEFAULT TRUE,
    error_message TEXT,
    optimization_hints JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Calculation Rules for Assessment Tools
CREATE TABLE IF NOT EXISTS calculation_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID,
    rule_name VARCHAR(255) NOT NULL,
    rule_type VARCHAR(50) NOT NULL, -- 'weighted', 'probability', 'scoring', 'decision_tree'
    base_score NUMERIC(5,2) DEFAULT 50.00,
    score_ranges JSONB DEFAULT '{}'::jsonb, -- Define score interpretation ranges
    factor_weights JSONB DEFAULT '{}'::jsonb, -- Weight configuration for factors
    outcome_mapping JSONB DEFAULT '{}'::jsonb, -- Map scores to outcomes
    calculation_formula TEXT,
    interpretation_guide TEXT,
    confidence_threshold NUMERIC(5,2) DEFAULT 70.00,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(project_id, rule_name)
);

-- Upgrade Prompts Configuration for monetization
CREATE TABLE IF NOT EXISTS upgrade_prompts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    package_id UUID,
    trigger_type VARCHAR(50) NOT NULL, -- 'field_locked', 'feature_limit', 'calculation_limit', 'usage_limit'
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    cta_text VARCHAR(100) DEFAULT 'Upgrade Now',
    cta_url VARCHAR(255) DEFAULT '/pricing',
    styling JSONB DEFAULT '{}'::jsonb, -- Custom CSS/styling options
    display_rules JSONB DEFAULT '{}'::jsonb, -- When to show
    priority INTEGER DEFAULT 1,
    conversion_rate NUMERIC(5,2) DEFAULT 0.00,
    impressions INTEGER DEFAULT 0,
    clicks INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tool Analytics Enhanced for v2
CREATE TABLE IF NOT EXISTS tool_analytics_v2 (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    session_id VARCHAR(255) NOT NULL,
    tool_version VARCHAR(20),
    interaction_type VARCHAR(50), -- 'view', 'start', 'complete', 'abandon'
    fields_completed JSONB DEFAULT '{}'::jsonb,
    fields_skipped JSONB DEFAULT '{}'::jsonb,
    calculation_result JSONB DEFAULT '{}'::jsonb,
    ai_interactions INTEGER DEFAULT 0,
    upgrade_prompts_shown INTEGER DEFAULT 0,
    upgrade_clicked BOOLEAN DEFAULT FALSE,
    time_spent_seconds INTEGER,
    completion_rate NUMERIC(5,2),
    device_type VARCHAR(50),
    browser VARCHAR(100),
    referrer VARCHAR(255),
    ip_address INET,
    location_data JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- AI Optimization Metrics
CREATE TABLE IF NOT EXISTS ai_optimization_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID,
    optimization_type VARCHAR(50), -- 'prompt', 'field', 'flow', 'calculation'
    before_state JSONB,
    after_state JSONB,
    improvement_metrics JSONB DEFAULT '{}'::jsonb,
    ai_confidence NUMERIC(5,2),
    applied BOOLEAN DEFAULT FALSE,
    user_feedback VARCHAR(20), -- 'positive', 'negative', 'neutral'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ========================================
-- ENHANCE EXISTING TABLES
-- ========================================

-- Check if projects table exists and add v2 columns
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'projects') THEN
        -- Add v2 enhancement columns to projects table
        ALTER TABLE projects 
        ADD COLUMN IF NOT EXISTS tool_type VARCHAR(50) DEFAULT 'custom',
        ADD COLUMN IF NOT EXISTS template_id UUID REFERENCES tool_templates(id),
        ADD COLUMN IF NOT EXISTS calculation_enabled BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS calculation_rule_id UUID REFERENCES calculation_rules(id),
        ADD COLUMN IF NOT EXISTS ai_metadata JSONB DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS ai_optimization_enabled BOOLEAN DEFAULT TRUE,
        ADD COLUMN IF NOT EXISTS generation_count INTEGER DEFAULT 0,
        ADD COLUMN IF NOT EXISTS last_optimized_at TIMESTAMP;
    END IF;
END
$$;

-- Check if project_fields table exists and add v2 columns
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'project_fields') THEN
        -- Add v2 enhancement columns to project_fields table
        ALTER TABLE project_fields 
        ADD COLUMN IF NOT EXISTS required_package_id UUID,
        ADD COLUMN IF NOT EXISTS weight_in_calculation NUMERIC(5,2) DEFAULT 0.00,
        ADD COLUMN IF NOT EXISTS calculation_type VARCHAR(50), -- 'additive', 'multiplicative', 'conditional'
        ADD COLUMN IF NOT EXISTS ai_generated BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS ai_metadata JSONB DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS display_conditions JSONB DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS value_mapping JSONB DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS help_text TEXT,
        ADD COLUMN IF NOT EXISTS error_messages JSONB DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS monetization_tier VARCHAR(50) DEFAULT 'free';
    END IF;
END
$$;

-- Check if project_choices table exists and add v2 columns
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'project_choices') THEN
        -- Add v2 enhancement columns to project_choices table
        ALTER TABLE project_choices 
        ADD COLUMN IF NOT EXISTS probability_weight NUMERIC(5,2) DEFAULT 50.00,
        ADD COLUMN IF NOT EXISTS outcome_contribution JSONB DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS is_premium_choice BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS explanation_text TEXT,
        ADD COLUMN IF NOT EXISTS impact_level VARCHAR(20), -- 'high', 'medium', 'low'
        ADD COLUMN IF NOT EXISTS color_code VARCHAR(7),
        ADD COLUMN IF NOT EXISTS icon_class VARCHAR(100);
    END IF;
END
$$;

-- ========================================
-- INDEXES FOR PERFORMANCE
-- ========================================

CREATE INDEX IF NOT EXISTS idx_tool_templates_category ON tool_templates(category);
CREATE INDEX IF NOT EXISTS idx_tool_templates_active ON tool_templates(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_field_permissions_field_id ON field_permissions(field_id);
CREATE INDEX IF NOT EXISTS idx_field_permissions_access_level ON field_permissions(access_level);
CREATE INDEX IF NOT EXISTS idx_ai_generation_logs_user_id ON ai_generation_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_generation_logs_project_id ON ai_generation_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_ai_generation_logs_created_at ON ai_generation_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_calculation_rules_project_id ON calculation_rules(project_id);
CREATE INDEX IF NOT EXISTS idx_upgrade_prompts_active ON upgrade_prompts(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_project_id ON tool_analytics_v2(project_id);
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_session_id ON tool_analytics_v2(session_id);
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_created_at ON tool_analytics_v2(created_at DESC);

-- ========================================
-- DEFAULT DATA INSERTION
-- ========================================

-- Insert default tool templates
INSERT INTO tool_templates (name, category, description, base_prompt, calculation_type, complexity_level, is_premium) VALUES
('Health Risk Assessment', 'assessment', 'Comprehensive health risk evaluation tool', 
 'You are a health assessment specialist. Create a detailed health risk evaluation that considers medical history, lifestyle factors, and current symptoms to provide personalized risk assessments and recommendations.',
 'probability', 4, FALSE),
('Creative Story Generator', 'creative', 'AI-powered interactive story creation', 
 'You are a creative writing assistant. Generate engaging, original stories based on user inputs including genre, characters, setting, and plot elements. Ensure stories are coherent, entertaining, and age-appropriate.',
 'none', 2, FALSE),
('Business ROI Calculator', 'business', 'Calculate return on investment with AI insights', 
 'You are a business analysis expert. Create sophisticated ROI calculations that consider multiple factors, market conditions, and risk assessments to provide accurate investment projections.',
 'weighted', 3, TRUE),
('Simple To-Do List', 'utility', 'Basic task management tool', 
 'You are a productivity assistant. Create a simple but effective to-do list manager that helps users organize, prioritize, and track their daily tasks efficiently.',
 'none', 1, FALSE),
('Interactive Quiz Builder', 'educational', 'Create and deploy custom quizzes', 
 'You are an educational content creator. Design interactive quizzes that test knowledge, provide immediate feedback, and track learning progress with detailed analytics.',
 'scoring', 2, FALSE),
('Career Path Advisor', 'assessment', 'AI career guidance and assessment', 
 'You are a career counselor. Analyze skills, interests, experience, and market trends to provide personalized career recommendations and development paths.',
 'weighted', 3, TRUE),
('Joke Generator Pro', 'creative', 'Generate custom jokes with AI', 
 'You are a comedy writer. Create original, appropriate jokes based on topics, style preferences, and audience type. Ensure humor is clever and inoffensive.',
 'none', 1, FALSE),
('Risk Analysis Tool', 'business', 'Comprehensive business risk assessment', 
 'You are a risk management consultant. Evaluate business risks across multiple dimensions including financial, operational, market, and regulatory factors.',
 'probability', 4, TRUE),
('Currency Converter Plus', 'utility', 'Real-time currency conversion with trends', 
 'You are a financial data specialist. Provide accurate currency conversions with historical trends, predictions, and market analysis.',
 'none', 2, FALSE),
('Learning Style Assessment', 'educational', 'Identify optimal learning approaches', 
 'You are an educational psychologist. Assess learning preferences and cognitive styles to recommend personalized learning strategies and resources.',
 'weighted', 3, FALSE)
ON CONFLICT (name) DO NOTHING;

-- Insert default upgrade prompts configurations
INSERT INTO upgrade_prompts (package_id, trigger_type, title, message, cta_text, priority) VALUES
(NULL, 'field_locked', 'Unlock Premium Features', 
 'Access advanced fields and get more detailed analysis with our premium tools. Upgrade now to unlock the full potential!',
 'Upgrade to Premium', 1),
(NULL, 'calculation_limit', 'Get Advanced Calculations', 
 'Premium users get access to sophisticated AI-powered calculations and detailed breakdowns. See how premium can help you make better decisions.',
 'View Premium Benefits', 2),
(NULL, 'feature_limit', 'You''ve Reached the Limit', 
 'Free accounts are limited to basic features. Upgrade to premium for unlimited access and advanced capabilities.',
 'Remove Limits Now', 3)
ON CONFLICT DO NOTHING;

-- ========================================
-- FUNCTIONS AND TRIGGERS
-- ========================================

-- Function to update timestamp columns
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE 'plpgsql';

-- Add update triggers for all v2 tables
DO $$
DECLARE
    t text;
BEGIN
    FOR t IN 
        SELECT table_name 
        FROM information_schema.columns 
        WHERE column_name = 'updated_at' 
        AND table_schema = 'public'
        AND table_name IN (
            'tool_templates', 
            'field_permissions', 
            'calculation_rules', 
            'upgrade_prompts'
        )
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS update_%I_updated_at ON %I', t, t);
        EXECUTE format('CREATE TRIGGER update_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()', t, t);
    END LOOP;
END
$$;

-- Function to track AI generation costs
CREATE OR REPLACE FUNCTION calculate_ai_cost(
    p_model VARCHAR,
    p_input_tokens INTEGER,
    p_output_tokens INTEGER
) RETURNS NUMERIC AS $$
DECLARE
    cost_per_1k_input NUMERIC;
    cost_per_1k_output NUMERIC;
BEGIN
    -- Claude pricing as of 2024 (update as needed)
    CASE p_model
        WHEN 'claude-3-opus-20240229' THEN
            cost_per_1k_input := 0.015;
            cost_per_1k_output := 0.075;
        WHEN 'claude-3-sonnet-20240229' THEN
            cost_per_1k_input := 0.003;
            cost_per_1k_output := 0.015;
        WHEN 'claude-3-haiku-20240307' THEN
            cost_per_1k_input := 0.00025;
            cost_per_1k_output := 0.00125;
        ELSE
            cost_per_1k_input := 0.01;
            cost_per_1k_output := 0.03;
    END CASE;
    
    RETURN (p_input_tokens * cost_per_1k_input / 1000) + 
           (p_output_tokens * cost_per_1k_output / 1000);
END;
$$ LANGUAGE 'plpgsql';

-- ========================================
-- MIGRATION COMPLETION
-- ========================================

-- Log migration success
INSERT INTO ai_generation_logs (
    generation_type, 
    prompt_used, 
    success, 
    response_metadata
) VALUES (
    'migration', 
    'Database migration to Prompt Engineer v2.0.0', 
    TRUE, 
    '{"version": "2.0.0", "timestamp": "' || CURRENT_TIMESTAMP || '"}'::jsonb
);

-- Output migration status
SELECT 'Prompt Engineer v2.0.0 database migration completed successfully!' as status;