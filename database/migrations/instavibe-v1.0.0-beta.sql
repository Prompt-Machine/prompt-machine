-- InstaVibe v1.0.0-beta Migration
-- AI-Powered Conversational Web Application Builder
-- Created: 2025-10-26

-- ============================================================
-- CORE INSTAVIBE TABLES
-- ============================================================

-- InstaVibe projects table (stores generated web applications)
CREATE TABLE instavibe_projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id UUID REFERENCES clients(id) ON DELETE SET NULL,

    -- Project metadata
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    description TEXT,
    app_type VARCHAR(100), -- 'task-list', 'calculator', 'timer', 'game', 'productivity', etc.
    category VARCHAR(100), -- 'productivity', 'utilities', 'entertainment', 'education', etc.
    tags TEXT[],

    -- Conversation data
    conversation_history JSONB DEFAULT '[]', -- Array of {role, content, timestamp}
    conversation_metadata JSONB DEFAULT '{}', -- Stats, duration, message count, etc.
    requirements_summary JSONB DEFAULT '{}', -- Extracted requirements from conversation

    -- Generated code
    generated_code JSONB DEFAULT '{}', -- {html, css, js, assets}
    code_version INTEGER DEFAULT 1,
    code_generated_at TIMESTAMP,

    -- Features and capabilities
    features JSONB DEFAULT '[]', -- List of features included
    limitations JSONB DEFAULT '[]', -- Known limitations communicated to user
    capabilities JSONB DEFAULT '{}', -- Technical capabilities (localStorage, PWA, etc.)

    -- AI generation metadata
    ai_strategy VARCHAR(100), -- 'single-prompt', 'multi-agent', 'iterative'
    ai_model_used VARCHAR(100),
    generation_tokens_input INTEGER DEFAULT 0,
    generation_tokens_output INTEGER DEFAULT 0,
    generation_cost DECIMAL(10,4) DEFAULT 0,
    generation_duration INTEGER, -- milliseconds
    optimization_score DECIMAL(5,2), -- 0-100

    -- Deployment
    deployment_id UUID REFERENCES deployments(id) ON DELETE SET NULL,
    is_deployed BOOLEAN DEFAULT false,
    deployment_url TEXT,

    -- Publishing and monetization
    is_published BOOLEAN DEFAULT false,
    is_featured BOOLEAN DEFAULT false,
    is_public BOOLEAN DEFAULT false,
    marketplace_listing_id UUID REFERENCES marketplace_listings(id) ON DELETE SET NULL,

    -- Analytics
    view_count INTEGER DEFAULT 0,
    run_count INTEGER DEFAULT 0,
    share_count INTEGER DEFAULT 0,
    clone_count INTEGER DEFAULT 0,

    -- SEO
    seo_title VARCHAR(255),
    seo_description TEXT,
    seo_keywords TEXT[],
    seo_meta JSONB DEFAULT '{}',

    -- Advertising
    advertising_enabled BOOLEAN DEFAULT false,
    advertising_config JSONB DEFAULT '{}',
    advertising_revenue DECIMAL(10,2) DEFAULT 0,

    -- Status
    status VARCHAR(50) DEFAULT 'draft', -- 'draft', 'generating', 'ready', 'deployed', 'archived'

    -- Metadata
    metadata JSONB DEFAULT '{}',
    settings JSONB DEFAULT '{}',

    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    published_at TIMESTAMP,
    last_generated_at TIMESTAMP
);

