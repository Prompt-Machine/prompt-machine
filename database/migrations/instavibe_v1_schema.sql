-- InstaVibe v1.0.0-beta Database Migration
-- AI Web Application Builder Module
-- This migration extends the existing Prompt Machine schema

-- Add InstaVibe-specific enums
CREATE TYPE IF NOT EXISTS instavibe_app_type AS ENUM (
    'productivity',
    'utility',
    'entertainment',
    'game',
    'data_viz',
    'calculator',
    'converter',
    'generator',
    'tracker',
    'educational'
);

CREATE TYPE IF NOT EXISTS instavibe_conversation_status AS ENUM (
    'discovery',      -- Initial requirement gathering
    'clarifying',     -- Asking follow-up questions
    'confirming',     -- Confirming understanding
    'generating',     -- Generating the app
    'previewing',     -- User previewing the app
    'refining',       -- Making adjustments
    'completed',      -- App generation complete
    'abandoned'       -- Conversation abandoned
);

-- InstaVibe conversations table
CREATE TABLE IF NOT EXISTS instavibe_conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    app_type instavibe_app_type,
    status instavibe_conversation_status DEFAULT 'discovery',
    initial_request TEXT NOT NULL,
    conversation_history JSONB DEFAULT '[]',
    requirements JSONB DEFAULT '{}',
    capabilities_used TEXT[],
    ai_strategy JSONB DEFAULT '{}',
    total_turns INTEGER DEFAULT 0,
    tokens_used INTEGER DEFAULT 0,
    estimated_cost DECIMAL(10,4) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP
);

-- InstaVibe generated apps table
CREATE TABLE IF NOT EXISTS instavibe_apps (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID REFERENCES instavibe_conversations(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    app_name VARCHAR(255) NOT NULL,
    app_slug VARCHAR(255) NOT NULL,
    app_type instavibe_app_type NOT NULL,
    description TEXT,
    generated_html TEXT,
    generated_css TEXT,
    generated_js TEXT,
    combined_code TEXT, -- Complete HTML with embedded CSS/JS
    preview_url TEXT,
    deployment_id UUID REFERENCES deployments(id),
    capabilities JSONB DEFAULT '{}',
    browser_apis TEXT[],
    external_libraries TEXT[],
    seo_metadata JSONB DEFAULT '{}',
    ad_placements JSONB DEFAULT '{}',
    performance_metrics JSONB DEFAULT '{}',
    version INTEGER DEFAULT 1,
    is_public BOOLEAN DEFAULT FALSE,
    is_featured BOOLEAN DEFAULT FALSE,
    view_count INTEGER DEFAULT 0,
    share_count INTEGER DEFAULT 0,
    rating DECIMAL(3,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, app_slug)
);

-- InstaVibe templates (pre-built app ideas)
CREATE TABLE IF NOT EXISTS instavibe_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    app_type instavibe_app_type NOT NULL,
    description TEXT,
    starter_prompt TEXT,
    suggested_questions JSONB DEFAULT '[]',
    example_requirements JSONB DEFAULT '{}',
    preview_image_url TEXT,
    popularity_score INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- InstaVibe analytics
CREATE TABLE IF NOT EXISTS instavibe_analytics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    app_id UUID REFERENCES instavibe_apps(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id),
    event_type VARCHAR(50) NOT NULL, -- 'view', 'embed', 'share', 'ad_click'
    event_data JSONB DEFAULT '{}',
    ip_address INET,
    user_agent TEXT,
    referrer TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Add InstaVibe-specific columns to projects table if not exists
DO $$
BEGIN
    -- Add instavibe_version column if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'projects'
                   AND column_name = 'instavibe_version') THEN
        ALTER TABLE projects ADD COLUMN instavibe_version VARCHAR(20);
    END IF;

    -- Add instavibe_metadata column if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'projects'
                   AND column_name = 'instavibe_metadata') THEN
        ALTER TABLE projects ADD COLUMN instavibe_metadata JSONB DEFAULT '{}';
    END IF;

    -- Add generated_code column if not exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'projects'
                   AND column_name = 'generated_code') THEN
        ALTER TABLE projects ADD COLUMN generated_code TEXT;
    END IF;
