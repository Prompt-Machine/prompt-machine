-- ========================================
-- Prompt Engineer v2 & Semantic Versioning System
-- Database Migration
-- Version: 1.0.0-beta.1
-- ========================================

-- ========================================
-- PART 1: PROMPT ENGINEER v2 TABLES
-- ========================================

-- Tool Templates table (predefined tool templates)
CREATE TABLE IF NOT EXISTS tool_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    category VARCHAR(100),
    tool_type VARCHAR(50), -- assessment, creative, utility, business, educational
    prompt_template TEXT,
    system_prompt TEXT,
    field_schema JSONB, -- Predefined field structure
    calculation_type VARCHAR(50), -- weighted, percentage, scoring, custom
    settings JSONB DEFAULT '{}',
    tags TEXT[],
    usage_count INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    is_premium BOOLEAN DEFAULT FALSE,
    version VARCHAR(20) DEFAULT '1.0.0',
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- AI Generation Logs (track all AI requests for cost and optimization)
CREATE TABLE IF NOT EXISTS ai_generation_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    generation_type VARCHAR(50), -- tool_analysis, tool_generation, prompt_optimization, field_suggestion
    model_used VARCHAR(100),
    prompt_used TEXT,
    response TEXT,
    input_tokens INTEGER,
    output_tokens INTEGER,
    total_tokens INTEGER,
    estimated_cost DECIMAL(10,6),
    duration_ms INTEGER,
    success BOOLEAN DEFAULT TRUE,
    error_message TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- AI Optimization Metrics (track tool optimization performance)
CREATE TABLE IF NOT EXISTS ai_optimization_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    optimization_type VARCHAR(50), -- prompt, fields, calculation, overall
    before_score DECIMAL(5,2),
    after_score DECIMAL(5,2),
    improvement_percentage DECIMAL(5,2),
    optimization_details JSONB,
    user_feedback_score INTEGER CHECK (user_feedback_score >= 1 AND user_feedback_score <= 5),
    applied BOOLEAN DEFAULT FALSE,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Calculation Rules (for assessment and scoring tools)
CREATE TABLE IF NOT EXISTS calculation_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    rule_name VARCHAR(255),
    calculation_type VARCHAR(50), -- weighted, percentage, formula, conditional
    input_fields JSONB, -- Array of field IDs and their weights/formulas
    calculation_formula TEXT, -- Mathematical formula or logic
    output_field VARCHAR(255),
    output_format VARCHAR(50), -- number, percentage, text, score
    thresholds JSONB, -- Score ranges and their interpretations
    conditions JSONB, -- Conditional logic for complex calculations
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Field Permissions (control access to premium fields)
CREATE TABLE IF NOT EXISTS field_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    field_id UUID REFERENCES project_fields(id) ON DELETE CASCADE,
    permission_type VARCHAR(50), -- view, edit, calculate
    required_plan VARCHAR(100), -- Plan slug required for access
    required_package UUID REFERENCES monetization_packages(id),
    upgrade_prompt TEXT,
    usage_limit INTEGER, -- Max uses per period
    current_usage INTEGER DEFAULT 0,
    reset_period VARCHAR(20), -- daily, weekly, monthly
    last_reset TIMESTAMP,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(project_id, field_id, permission_type)
);

-- Field Stats (track field usage and performance)
CREATE TABLE IF NOT EXISTS field_stats (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    field_id UUID REFERENCES project_fields(id) ON DELETE CASCADE,
    total_uses INTEGER DEFAULT 0,
    unique_users INTEGER DEFAULT 0,
    avg_completion_time INTEGER, -- in seconds
    error_count INTEGER DEFAULT 0,
    validation_failures INTEGER DEFAULT 0,
    user_feedback JSONB DEFAULT '[]',
    performance_score DECIMAL(5,2),
    last_used TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(project_id, field_id)
);

