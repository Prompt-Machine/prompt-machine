-- ========================================
-- PROMPT MACHINE v2.0.0rc DATABASE MIGRATION
-- ========================================
-- This migration upgrades the database from v1.5.0rc to v2.0.0rc
-- Adds field-level permissions, weight calculations, and AI metadata

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ========================================
-- NEW TABLES
-- ========================================

-- Tool Templates for AI-powered generation
CREATE TABLE IF NOT EXISTS tool_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL, -- 'assessment', 'creative', 'utility', 'business', 'educational'
    subcategory VARCHAR(100),
    base_prompt TEXT NOT NULL,
    system_instructions TEXT,
    field_suggestions JSONB DEFAULT '[]'::jsonb,
    calculation_type VARCHAR(50), -- 'weighted', 'scoring', 'probability', 'none'
    example_outputs JSONB DEFAULT '[]'::jsonb,
    complexity_level INTEGER DEFAULT 1, -- 1-5 scale
    requires_premium BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Field-level permission control
CREATE TABLE IF NOT EXISTS field_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    field_id UUID REFERENCES project_fields_v6(id) ON DELETE CASCADE,
    package_id UUID REFERENCES packages(id) ON DELETE SET NULL,
    access_level VARCHAR(50) DEFAULT 'free', -- 'free', 'registered', 'premium', 'enterprise'
    upgrade_prompt TEXT,
    visibility_rules JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(field_id, package_id)
);

-- AI Generation History
CREATE TABLE IF NOT EXISTS ai_generation_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    project_id UUID REFERENCES projects_v6(id) ON DELETE CASCADE,
    generation_type VARCHAR(50), -- 'tool', 'field', 'report', 'calculation'
    prompt_used TEXT,
    response_metadata JSONB,
    tokens_used INTEGER,
    success BOOLEAN DEFAULT TRUE,
    error_message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Calculation Rules for Assessment Tools