-- Conversation messages (detailed tracking)
CREATE TABLE instavibe_conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES instavibe_projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Message data
    role VARCHAR(50) NOT NULL, -- 'user', 'assistant', 'system'
    content TEXT NOT NULL,
    message_type VARCHAR(50), -- 'question', 'answer', 'clarification', 'suggestion', 'code'

    -- AI processing
    tokens_input INTEGER DEFAULT 0,
    tokens_output INTEGER DEFAULT 0,
    processing_time INTEGER, -- milliseconds
    model_used VARCHAR(100),

    -- Context
    parent_message_id UUID REFERENCES instavibe_conversations(id) ON DELETE SET NULL,
    thread_id UUID, -- Group related messages

    -- Metadata
    metadata JSONB DEFAULT '{}',

    -- Timestamp
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Code generation history (track iterations)
CREATE TABLE instavibe_code_versions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES instavibe_projects(id) ON DELETE CASCADE,

    -- Version info
    version INTEGER NOT NULL,
    change_description TEXT,
    generation_reason VARCHAR(100), -- 'initial', 'refinement', 'optimization', 'user_request'

    -- Code snapshot
    html_code TEXT,
    css_code TEXT,
    js_code TEXT,
    assets JSONB DEFAULT '{}',

    -- Diff from previous version
    diff_summary TEXT,
    changes JSONB DEFAULT '{}',

    -- Quality metrics
    code_quality_score DECIMAL(5,2),
    seo_score DECIMAL(5,2),
    performance_score DECIMAL(5,2),
    accessibility_score DECIMAL(5,2),

    -- AI metadata
    ai_model VARCHAR(100),
    tokens_used INTEGER,
    generation_cost DECIMAL(10,4),

    -- Metadata
    metadata JSONB DEFAULT '{}',

    -- Timestamp
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(project_id, version)
);

-- Application templates (reusable patterns)
CREATE TABLE instavibe_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

    -- Template info
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    description TEXT,
    category VARCHAR(100),
    tags TEXT[],

    -- Template type
    template_type VARCHAR(50), -- 'complete', 'starter', 'component', 'pattern'
    app_type VARCHAR(100), -- Matches instavibe_projects.app_type

    -- Code templates
    html_template TEXT,
    css_template TEXT,
    js_template TEXT,

    -- Configuration
    default_features JSONB DEFAULT '[]',
    required_features JSONB DEFAULT '[]',
    optional_features JSONB DEFAULT '[]',

    -- AI prompts
    conversation_starter TEXT,
    suggested_questions JSONB DEFAULT '[]',
    system_prompt TEXT,

    -- Metadata
    difficulty_level VARCHAR(20), -- 'beginner', 'intermediate', 'advanced'
    estimated_time INTEGER, -- minutes to build
    preview_image_url TEXT,
    demo_url TEXT,

    -- Publishing
    is_active BOOLEAN DEFAULT true,
    is_featured BOOLEAN DEFAULT false,
    is_premium BOOLEAN DEFAULT false,

    -- Usage stats
    usage_count INTEGER DEFAULT 0,
    rating DECIMAL(3,2),

    -- Metadata
    metadata JSONB DEFAULT '{}',

    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Analytics for InstaVibe projects
CREATE TABLE instavibe_analytics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES instavibe_projects(id) ON DELETE CASCADE,

    -- Event data
    event_type VARCHAR(100) NOT NULL, -- 'view', 'run', 'share', 'clone', 'edit', 'deploy'
    event_category VARCHAR(100),
    event_action VARCHAR(255),

    -- User context
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    session_id UUID,

    -- Request data
    ip_address INET,
    user_agent TEXT,
    referrer_url TEXT,

    -- Geographic
    country VARCHAR(2),
    city VARCHAR(100),

    -- Performance metrics
    load_time INTEGER, -- milliseconds
    interaction_time INTEGER,

    -- Metadata
    metadata JSONB DEFAULT '{}',

    -- Timestamp
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- AI optimization metrics (track conversation quality)
CREATE TABLE instavibe_ai_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES instavibe_projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Conversation metrics
    conversation_duration INTEGER, -- seconds
    message_count INTEGER,
    user_messages INTEGER,
    ai_messages INTEGER,
    clarification_questions INTEGER,

    -- Generation metrics
    generation_attempts INTEGER DEFAULT 1,
    code_iterations INTEGER DEFAULT 1,
    optimization_rounds INTEGER DEFAULT 0,

    -- Token usage
    total_tokens_input INTEGER DEFAULT 0,
    total_tokens_output INTEGER DEFAULT 0,
    total_cost DECIMAL(10,4) DEFAULT 0,

    -- Quality scores
    conversation_quality DECIMAL(5,2), -- 0-100
    requirements_clarity DECIMAL(5,2),
    code_quality DECIMAL(5,2),
    user_satisfaction DECIMAL(5,2),

    -- Model performance
    model_used VARCHAR(100),
    average_response_time INTEGER, -- milliseconds

    -- Success indicators
    deployment_successful BOOLEAN,
    user_feedback_rating INTEGER, -- 1-5
    would_recommend BOOLEAN,

    -- Metadata
    metadata JSONB DEFAULT '{}',

    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP
);

