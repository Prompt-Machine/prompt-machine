-- =====================================================
-- PROMPT ENGINEER 2.5 (PE2.5) DATABASE SCHEMA
-- Version: 2.5.0-beta
-- Description: Unified AI Tool Builder combining Legacy PE v3.8.0rc and PE2 v1.0.0-beta
-- Features: Multi-layered prompts, field monetization, assessment scoring,
--           self-optimization, wizard mode, conditional logic
-- =====================================================

-- Enable UUID extension if not exists
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- PE2.5 PROJECTS TABLE
-- Core project configuration with all advanced features
-- =====================================================
CREATE TABLE IF NOT EXISTS pe25_projects (
    id SERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Basic Info
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE,
    description TEXT,
    public_description TEXT, -- SEO optimized description
    category VARCHAR(100) DEFAULT 'general',

    -- Prompt Architecture (multi-layer support)
    -- Types: 'single', 'multi-layer'
    -- Multi-layer structure: {type, master_prompt, specialist_prompts[], synthesis_prompt}
    prompt_architecture JSONB DEFAULT '{"type": "single"}',

    -- Single prompts (for simple tools)
    system_prompt TEXT,
    execution_prompt TEXT,

    -- AI Settings (per-project override)
    ai_provider VARCHAR(50) DEFAULT 'anthropic',
    ai_model VARCHAR(100),
    use_global_ai_settings BOOLEAN DEFAULT true,
    max_tokens INTEGER DEFAULT 4096,
    temperature NUMERIC(3,2) DEFAULT 0.7,

    -- Caching
    cache_enabled BOOLEAN DEFAULT true,
    cache_ttl INTEGER DEFAULT 3600, -- seconds

    -- Monetization
    monetization_enabled BOOLEAN DEFAULT false,
    monetization_config JSONB DEFAULT '{}',
    -- Structure: {model: 'freemium'|'premium'|'pay-per-use', pricing: {...}}

    -- Output Features
    enable_image_generation BOOLEAN DEFAULT false,
    image_generation_config JSONB DEFAULT '{}',
    enable_pdf_generation BOOLEAN DEFAULT true,
    pdf_config JSONB DEFAULT '{}',
    enable_public_gallery BOOLEAN DEFAULT false,

    -- Self-Optimization
    self_optimization_enabled BOOLEAN DEFAULT false,
    optimization_metrics JSONB DEFAULT '{}',
    -- Structure: {avg_rating, total_feedback, improvement_suggestions[], last_optimization}

    -- Assessment/Scoring Tools
    is_assessment_tool BOOLEAN DEFAULT false,
    scoring_algorithm JSONB DEFAULT '{}',
    -- Structure: {type: 'weighted'|'decision_tree'|'matrix', config: {...}}

    -- Wizard Mode (multi-step forms)
    wizard_enabled BOOLEAN DEFAULT false,
    wizard_steps JSONB DEFAULT '[]',
    -- Structure: [{name, description, field_ids[]}]
    wizard_config JSONB DEFAULT '{}',

    -- Target & Complexity
    target_audience VARCHAR(100) DEFAULT 'general',
    complexity_level VARCHAR(50) DEFAULT 'moderate',
    output_style VARCHAR(50) DEFAULT 'detailed',

    -- Status & Visibility
    status VARCHAR(50) DEFAULT 'draft', -- draft, active, archived
    is_public BOOLEAN DEFAULT false,

    -- SEO & Discovery
    seo_meta JSONB DEFAULT '{}',
    -- Structure: {title, description, keywords[], og_image}

    -- Estimates
    estimated_tokens_per_run INTEGER,
    estimated_cost_per_run NUMERIC(10,6),
    estimated_response_time_seconds NUMERIC(5,2),

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PE2.5 FIELDS TABLE
-- Enhanced field system with monetization, scoring, conditional logic
-- =====================================================
CREATE TABLE IF NOT EXISTS pe25_fields (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,

    -- Basic Field Info
    name VARCHAR(255) NOT NULL,
    label VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL DEFAULT 'text',
    -- Types: text, textarea, number, email, url, tel, date, time, datetime,
    --        select, radio, checkbox, slider, color, file, hidden
    description TEXT,
    placeholder TEXT,
    help_text TEXT,

    -- Validation
    required BOOLEAN DEFAULT false,
    validation JSONB DEFAULT '{}',
    -- Structure: {min, max, minLength, maxLength, pattern, custom_message}

    -- Options (for select, radio, checkbox)
    options JSONB DEFAULT '[]',
    -- Structure: [{value, label, score?}] -- score for assessment tools

    -- Conditional Logic
    conditional_logic JSONB,
    -- Structure: {show_when: [{field, operator, value}], action: 'show'|'hide'|'require'}
    -- Operators: equals, not_equals, contains, greater_than, less_than, is_empty, is_not_empty

    -- Monetization (field-level)
    is_premium BOOLEAN DEFAULT false,
    premium_message TEXT DEFAULT 'Upgrade to access this feature',
    premium_config JSONB DEFAULT '{}',

    -- Assessment/Scoring
    weight INTEGER DEFAULT 0, -- 0-100 for weighted scoring
    scoring_values JSONB, -- Maps option values to scores
    score_category VARCHAR(100), -- Category for grouped scoring

    -- Wizard Configuration
    wizard_step INTEGER DEFAULT 0, -- Which step this field appears in

    -- Display
    display_order INTEGER DEFAULT 0,
    display_width VARCHAR(50) DEFAULT 'full', -- full, half, third

    -- Slider specific
    slider_min NUMERIC,
    slider_max NUMERIC,
    slider_step NUMERIC,
    slider_unit VARCHAR(50),

    -- AI Features
    ai_generated BOOLEAN DEFAULT false,
    ai_suggestions_enabled BOOLEAN DEFAULT false,

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PE2.5 PROMPT LAYERS TABLE
-- Multi-layered prompt architecture for sophisticated AI tools
-- =====================================================
CREATE TABLE IF NOT EXISTS pe25_prompt_layers (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,

    -- Layer Configuration
    layer_type VARCHAR(50) NOT NULL, -- master, specialist, synthesis, refinement
    name VARCHAR(255),
    description TEXT,

    -- Prompt Content
    prompt_content TEXT NOT NULL,

    -- Specialist Configuration (for specialist layers)
    specialist_domain VARCHAR(100), -- e.g., 'technical', 'creative', 'analytical'
    specialist_expertise TEXT,

    -- Execution
    execution_order INTEGER DEFAULT 0,
    is_enabled BOOLEAN DEFAULT true,

    -- Configuration
    config JSONB DEFAULT '{}',
    -- Structure varies by type:
    -- master: {orchestration_strategy, output_format}
    -- specialist: {domain_context, focus_areas[], max_tokens}
    -- synthesis: {combination_strategy, priority_weights}
    -- refinement: {improvement_focus, iteration_limit}

    -- Model Override (optional per-layer model)
    model_override VARCHAR(100),

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PE2.5 DEPLOYMENTS TABLE
-- Deployment tracking with advanced configuration
-- =====================================================
CREATE TABLE IF NOT EXISTS pe25_deployments (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,
    deployment_id INTEGER REFERENCES deployments(id) ON DELETE CASCADE,

    -- Deployment Info
    subdomain VARCHAR(100) NOT NULL,
    custom_domain VARCHAR(255),

    -- Status
    is_active BOOLEAN DEFAULT true,

    -- Configuration
    config JSONB DEFAULT '{}',
    -- Structure: {theme, branding, custom_css, analytics_id}

    -- SSL & Security
    ssl_enabled BOOLEAN DEFAULT true,

    -- Analytics
    analytics_enabled BOOLEAN DEFAULT true,

    -- Metadata
    deployed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    CONSTRAINT pe25_deployments_subdomain_unique UNIQUE(subdomain)
);

-- =====================================================
-- PE2.5 TEST RUNS TABLE
-- Track test executions with feedback for optimization
-- =====================================================
CREATE TABLE IF NOT EXISTS pe25_test_runs (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,

    -- Test Input/Output
    input_data JSONB NOT NULL,
    output_data JSONB,
    ai_response TEXT,

    -- For multi-layer tests
    layer_outputs JSONB, -- Store each layer's output
    -- Structure: [{layer_id, layer_type, output, tokens, duration_ms}]

    -- Performance Metrics
    execution_time_ms INTEGER,
    tokens_used INTEGER,
    cost_incurred NUMERIC(10,6),
    model_used VARCHAR(100),

    -- Result Status
    success BOOLEAN DEFAULT true,
    error_message TEXT,

    -- Self-Optimization Feedback
    user_rating INTEGER CHECK (user_rating >= 1 AND user_rating <= 5),
    user_feedback TEXT,
    feedback_categories JSONB, -- {accuracy, relevance, clarity, completeness}

    -- Assessment Results (if assessment tool)
    assessment_score NUMERIC(10,2),
    assessment_breakdown JSONB, -- Detailed scoring by category

    -- Metadata
    test_type VARCHAR(50) DEFAULT 'manual', -- manual, ai_generated, automated
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PE2.5 OPTIMIZATION HISTORY TABLE
-- Track self-optimization changes and results
-- =====================================================
CREATE TABLE IF NOT EXISTS pe25_optimization_history (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,

    -- Optimization Details
    optimization_type VARCHAR(50) NOT NULL, -- prompt, field, scoring, architecture
    target_component VARCHAR(255), -- Which specific component was optimized

    -- Before/After Values
    previous_value TEXT,
    new_value TEXT,

    -- Reasoning
    improvement_reason TEXT,
    ai_analysis TEXT,

    -- Performance Comparison
    performance_before JSONB,
    performance_after JSONB,
    -- Structure: {avg_rating, success_rate, avg_tokens, user_satisfaction}

    -- Approval Status
    auto_applied BOOLEAN DEFAULT false,
    approved_by UUID REFERENCES users(id),
    approved_at TIMESTAMP WITH TIME ZONE,

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PE2.5 AI CHAT LOG TABLE
-- Store AI chat collaboration during tool building
-- =====================================================
CREATE TABLE IF NOT EXISTS pe25_ai_chat_log (
    id SERIAL PRIMARY KEY,
    project_id INTEGER REFERENCES pe25_projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Message Info
    message_type VARCHAR(50) NOT NULL, -- user, assistant, system, suggestion
    message_content TEXT NOT NULL,

    -- Suggestions (if applicable)
    suggestions JSONB, -- Structured suggestions from AI
    suggestion_applied BOOLEAN DEFAULT false,

    -- Context
    builder_step INTEGER, -- Which step of the builder
    context_snapshot JSONB, -- Snapshot of tool state at message time

    -- Metadata
    tokens_used INTEGER,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PE2.5 TEMPLATES TABLE
-- Pre-built templates for quick tool creation
-- =====================================================
CREATE TABLE IF NOT EXISTS pe25_templates (
    id SERIAL PRIMARY KEY,

    -- Template Info
    name VARCHAR(255) NOT NULL,
    description TEXT,
    category VARCHAR(100),

    -- Template Type
    template_type VARCHAR(50) DEFAULT 'full', -- full, prompt_only, fields_only

    -- Configuration
    prompt_architecture JSONB,
    system_prompt TEXT,
    execution_prompt TEXT,
    fields_config JSONB, -- Pre-configured fields
    wizard_config JSONB,

    -- Assessment Template (if applicable)
    scoring_algorithm JSONB,

    -- Visibility
    is_public BOOLEAN DEFAULT true,
    is_featured BOOLEAN DEFAULT false,

    -- Usage Stats
    usage_count INTEGER DEFAULT 0,

    -- Creator
    created_by UUID REFERENCES users(id),

    -- Metadata
    tags JSONB DEFAULT '[]',
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PE2.5 A/B TESTS TABLE
-- Track A/B testing for prompt optimization
-- =====================================================
CREATE TABLE IF NOT EXISTS pe25_ab_tests (
    id SERIAL PRIMARY KEY,
    project_id INTEGER REFERENCES pe25_projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Variants
    variant_a JSONB NOT NULL,
    variant_b JSONB NOT NULL,

    -- Results
    winner VARCHAR(1), -- 'A' or 'B'
    scores JSONB,
    -- Structure: {variantA: {score, strengths[], weaknesses[]}, variantB: {...}}

    -- Analysis
    ai_analysis TEXT,

    -- Status
    status VARCHAR(50) DEFAULT 'completed', -- pending, running, completed
    applied_variant VARCHAR(1), -- Which variant was applied (if any)

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PE2.5 PROMPT QUALITY LOG TABLE
-- Track prompt quality analysis over time
-- =====================================================
CREATE TABLE IF NOT EXISTS pe25_prompt_quality_log (
    id SERIAL PRIMARY KEY,
    project_id INTEGER REFERENCES pe25_projects(id) ON DELETE CASCADE,

    -- Quality Metrics
    quality_score INTEGER CHECK (quality_score >= 0 AND quality_score <= 100),
    rating VARCHAR(50), -- Excellent, Good, Fair, Needs Improvement, Poor

    -- Analysis
    analysis JSONB,
    -- Structure: {strengths[], improvements[], description}

    -- Prompt Snapshot
    system_prompt_snapshot TEXT,
    execution_prompt_snapshot TEXT,

    -- Metadata
    analyzed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- INDEXES FOR PERFORMANCE
-- =====================================================

-- Projects
CREATE INDEX IF NOT EXISTS idx_pe25_projects_user ON pe25_projects(user_id);
CREATE INDEX IF NOT EXISTS idx_pe25_projects_status ON pe25_projects(status);
CREATE INDEX IF NOT EXISTS idx_pe25_projects_slug ON pe25_projects(slug);
CREATE INDEX IF NOT EXISTS idx_pe25_projects_category ON pe25_projects(category);
CREATE INDEX IF NOT EXISTS idx_pe25_projects_is_public ON pe25_projects(is_public);
CREATE INDEX IF NOT EXISTS idx_pe25_projects_created ON pe25_projects(created_at DESC);

-- Fields
CREATE INDEX IF NOT EXISTS idx_pe25_fields_project ON pe25_fields(project_id);
CREATE INDEX IF NOT EXISTS idx_pe25_fields_order ON pe25_fields(project_id, display_order);
CREATE INDEX IF NOT EXISTS idx_pe25_fields_wizard_step ON pe25_fields(project_id, wizard_step);
CREATE INDEX IF NOT EXISTS idx_pe25_fields_premium ON pe25_fields(project_id, is_premium);

-- Prompt Layers
CREATE INDEX IF NOT EXISTS idx_pe25_prompt_layers_project ON pe25_prompt_layers(project_id);
CREATE INDEX IF NOT EXISTS idx_pe25_prompt_layers_type ON pe25_prompt_layers(project_id, layer_type);
CREATE INDEX IF NOT EXISTS idx_pe25_prompt_layers_order ON pe25_prompt_layers(project_id, execution_order);

-- Deployments
CREATE INDEX IF NOT EXISTS idx_pe25_deployments_project ON pe25_deployments(project_id);
CREATE INDEX IF NOT EXISTS idx_pe25_deployments_subdomain ON pe25_deployments(subdomain);
CREATE INDEX IF NOT EXISTS idx_pe25_deployments_active ON pe25_deployments(is_active);

-- Test Runs
CREATE INDEX IF NOT EXISTS idx_pe25_test_runs_project ON pe25_test_runs(project_id);
CREATE INDEX IF NOT EXISTS idx_pe25_test_runs_user ON pe25_test_runs(user_id);
CREATE INDEX IF NOT EXISTS idx_pe25_test_runs_created ON pe25_test_runs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pe25_test_runs_rating ON pe25_test_runs(project_id, user_rating);

-- Optimization History
CREATE INDEX IF NOT EXISTS idx_pe25_optimization_project ON pe25_optimization_history(project_id);
CREATE INDEX IF NOT EXISTS idx_pe25_optimization_type ON pe25_optimization_history(optimization_type);

-- AI Chat Log
CREATE INDEX IF NOT EXISTS idx_pe25_chat_project ON pe25_ai_chat_log(project_id);
CREATE INDEX IF NOT EXISTS idx_pe25_chat_user ON pe25_ai_chat_log(user_id);

-- Templates
CREATE INDEX IF NOT EXISTS idx_pe25_templates_category ON pe25_templates(category);
CREATE INDEX IF NOT EXISTS idx_pe25_templates_featured ON pe25_templates(is_featured);
CREATE INDEX IF NOT EXISTS idx_pe25_templates_public ON pe25_templates(is_public);

-- A/B Tests
CREATE INDEX IF NOT EXISTS idx_pe25_ab_tests_project ON pe25_ab_tests(project_id);
CREATE INDEX IF NOT EXISTS idx_pe25_ab_tests_user ON pe25_ab_tests(user_id);

-- Quality Log
CREATE INDEX IF NOT EXISTS idx_pe25_quality_log_project ON pe25_prompt_quality_log(project_id);

-- =====================================================
-- TRIGGER FOR UPDATED_AT
-- =====================================================

CREATE OR REPLACE FUNCTION update_pe25_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to all tables with updated_at
DROP TRIGGER IF EXISTS pe25_projects_updated_at ON pe25_projects;
CREATE TRIGGER pe25_projects_updated_at
    BEFORE UPDATE ON pe25_projects
    FOR EACH ROW EXECUTE FUNCTION update_pe25_updated_at();

DROP TRIGGER IF EXISTS pe25_fields_updated_at ON pe25_fields;
CREATE TRIGGER pe25_fields_updated_at
    BEFORE UPDATE ON pe25_fields
    FOR EACH ROW EXECUTE FUNCTION update_pe25_updated_at();

DROP TRIGGER IF EXISTS pe25_prompt_layers_updated_at ON pe25_prompt_layers;
CREATE TRIGGER pe25_prompt_layers_updated_at
    BEFORE UPDATE ON pe25_prompt_layers
    FOR EACH ROW EXECUTE FUNCTION update_pe25_updated_at();

DROP TRIGGER IF EXISTS pe25_deployments_updated_at ON pe25_deployments;
CREATE TRIGGER pe25_deployments_updated_at
    BEFORE UPDATE ON pe25_deployments
    FOR EACH ROW EXECUTE FUNCTION update_pe25_updated_at();

DROP TRIGGER IF EXISTS pe25_templates_updated_at ON pe25_templates;
CREATE TRIGGER pe25_templates_updated_at
    BEFORE UPDATE ON pe25_templates
    FOR EACH ROW EXECUTE FUNCTION update_pe25_updated_at();

-- =====================================================
-- SEED DATA: DEFAULT TEMPLATES
-- =====================================================

INSERT INTO pe25_templates (name, description, category, template_type, prompt_architecture, system_prompt, execution_prompt, fields_config, is_public, is_featured, tags)
VALUES
(
    'Content Generator',
    'Multi-purpose content generator with customizable tone and format',
    'content',
    'full',
    '{"type": "single"}',
    'You are a professional content creator specializing in creating engaging, high-quality content. Adapt your writing style based on the specified tone and format. Always provide well-structured, informative content.',
    'Create content with the following specifications:\n\nTopic: {{topic}}\nTone: {{tone}}\nFormat: {{format}}\nLength: {{length}}\n\nAdditional instructions: {{additional_instructions}}',
    '[
        {"name": "topic", "label": "Topic", "type": "text", "required": true, "placeholder": "Enter the topic for your content"},
        {"name": "tone", "label": "Tone", "type": "select", "required": true, "options": [{"value": "professional", "label": "Professional"}, {"value": "casual", "label": "Casual"}, {"value": "creative", "label": "Creative"}, {"value": "formal", "label": "Formal"}]},
        {"name": "format", "label": "Format", "type": "select", "required": true, "options": [{"value": "article", "label": "Article"}, {"value": "blog_post", "label": "Blog Post"}, {"value": "social_media", "label": "Social Media"}, {"value": "email", "label": "Email"}]},
        {"name": "length", "label": "Length", "type": "select", "options": [{"value": "short", "label": "Short (100-300 words)"}, {"value": "medium", "label": "Medium (300-600 words)"}, {"value": "long", "label": "Long (600+ words)"}]},
        {"name": "additional_instructions", "label": "Additional Instructions", "type": "textarea", "placeholder": "Any specific requirements or instructions"}
    ]',
    true,
    true,
    '["content", "writing", "marketing", "blog"]'
),
(
    'Assessment Quiz Builder',
    'Create weighted scoring assessments with multi-category analysis',
    'assessment',
    'full',
    '{"type": "single"}',
    'You are an expert assessment analyzer. Evaluate the provided responses using the weighted scoring system. Provide detailed feedback for each category and an overall assessment with actionable recommendations.',
    'Analyze this assessment submission:\n\n{{assessment_data}}\n\nProvide:\n1. Score breakdown by category\n2. Overall weighted score\n3. Strengths identified\n4. Areas for improvement\n5. Personalized recommendations',
    '[
        {"name": "assessment_name", "label": "Assessment Title", "type": "text", "required": true},
        {"name": "assessment_description", "label": "Description", "type": "textarea"},
        {"name": "scoring_type", "label": "Scoring Type", "type": "select", "options": [{"value": "weighted", "label": "Weighted Average"}, {"value": "points", "label": "Total Points"}, {"value": "percentage", "label": "Percentage Based"}]}
    ]',
    true,
    true,
    '["assessment", "quiz", "evaluation", "scoring"]'
),
(
    'Multi-Layer Research Tool',
    'Advanced research tool with specialist prompts for comprehensive analysis',
    'research',
    'full',
    '{"type": "multi-layer", "master_prompt": "You are a research coordinator orchestrating multiple specialist analyses to provide comprehensive research on the given topic.", "specialist_prompts": [{"domain": "technical", "prompt": "Analyze the technical aspects, methodologies, and implementation details."}, {"domain": "market", "prompt": "Analyze market trends, competition, and business implications."}, {"domain": "academic", "prompt": "Review academic literature, theories, and scholarly perspectives."}], "synthesis_prompt": "Synthesize all specialist analyses into a cohesive, well-structured research report with executive summary, key findings, and recommendations."}',
    'Research Topic: {{topic}}\n\nResearch Scope: {{scope}}\nDepth: {{depth}}\nFocus Areas: {{focus_areas}}',
    'Based on the specialist analyses, provide a comprehensive research report.',
    '[
        {"name": "topic", "label": "Research Topic", "type": "text", "required": true},
        {"name": "scope", "label": "Research Scope", "type": "select", "options": [{"value": "narrow", "label": "Narrow Focus"}, {"value": "medium", "label": "Medium Scope"}, {"value": "broad", "label": "Broad Overview"}]},
        {"name": "depth", "label": "Analysis Depth", "type": "select", "options": [{"value": "surface", "label": "Surface Level"}, {"value": "moderate", "label": "Moderate"}, {"value": "deep", "label": "Deep Analysis"}]},
        {"name": "focus_areas", "label": "Focus Areas", "type": "textarea", "placeholder": "List specific areas to emphasize"}
    ]',
    true,
    true,
    '["research", "analysis", "multi-layer", "advanced"]'
),
(
    'Customer Support Chatbot',
    'AI-powered customer support tool with contextual responses',
    'support',
    'full',
    '{"type": "single"}',
    'You are a helpful, friendly customer support assistant. Provide accurate, empathetic responses. If you cannot resolve an issue, explain the escalation process. Always maintain a professional yet warm tone.',
    'Customer Query: {{query}}\n\nProduct/Service: {{product}}\nCustomer History: {{history}}\nPriority: {{priority}}\n\nProvide a helpful response addressing the customer query.',
    '[
        {"name": "query", "label": "Customer Query", "type": "textarea", "required": true, "placeholder": "Enter the customer question or issue"},
        {"name": "product", "label": "Product/Service", "type": "text", "placeholder": "Related product or service"},
        {"name": "history", "label": "Customer History", "type": "textarea", "placeholder": "Previous interactions or relevant context"},
        {"name": "priority", "label": "Priority", "type": "select", "options": [{"value": "low", "label": "Low"}, {"value": "medium", "label": "Medium"}, {"value": "high", "label": "High"}, {"value": "urgent", "label": "Urgent"}]}
    ]',
    true,
    false,
    '["support", "chatbot", "customer-service"]'
),
(
    'SEO Content Optimizer',
    'Optimize content for search engines with keyword analysis',
    'seo',
    'full',
    '{"type": "single"}',
    'You are an SEO expert specialized in content optimization. Analyze content for SEO best practices, keyword density, readability, and provide actionable recommendations to improve search rankings.',
    'Analyze and optimize this content:\n\n{{content}}\n\nTarget Keywords: {{keywords}}\nTarget Audience: {{audience}}\nContent Goal: {{goal}}\n\nProvide:\n1. SEO Score (0-100)\n2. Keyword analysis\n3. Readability assessment\n4. Optimization recommendations\n5. Suggested meta description\n6. Optimized version of the content',
    '[
        {"name": "content", "label": "Content to Optimize", "type": "textarea", "required": true},
        {"name": "keywords", "label": "Target Keywords", "type": "text", "required": true, "placeholder": "Comma-separated keywords"},
        {"name": "audience", "label": "Target Audience", "type": "text", "placeholder": "Describe your target audience"},
        {"name": "goal", "label": "Content Goal", "type": "select", "options": [{"value": "traffic", "label": "Drive Traffic"}, {"value": "conversion", "label": "Increase Conversions"}, {"value": "engagement", "label": "Boost Engagement"}, {"value": "authority", "label": "Build Authority"}]}
    ]',
    true,
    false,
    '["seo", "content", "optimization", "marketing"]'
);

-- =====================================================
-- PERMISSIONS FOR PE2.5
-- =====================================================

-- Grant permissions for PE2.5 module
INSERT INTO permission_definitions (name, description, module, category)
VALUES
    ('pe25_access', 'Access to PE2.5 module', 'pe25', 'access'),
    ('pe25_create', 'Create PE2.5 projects', 'pe25', 'create'),
    ('pe25_edit', 'Edit PE2.5 projects', 'pe25', 'edit'),
    ('pe25_delete', 'Delete PE2.5 projects', 'pe25', 'delete'),
    ('pe25_deploy', 'Deploy PE2.5 projects', 'pe25', 'deploy'),
    ('pe25_advanced_features', 'Access advanced PE2.5 features (multi-layer, monetization)', 'pe25', 'advanced'),
    ('pe25_templates', 'Access and use PE2.5 templates', 'pe25', 'templates')
ON CONFLICT (name) DO NOTHING;

-- Grant all permissions to admin and superadmin roles
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permission_definitions p
WHERE r.name IN ('admin', 'superadmin')
  AND p.module = 'pe25'
ON CONFLICT DO NOTHING;

-- Grant basic permissions to user role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permission_definitions p
WHERE r.name = 'user'
  AND p.name IN ('pe25_access', 'pe25_create', 'pe25_edit', 'pe25_delete', 'pe25_templates')
ON CONFLICT DO NOTHING;

-- =====================================================
-- COMPLETION MESSAGE
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE 'PE2.5 Database Schema Created Successfully!';
    RAISE NOTICE 'Tables created: pe25_projects, pe25_fields, pe25_prompt_layers, pe25_deployments, pe25_test_runs, pe25_optimization_history, pe25_ai_chat_log, pe25_templates, pe25_ab_tests, pe25_prompt_quality_log';
    RAISE NOTICE 'Indexes, triggers, and seed data applied.';
END $$;