END $$;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_instavibe_conversations_user_id ON instavibe_conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_instavibe_conversations_status ON instavibe_conversations(status);
CREATE INDEX IF NOT EXISTS idx_instavibe_apps_user_id ON instavibe_apps(user_id);
CREATE INDEX IF NOT EXISTS idx_instavibe_apps_app_type ON instavibe_apps(app_type);
CREATE INDEX IF NOT EXISTS idx_instavibe_apps_is_public ON instavibe_apps(is_public);
CREATE INDEX IF NOT EXISTS idx_instavibe_analytics_app_id ON instavibe_analytics(app_id);
CREATE INDEX IF NOT EXISTS idx_instavibe_analytics_created_at ON instavibe_analytics(created_at);

-- Function to update conversation status
CREATE OR REPLACE FUNCTION update_instavibe_conversation_status()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
        NEW.completed_at = CURRENT_TIMESTAMP;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for conversation status updates
DROP TRIGGER IF EXISTS instavibe_conversation_status_trigger ON instavibe_conversations;
CREATE TRIGGER instavibe_conversation_status_trigger
BEFORE UPDATE ON instavibe_conversations
FOR EACH ROW
EXECUTE FUNCTION update_instavibe_conversation_status();

-- Insert default templates
INSERT INTO instavibe_templates (name, slug, app_type, description, starter_prompt, suggested_questions) VALUES
('Task Manager', 'task-manager', 'productivity',
 'A simple yet powerful task management app with local storage',
 'I want to build a task manager app',
 '["Should tasks have categories or tags?", "Do you want due dates?", "Should it support recurring tasks?"]'::JSONB),

('Unit Converter', 'unit-converter', 'converter',
 'Convert between various units of measurement',
 'I need a unit converter for measurements',
 '["Which units do you need? (length, weight, temperature, etc.)", "Should it support custom units?", "Do you want conversion history?"]'::JSONB),

('Pomodoro Timer', 'pomodoro-timer', 'productivity',
 'Focus timer with work/break intervals',
 'Build me a Pomodoro timer app',
 '["Custom time intervals or standard 25/5?", "Should it track completed sessions?", "Do you want notification sounds?"]'::JSONB),

('Color Palette Generator', 'color-palette', 'generator',
 'Generate beautiful color palettes for design projects',
 'I want a color palette generator',
 '["Random palettes or based on a seed color?", "How many colors per palette?", "Should it export to different formats?"]'::JSONB),

('Memory Game', 'memory-game', 'game',
 'Classic card matching memory game',
 'Create a memory matching game',
 '["What theme for the cards? (numbers, emojis, images)", "Different difficulty levels?", "Should it track high scores?"]'::JSONB),

('Budget Calculator', 'budget-calculator', 'calculator',
 'Track income and expenses with visual charts',
 'I need a budget calculator app',
 '["Monthly or custom period tracking?", "Categories for expenses?", "Should it show charts/graphs?"]'::JSONB),

('Countdown Timer', 'countdown-timer', 'utility',
 'Count down to important dates and events',
 'Build a countdown timer to events',
 '["Multiple countdowns or single?", "Should it persist after refresh?", "Do you want sharing features?"]'::JSONB),

('Quiz Builder', 'quiz-builder', 'educational',
 'Create and take interactive quizzes',
 'I want to build a quiz application',
 '["Multiple choice or other question types?", "Should it track scores?", "Timer for each question?"]'::JSONB);

-- Grant permissions
GRANT ALL ON ALL TABLES IN SCHEMA public TO promptmachine;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO promptmachine;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO promptmachine;