-- User feedback and ratings
CREATE TABLE instavibe_feedback (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES instavibe_projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Feedback type
    feedback_type VARCHAR(50), -- 'rating', 'bug', 'feature_request', 'general'

    -- Rating
    overall_rating INTEGER, -- 1-5
    ease_of_use_rating INTEGER,
    code_quality_rating INTEGER,
    ai_helpfulness_rating INTEGER,

    -- Feedback content
    feedback_text TEXT,
    suggestions TEXT,

    -- Bug details (if applicable)
    bug_severity VARCHAR(20), -- 'low', 'medium', 'high', 'critical'
    bug_description TEXT,
    steps_to_reproduce TEXT,

    -- Feature request (if applicable)
    requested_feature TEXT,
    feature_priority VARCHAR(20),

    -- Status
    status VARCHAR(50) DEFAULT 'submitted', -- 'submitted', 'reviewing', 'resolved', 'closed'
    admin_response TEXT,
    responded_at TIMESTAMP,
    responded_by UUID REFERENCES users(id) ON DELETE SET NULL,

    -- Metadata
    metadata JSONB DEFAULT '{}',

    -- Timestamp
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================

-- InstaVibe projects indexes
CREATE INDEX idx_instavibe_projects_user_id ON instavibe_projects(user_id);
CREATE INDEX idx_instavibe_projects_client_id ON instavibe_projects(client_id);
CREATE INDEX idx_instavibe_projects_slug ON instavibe_projects(slug);
CREATE INDEX idx_instavibe_projects_status ON instavibe_projects(status);
CREATE INDEX idx_instavibe_projects_app_type ON instavibe_projects(app_type);
CREATE INDEX idx_instavibe_projects_is_published ON instavibe_projects(is_published);
CREATE INDEX idx_instavibe_projects_created_at ON instavibe_projects(created_at DESC);

-- Conversations indexes
CREATE INDEX idx_instavibe_conversations_project_id ON instavibe_conversations(project_id);
CREATE INDEX idx_instavibe_conversations_user_id ON instavibe_conversations(user_id);
CREATE INDEX idx_instavibe_conversations_thread_id ON instavibe_conversations(thread_id);
CREATE INDEX idx_instavibe_conversations_created_at ON instavibe_conversations(created_at DESC);

-- Code versions indexes
CREATE INDEX idx_instavibe_code_versions_project_id ON instavibe_code_versions(project_id);
CREATE INDEX idx_instavibe_code_versions_version ON instavibe_code_versions(project_id, version DESC);

-- Templates indexes
CREATE INDEX idx_instavibe_templates_slug ON instavibe_templates(slug);
CREATE INDEX idx_instavibe_templates_category ON instavibe_templates(category);
CREATE INDEX idx_instavibe_templates_app_type ON instavibe_templates(app_type);
CREATE INDEX idx_instavibe_templates_is_active ON instavibe_templates(is_active);

-- Analytics indexes
CREATE INDEX idx_instavibe_analytics_project_id ON instavibe_analytics(project_id);
CREATE INDEX idx_instavibe_analytics_event_type ON instavibe_analytics(event_type);
CREATE INDEX idx_instavibe_analytics_created_at ON instavibe_analytics(created_at DESC);
CREATE INDEX idx_instavibe_analytics_user_id ON instavibe_analytics(user_id);

-- AI metrics indexes
CREATE INDEX idx_instavibe_ai_metrics_project_id ON instavibe_ai_metrics(project_id);
CREATE INDEX idx_instavibe_ai_metrics_user_id ON instavibe_ai_metrics(user_id);
CREATE INDEX idx_instavibe_ai_metrics_created_at ON instavibe_ai_metrics(created_at DESC);

-- Feedback indexes
CREATE INDEX idx_instavibe_feedback_project_id ON instavibe_feedback(project_id);
CREATE INDEX idx_instavibe_feedback_user_id ON instavibe_feedback(user_id);
CREATE INDEX idx_instavibe_feedback_status ON instavibe_feedback(status);
CREATE INDEX idx_instavibe_feedback_feedback_type ON instavibe_feedback(feedback_type);

-- ============================================================
-- MODULE REGISTRATION
-- ============================================================

-- Add InstaVibe to modules table
INSERT INTO modules (name, slug, description, version, icon, is_active, is_core, settings)
VALUES (
    'InstaVibe',
    'instavibe',
    'Build interactive web applications with AI-powered conversational development. Create productivity tools, calculators, games, and more through natural conversation.',
    '1.0.0-beta',
    'fa-wand-magic-sparkles',
    true,
    true,
    '{
        "status": "beta",
        "features": [
            "conversational_builder",
            "code_generation",
            "live_preview",
            "subdomain_deployment",
            "seo_optimization",
            "advertising_integration",
            "analytics_tracking"
        ],
        "limits": {
            "free_tier_projects": 3,
            "pro_tier_projects": 50,
            "enterprise_tier_projects": -1
        },
        "ai_models": {
            "conversation": "claude-3-opus-20240229",
            "code_generation": "claude-3-opus-20240229",
            "optimization": "claude-3-sonnet-20240229"
        }
    }'
)
ON CONFLICT (slug) DO UPDATE SET
    description = EXCLUDED.description,
    version = EXCLUDED.version,
    icon = EXCLUDED.icon,
    settings = EXCLUDED.settings,
    updated_at = CURRENT_TIMESTAMP;