CREATE TABLE IF NOT EXISTS calculation_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects_v6(id) ON DELETE CASCADE,
    rule_name VARCHAR(255),
    rule_type VARCHAR(50), -- 'weighted_sum', 'probability', 'scoring_matrix', 'decision_tree'
    base_score NUMERIC DEFAULT 0,
    score_ranges JSONB, -- Define ranges for results
    factor_weights JSONB, -- Weight configuration for factors
    outcome_mapping JSONB, -- Map scores to outcomes
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tool Analytics Enhanced
CREATE TABLE IF NOT EXISTS tool_analytics_v2 (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID REFERENCES projects_v6(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    session_id VARCHAR(255),
    tool_version VARCHAR(20),
    fields_completed JSONB,
    fields_skipped JSONB,
    calculation_result JSONB,
    upgrade_prompts_shown INTEGER DEFAULT 0,
    upgrade_clicked BOOLEAN DEFAULT FALSE,
    time_spent_seconds INTEGER,
    device_type VARCHAR(50),
    browser VARCHAR(100),
    ip_address INET,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Upgrade Prompts Configuration
CREATE TABLE IF NOT EXISTS upgrade_prompts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    package_id UUID REFERENCES packages(id) ON DELETE CASCADE,
    trigger_type VARCHAR(50), -- 'field_locked', 'feature_limit', 'calculation_limit'
    title VARCHAR(255),
    message TEXT,
    cta_text VARCHAR(100),
    cta_url VARCHAR(255),
    styling JSONB, -- Custom CSS/styling options
    priority INTEGER DEFAULT 1,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ========================================
-- ALTER EXISTING TABLES
-- ========================================

-- Enhance projects_v6 table
ALTER TABLE projects_v6 
ADD COLUMN IF NOT EXISTS tool_type VARCHAR(50) DEFAULT 'custom',
ADD COLUMN IF NOT EXISTS template_id UUID REFERENCES tool_templates(id),
ADD COLUMN IF NOT EXISTS calculation_enabled BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS calculation_rule_id UUID REFERENCES calculation_rules(id),
ADD COLUMN IF NOT EXISTS ai_metadata JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS version VARCHAR(20) DEFAULT '1.0.0',
ADD COLUMN IF NOT EXISTS parent_version_id UUID REFERENCES projects_v6(id),
ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS published_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS total_fields_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS premium_fields_count INTEGER DEFAULT 0;

-- Enhance project_fields_v6 table
ALTER TABLE project_fields_v6 
ADD COLUMN IF NOT EXISTS required_package_id UUID REFERENCES packages(id),
ADD COLUMN IF NOT EXISTS weight_in_calculation NUMERIC DEFAULT 0,
ADD COLUMN IF NOT EXISTS calculation_type VARCHAR(50), -- 'additive', 'multiplicative', 'conditional'
ADD COLUMN IF NOT EXISTS ai_generated BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS ai_metadata JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS display_conditions JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS value_mapping JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS help_text TEXT,
ADD COLUMN IF NOT EXISTS error_message TEXT,
ADD COLUMN IF NOT EXISTS min_value NUMERIC,
ADD COLUMN IF NOT EXISTS max_value NUMERIC,
ADD COLUMN IF NOT EXISTS regex_pattern VARCHAR(500),
ADD COLUMN IF NOT EXISTS is_premium BOOLEAN DEFAULT FALSE;

-- Enhance project_choices_v6 table
ALTER TABLE project_choices_v6 
ADD COLUMN IF NOT EXISTS probability_weight NUMERIC DEFAULT 0,
ADD COLUMN IF NOT EXISTS outcome_contribution JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS is_premium_choice BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS explanation_text TEXT,
ADD COLUMN IF NOT EXISTS color_code VARCHAR(7), -- For visual indicators
ADD COLUMN IF NOT EXISTS icon_class VARCHAR(100); -- For icon display

-- Enhance project_steps_v6 table
ALTER TABLE project_steps_v6
ADD COLUMN IF NOT EXISTS completion_required BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS progress_weight NUMERIC DEFAULT 1,
ADD COLUMN IF NOT EXISTS conditional_display JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS help_content TEXT,
ADD COLUMN IF NOT EXISTS required_package_id UUID REFERENCES packages(id);

-- ========================================
-- INDEXES FOR PERFORMANCE
-- ========================================

CREATE INDEX IF NOT EXISTS idx_field_permissions_field_id ON field_permissions(field_id);
CREATE INDEX IF NOT EXISTS idx_field_permissions_package_id ON field_permissions(package_id);
CREATE INDEX IF NOT EXISTS idx_tool_templates_category ON tool_templates(category);
CREATE INDEX IF NOT EXISTS idx_projects_v6_template_id ON projects_v6(template_id);
CREATE INDEX IF NOT EXISTS idx_projects_v6_tool_type ON projects_v6(tool_type);
CREATE INDEX IF NOT EXISTS idx_calculation_rules_project_id ON calculation_rules(project_id);
CREATE INDEX IF NOT EXISTS idx_ai_generation_logs_user_id ON ai_generation_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_generation_logs_project_id ON ai_generation_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_project_id ON tool_analytics_v2(project_id);
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_created_at ON tool_analytics_v2(created_at);

-- ========================================
-- DEFAULT DATA INSERTION
-- ========================================

-- Insert default tool templates
INSERT INTO tool_templates (name, category, subcategory, base_prompt, calculation_type, complexity_level) VALUES
('Health Risk Assessment', 'assessment', 'medical', 'Create a comprehensive health risk assessment tool', 'probability', 3),
('Story Generator', 'creative', 'writing', 'Create an interactive story writing assistant', 'none', 2),
('Business Plan Builder', 'business', 'planning', 'Create a business plan development tool', 'scoring', 4),
('Currency Converter', 'utility', 'finance', 'Create a multi-currency conversion tool', 'none', 1),
('Quiz Builder', 'educational', 'testing', 'Create an interactive quiz or test', 'scoring', 2),
('Symptom Checker', 'assessment', 'medical', 'Create a medical symptom evaluation tool', 'weighted', 4),
('Joke Generator', 'creative', 'humor', 'Create a customizable joke generation tool', 'none', 1),
('Risk Calculator', 'business', 'analysis', 'Create a business risk assessment calculator', 'probability', 3),
('To-Do List', 'utility', 'productivity', 'Create a task management tool', 'none', 1),
('Career Assessment', 'educational', 'guidance', 'Create a career path assessment tool', 'weighted', 3)
ON CONFLICT (name) DO NOTHING;

-- Insert default upgrade prompts
INSERT INTO upgrade_prompts (package_id, trigger_type, title, message, cta_text, priority) 
SELECT 
    p.id, 
    'field_locked',
    'Unlock Premium Features',
    'This advanced feature requires a premium subscription. Upgrade to access all professional assessment tools and detailed analysis.',
    'Upgrade Now',
    1
FROM packages p WHERE p.name = 'premium'
ON CONFLICT DO NOTHING;

-- ========================================
-- FUNCTIONS AND TRIGGERS
-- ========================================

-- Function to update timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add update triggers
CREATE TRIGGER update_tool_templates_updated_at BEFORE UPDATE ON tool_templates
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_calculation_rules_updated_at BEFORE UPDATE ON calculation_rules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Function to calculate field counts
CREATE OR REPLACE FUNCTION update_field_counts()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE projects_v6 
    SET 
        total_fields_count = (
            SELECT COUNT(*) 
            FROM project_fields_v6 pf
            JOIN project_steps_v6 ps ON pf.step_id = ps.id
            WHERE ps.project_id = NEW.project_id
        ),
        premium_fields_count = (
            SELECT COUNT(*) 
            FROM project_fields_v6 pf
            JOIN project_steps_v6 ps ON pf.step_id = ps.id
            WHERE ps.project_id = NEW.project_id 
            AND pf.is_premium = TRUE
        )
    WHERE id = NEW.project_id;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add trigger for field count updates
CREATE TRIGGER update_project_field_counts 
AFTER INSERT OR UPDATE OR DELETE ON project_fields_v6
    FOR EACH ROW EXECUTE FUNCTION update_field_counts();

-- ========================================
-- PERMISSIONS AND SECURITY
-- ========================================

-- Grant appropriate permissions (adjust based on your database user)
-- GRANT ALL ON ALL TABLES IN SCHEMA public TO promptmachine_userbeta;
-- GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO promptmachine_userbeta;
-- GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO promptmachine_userbeta;

-- ========================================
-- MIGRATION COMPLETION
-- ========================================

-- Record migration
INSERT INTO schema_migrations (version, migrated_at) 
VALUES ('v2.0.0rc', CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;

-- Output migration status
SELECT 'Database migration to v2.0.0rc completed successfully!' as status;