-- Tool Analytics v2 (enhanced analytics for PE2)
CREATE TABLE IF NOT EXISTS tool_analytics_v2 (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    session_id VARCHAR(255),
    event_type VARCHAR(50), -- created, executed, optimized, deployed, shared
    execution_time_ms INTEGER,
    input_data JSONB,
    output_data JSONB,
    ai_tokens_used INTEGER,
    ai_cost DECIMAL(10,6),
    calculation_results JSONB,
    user_satisfaction INTEGER CHECK (user_satisfaction >= 1 AND user_satisfaction <= 5),
    error_occurred BOOLEAN DEFAULT FALSE,
    error_details TEXT,
    upgrade_prompted BOOLEAN DEFAULT FALSE,
    upgrade_converted BOOLEAN DEFAULT FALSE,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Upgrade Prompts (monetization messages)
CREATE TABLE IF NOT EXISTS upgrade_prompts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    feature_type VARCHAR(100), -- field_access, api_calls, storage, etc
    trigger_condition JSONB, -- Conditions that trigger this prompt
    message_title VARCHAR(255),
    message_body TEXT,
    cta_text VARCHAR(100),
    cta_url VARCHAR(255),
    style JSONB, -- CSS/styling information
    priority INTEGER DEFAULT 5,
    is_dismissible BOOLEAN DEFAULT TRUE,
    show_frequency VARCHAR(50), -- once, daily, always
    target_plans TEXT[], -- Which plans see this
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ========================================
-- PART 2: SEMANTIC VERSIONING SYSTEM
-- ========================================

-- Module Versions (track current version of each module)
CREATE TABLE IF NOT EXISTS module_versions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    module_name VARCHAR(100) UNIQUE NOT NULL,
    current_version VARCHAR(20) NOT NULL, -- X.Y.Z format
    stage VARCHAR(20), -- beta, rc, stable
    stage_number INTEGER, -- For beta.N or rc.N
    major_version INTEGER NOT NULL,
    minor_version INTEGER NOT NULL,
    patch_version INTEGER NOT NULL,
    previous_version VARCHAR(20),
    description TEXT,
    release_notes TEXT,
    breaking_changes BOOLEAN DEFAULT FALSE,
    auto_update_enabled BOOLEAN DEFAULT TRUE,
    last_checked TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Version History (complete changelog)
CREATE TABLE IF NOT EXISTS version_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    module_name VARCHAR(100) NOT NULL,
    version VARCHAR(20) NOT NULL,
    version_type VARCHAR(20), -- major, minor, patch
    stage VARCHAR(20), -- beta, rc, stable
    stage_number INTEGER,
    release_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    released_by UUID REFERENCES users(id),
    auto_generated BOOLEAN DEFAULT FALSE,
    summary TEXT,
    detailed_changes JSONB, -- Array of change objects
    breaking_changes JSONB, -- List of breaking changes if any
    migration_notes TEXT,
    rollback_version VARCHAR(20), -- Version to rollback to if needed
    downloads INTEGER DEFAULT 0,
    rating DECIMAL(3,2),
    is_current BOOLEAN DEFAULT FALSE,
    is_deprecated BOOLEAN DEFAULT FALSE,
    deprecated_reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Version Changes (individual changes that trigger version updates)
CREATE TABLE IF NOT EXISTS version_changes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    module_name VARCHAR(100) NOT NULL,
    change_type VARCHAR(50), -- feature, bugfix, enhancement, breaking, security, performance
    severity VARCHAR(20), -- critical, major, minor, trivial
    category VARCHAR(100), -- database, api, ui, service, configuration
    file_path TEXT,
    description TEXT NOT NULL,
    technical_details JSONB,
    impact_analysis JSONB, -- What this change affects
    version_impact VARCHAR(20), -- major, minor, patch
    auto_detected BOOLEAN DEFAULT TRUE,
    detection_confidence DECIMAL(3,2), -- 0.00 to 1.00
    reviewed BOOLEAN DEFAULT FALSE,
    reviewed_by UUID REFERENCES users(id),
    included_in_version VARCHAR(20),
    commit_hash VARCHAR(100),
    pull_request_id VARCHAR(50),
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Version Rules (configurable rules for version detection)
CREATE TABLE IF NOT EXISTS version_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    rule_name VARCHAR(100) NOT NULL,
    rule_type VARCHAR(50), -- file_change, api_change, db_change, dependency_change
    pattern TEXT, -- Regex or glob pattern to match
    category VARCHAR(100),
    version_impact VARCHAR(20), -- major, minor, patch
    conditions JSONB, -- Additional conditions for the rule
    priority INTEGER DEFAULT 5,
    is_active BOOLEAN DEFAULT TRUE,
    description TEXT,
    examples JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Version Dependencies (track module dependencies)
CREATE TABLE IF NOT EXISTS version_dependencies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    module_name VARCHAR(100) NOT NULL,
    module_version VARCHAR(20) NOT NULL,
    depends_on_module VARCHAR(100) NOT NULL,
    minimum_version VARCHAR(20) NOT NULL,
    maximum_version VARCHAR(20),
    is_required BOOLEAN DEFAULT TRUE,
    dependency_type VARCHAR(50), -- runtime, development, optional
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Version Compatibility Matrix (track compatibility between versions)
CREATE TABLE IF NOT EXISTS version_compatibility (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    module_name VARCHAR(100) NOT NULL,
    version_from VARCHAR(20) NOT NULL,
    version_to VARCHAR(20) NOT NULL,
    is_compatible BOOLEAN DEFAULT TRUE,
    requires_migration BOOLEAN DEFAULT FALSE,
    migration_script TEXT,
    compatibility_notes TEXT,
    tested BOOLEAN DEFAULT FALSE,
    tested_by UUID REFERENCES users(id),
    test_date TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Version Metrics (track version performance and adoption)
CREATE TABLE IF NOT EXISTS version_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    module_name VARCHAR(100) NOT NULL,
    version VARCHAR(20) NOT NULL,
    metric_date DATE NOT NULL,
    active_installations INTEGER DEFAULT 0,
    new_installations INTEGER DEFAULT 0,
    upgrades_from_previous INTEGER DEFAULT 0,
    rollbacks INTEGER DEFAULT 0,
    error_count INTEGER DEFAULT 0,
    performance_score DECIMAL(5,2),
    user_satisfaction DECIMAL(3,2),
    api_calls INTEGER DEFAULT 0,
    average_response_time INTEGER, -- in ms
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(module_name, version, metric_date)
);

-- ========================================
-- INDEXES FOR PERFORMANCE
-- ========================================

-- PE2 Indexes
CREATE INDEX IF NOT EXISTS idx_tool_templates_category ON tool_templates(category);
CREATE INDEX IF NOT EXISTS idx_tool_templates_active ON tool_templates(is_active);
CREATE INDEX IF NOT EXISTS idx_ai_generation_logs_user ON ai_generation_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_generation_logs_project ON ai_generation_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_ai_generation_logs_type ON ai_generation_logs(generation_type);
CREATE INDEX IF NOT EXISTS idx_ai_generation_logs_created ON ai_generation_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_optimization_metrics_project ON ai_optimization_metrics(project_id);
CREATE INDEX IF NOT EXISTS idx_calculation_rules_project ON calculation_rules(project_id);
CREATE INDEX IF NOT EXISTS idx_calculation_rules_active ON calculation_rules(is_active);
CREATE INDEX IF NOT EXISTS idx_field_permissions_project_field ON field_permissions(project_id, field_id);
CREATE INDEX IF NOT EXISTS idx_field_stats_project_field ON field_stats(project_id, field_id);
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_project ON tool_analytics_v2(project_id);
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_user ON tool_analytics_v2(user_id);
CREATE INDEX IF NOT EXISTS idx_tool_analytics_v2_created ON tool_analytics_v2(created_at DESC);

-- Versioning Indexes
CREATE INDEX IF NOT EXISTS idx_module_versions_name ON module_versions(module_name);
CREATE INDEX IF NOT EXISTS idx_version_history_module ON version_history(module_name);
CREATE INDEX IF NOT EXISTS idx_version_history_current ON version_history(is_current);
CREATE INDEX IF NOT EXISTS idx_version_changes_module ON version_changes(module_name);
CREATE INDEX IF NOT EXISTS idx_version_changes_type ON version_changes(change_type);
CREATE INDEX IF NOT EXISTS idx_version_rules_active ON version_rules(is_active);
CREATE INDEX IF NOT EXISTS idx_version_dependencies_module ON version_dependencies(module_name, module_version);
CREATE INDEX IF NOT EXISTS idx_version_metrics_module_date ON version_metrics(module_name, metric_date DESC);

-- ========================================
-- INITIAL DATA FOR VERSIONING SYSTEM
-- ========================================

-- Insert initial version for Prompt Engineer v2
INSERT INTO module_versions (
    module_name,
    current_version,
    stage,
    stage_number,
    major_version,
    minor_version,
    patch_version,
    description,
    release_notes
) VALUES (
    'prompt-engineer-v2',
    '1.0.0-beta.1',
    'beta',
    1,
    1, 0, 0,
    'Prompt Engineer v2 - Universal AI Tool Generator',
    'Initial beta release of the revolutionary PE2 system with AI self-optimization'
) ON CONFLICT (module_name) DO NOTHING;

-- Insert initial version rules
INSERT INTO version_rules (rule_name, rule_type, pattern, category, version_impact, priority, description) VALUES
('Database Schema Change - Breaking', 'db_change', 'ALTER TABLE.*(DROP|RENAME|TYPE)', 'database', 'major', 10, 'Breaking database schema changes'),
('Database Schema Change - Additive', 'db_change', 'ALTER TABLE.*ADD', 'database', 'minor', 8, 'Non-breaking database additions'),
('API Endpoint Addition', 'api_change', 'router\.(post|get|put|delete).*new', 'api', 'minor', 7, 'New API endpoints'),
('API Breaking Change', 'api_change', 'breaking.*api|removed.*endpoint', 'api', 'major', 10, 'Breaking API changes'),
('Bug Fix', 'file_change', 'fix|patch|bugfix|hotfix', 'general', 'patch', 5, 'Bug fixes and patches'),
('New Feature', 'file_change', 'feat|feature|add.*functionality', 'general', 'minor', 7, 'New features'),
('Security Fix', 'file_change', 'security|vulnerability|CVE', 'security', 'patch', 9, 'Security patches')
ON CONFLICT DO NOTHING;

-- Insert initial version history entry
INSERT INTO version_history (
    module_name,
    version,
    version_type,
    stage,
    stage_number,
    summary,
    detailed_changes,
    is_current,
    auto_generated
) VALUES (
    'prompt-engineer-v2',
    '1.0.0-beta.1',
    'major',
    'beta',
    1,
    'Initial release of Prompt Engineer v2 with universal tool generation',
    '[
        {"type": "feature", "description": "Universal tool generator with AI analysis"},
        {"type": "feature", "description": "Calculation engine for assessment tools"},
        {"type": "feature", "description": "Field permission system for monetization"},
        {"type": "feature", "description": "Multi-layered prompt architecture"},
        {"type": "feature", "description": "Semantic versioning system"}
    ]'::jsonb,
    TRUE,
    FALSE
) ON CONFLICT DO NOTHING;

-- ========================================
-- MIGRATION COMPLETION MESSAGE
-- ========================================
DO $$
BEGIN
    RAISE NOTICE 'PE2 and Versioning System Migration Complete!';
    RAISE NOTICE 'Tables Created:';
    RAISE NOTICE '  - PE2: tool_templates, ai_generation_logs, ai_optimization_metrics, calculation_rules';
    RAISE NOTICE '  - PE2: field_permissions, field_stats, tool_analytics_v2, upgrade_prompts';
    RAISE NOTICE '  - Versioning: module_versions, version_history, version_changes, version_rules';
    RAISE NOTICE '  - Versioning: version_dependencies, version_compatibility, version_metrics';
    RAISE NOTICE 'Current PE2 Version: 1.0.0-beta.1';
END $$;