-- Add InstaVibe module features
INSERT INTO module_features (module_id, name, slug, description, feature_type, default_value, is_premium)
SELECT
    m.id,
    'Conversational Builder',
    'conversational_builder',
    'AI-powered conversational interface for building web applications',
    'boolean',
    'true',
    false
FROM modules m WHERE m.slug = 'instavibe'
ON CONFLICT DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, default_value, is_premium)
SELECT
    m.id,
    'Advanced Code Generation',
    'advanced_code_generation',
    'Generate complex interactive applications with multi-agent AI architecture',
    'boolean',
    'false',
    true
FROM modules m WHERE m.slug = 'instavibe'
ON CONFLICT DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, default_value, is_premium)
SELECT
    m.id,
    'Project Limit',
    'project_limit',
    'Maximum number of InstaVibe projects allowed',
    'numeric',
    '3',
    false
FROM modules m WHERE m.slug = 'instavibe'
ON CONFLICT DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, default_value, is_premium)
SELECT
    m.id,
    'SEO Optimization',
    'seo_optimization',
    'Advanced SEO features including meta tags, structured data, and sitemaps',
    'boolean',
    'false',
    true
FROM modules m WHERE m.slug = 'instavibe'
ON CONFLICT DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, default_value, is_premium)
SELECT
    m.id,
    'Premium Templates',
    'premium_templates',
    'Access to advanced application templates and patterns',
    'boolean',
    'false',
    true
FROM modules m WHERE m.slug = 'instavibe'
ON CONFLICT DO NOTHING;

-- ============================================================
-- SEED DATA: DEFAULT TEMPLATES
-- ============================================================

INSERT INTO instavibe_templates (name, slug, description, category, tags, template_type, app_type, difficulty_level, estimated_time, is_active, is_featured, conversation_starter, suggested_questions)
VALUES
(
    'Task List Manager',
    'task-list-manager',
    'A clean, professional task management application with categories, due dates, and local storage',
    'productivity',
    ARRAY['tasks', 'todo', 'productivity', 'organization'],
    'complete',
    'task-list',
    'beginner',
    15,
    true,
    true,
    'Let''s build a task list manager! I can help you create a clean, functional to-do app.',
    '[
        "Do you want task categories (work, personal, etc.)?",
        "Should tasks have due dates or priorities?",
        "Would you like filtering and sorting options?",
        "Any specific design preferences (minimalist, colorful, professional)?"
    ]'::jsonb
),
(
    'Pomodoro Timer',
    'pomodoro-timer',
    'A productivity timer using the Pomodoro Technique with work/break intervals and session tracking',
    'productivity',
    ARRAY['timer', 'pomodoro', 'productivity', 'focus'],
    'complete',
    'timer',
    'beginner',
    10,
    true,
    true,
    'Let''s create a Pomodoro timer to boost productivity!',
    '[
        "What work interval length do you prefer (default 25 minutes)?",
        "Should the timer have break reminders?",
        "Would you like session history tracking?",
        "Do you want sound notifications?"
    ]'::jsonb
),
(
    'Advanced Calculator',
    'advanced-calculator',
    'A feature-rich calculator with scientific functions, history, and memory',
    'utilities',
    ARRAY['calculator', 'math', 'utilities', 'tools'],
    'complete',
    'calculator',
    'intermediate',
    20,
    true,
    false,
    'I can help you build a powerful calculator app!',
    '[
        "Do you need scientific functions (sin, cos, log, etc.)?",
        "Should it save calculation history?",
        "Would you like memory functions (M+, M-, MR)?",
        "Any special calculations needed (percentages, tips, etc.)?"
    ]'::jsonb
),
(
    'Note Taking App',
    'note-taking-app',
    'A simple but powerful note-taking application with markdown support and local storage',
    'productivity',
    ARRAY['notes', 'writing', 'productivity', 'markdown'],
    'complete',
    'notes',
    'beginner',
    15,
    true,
    false,
    'Let''s build a note-taking app that works right in your browser!',
    '[
        "Do you want markdown support for formatting?",
        "Should notes be organized in folders or tags?",
        "Would you like search functionality?",
        "Any export options needed (PDF, text)?"
    ]'::jsonb
),
(
    'Habit Tracker',
    'habit-tracker',
    'Track daily habits with streaks, statistics, and motivational features',
    'productivity',
    ARRAY['habits', 'tracking', 'productivity', 'goals'],
    'complete',
    'habit-tracker',
    'intermediate',
    25,
    true,
    true,
    'Let''s create a habit tracker to help build positive routines!',
    '[
        "How many habits do you want to track simultaneously?",
        "Should it show streak counts and statistics?",
        "Would you like reminder features?",
        "Do you want motivational quotes or rewards?"
    ]'::jsonb
),
(
    'Budget Calculator',
    'budget-calculator',
    'Personal finance tool for tracking income, expenses, and savings goals',
    'finance',
    ARRAY['budget', 'finance', 'calculator', 'money'],
    'complete',
    'budget',
    'intermediate',
    30,
    true,
    false,
    'I can help you build a budget calculator for managing finances!',
    '[
        "Do you want income and expense categories?",
        "Should it calculate savings automatically?",
        "Would you like visual charts or graphs?",
        "Any specific financial calculations needed?"
    ]'::jsonb
);

-- ============================================================
-- PERMISSIONS FOR INSTAVIBE
-- ============================================================

-- Add permissions for InstaVibe module
INSERT INTO permissions (name, slug, description, category)
VALUES
    ('View InstaVibe Projects', 'view:instavibe', 'View InstaVibe projects and applications', 'instavibe'),
    ('Create InstaVibe Projects', 'create:instavibe', 'Create new InstaVibe applications', 'instavibe'),
    ('Edit InstaVibe Projects', 'edit:instavibe', 'Edit existing InstaVibe applications', 'instavibe'),
    ('Delete InstaVibe Projects', 'delete:instavibe', 'Delete InstaVibe applications', 'instavibe'),
    ('Deploy InstaVibe Projects', 'deploy:instavibe', 'Deploy InstaVibe applications to subdomains', 'instavibe'),
    ('Publish InstaVibe Projects', 'publish:instavibe', 'Publish InstaVibe applications to marketplace', 'instavibe')
ON CONFLICT (slug) DO NOTHING;

-- Assign permissions to roles
INSERT INTO role_permissions (role, permission_id)
SELECT 'user', p.id FROM permissions p WHERE p.slug IN ('view:instavibe', 'create:instavibe', 'edit:instavibe', 'delete:instavibe')
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role, permission_id)
SELECT 'admin', p.id FROM permissions p WHERE p.slug LIKE '%:instavibe'
ON CONFLICT DO NOTHING;

-- Superadmin gets all permissions automatically via bypass

-- ============================================================
-- TRIGGERS FOR UPDATED_AT
-- ============================================================

CREATE OR REPLACE FUNCTION update_instavibe_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_instavibe_projects_updated_at
    BEFORE UPDATE ON instavibe_projects
    FOR EACH ROW
    EXECUTE FUNCTION update_instavibe_updated_at();

CREATE TRIGGER update_instavibe_templates_updated_at
    BEFORE UPDATE ON instavibe_templates
    FOR EACH ROW
    EXECUTE FUNCTION update_instavibe_updated_at();

CREATE TRIGGER update_instavibe_feedback_updated_at
    BEFORE UPDATE ON instavibe_feedback
    FOR EACH ROW
    EXECUTE FUNCTION update_instavibe_updated_at();

-- ============================================================
-- VIEWS FOR COMMON QUERIES
-- ============================================================

-- View for published InstaVibe projects with analytics
CREATE OR REPLACE VIEW instavibe_published_projects AS
SELECT
    ip.*,
    u.email as creator_email,
    u.first_name || ' ' || u.last_name as creator_name,
    COUNT(DISTINCT ia.id) FILTER (WHERE ia.event_type = 'view') as total_views,
    COUNT(DISTINCT ia.id) FILTER (WHERE ia.event_type = 'run') as total_runs,
    AVG(f.overall_rating) as average_rating,
    COUNT(DISTINCT f.id) as feedback_count
FROM instavibe_projects ip
LEFT JOIN users u ON ip.user_id = u.id
LEFT JOIN instavibe_analytics ia ON ip.id = ia.project_id
LEFT JOIN instavibe_feedback f ON ip.id = f.project_id
WHERE ip.is_published = true
GROUP BY ip.id, u.email, u.first_name, u.last_name;

-- View for user dashboard statistics
CREATE OR REPLACE VIEW instavibe_user_stats AS
SELECT
    user_id,
    COUNT(*) as total_projects,
    COUNT(*) FILTER (WHERE status = 'deployed') as deployed_projects,
    COUNT(*) FILTER (WHERE is_published = true) as published_projects,
    SUM(view_count) as total_views,
    SUM(run_count) as total_runs,
    SUM(advertising_revenue) as total_revenue,
    MAX(created_at) as last_project_created
FROM instavibe_projects
GROUP BY user_id;

-- ============================================================
-- COMPLETION MESSAGE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'InstaVibe v1.0.0-beta Migration Complete';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Created tables:';
    RAISE NOTICE '  - instavibe_projects';
    RAISE NOTICE '  - instavibe_conversations';
    RAISE NOTICE '  - instavibe_code_versions';
    RAISE NOTICE '  - instavibe_templates';
    RAISE NOTICE '  - instavibe_analytics';
    RAISE NOTICE '  - instavibe_ai_metrics';
    RAISE NOTICE '  - instavibe_feedback';
    RAISE NOTICE 'Module registered: InstaVibe';
    RAISE NOTICE 'Permissions added: 6 InstaVibe permissions';
    RAISE NOTICE 'Templates seeded: 6 starter templates';
    RAISE NOTICE '========================================';
END $$;
