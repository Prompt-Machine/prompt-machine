-- ========================================
-- PE2 AI Settings Columns Migration
-- Adds columns for per-project AI optimization settings
-- ========================================

-- Add AI settings columns to pe2_projects table if they don't exist
ALTER TABLE pe2_projects
ADD COLUMN IF NOT EXISTS use_global_ai_settings BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS ai_model VARCHAR(100),
ADD COLUMN IF NOT EXISTS ai_provider VARCHAR(50) DEFAULT 'anthropic',
ADD COLUMN IF NOT EXISTS cache_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS cache_ttl INTEGER DEFAULT 3600;

-- Add index for faster queries
CREATE INDEX IF NOT EXISTS idx_pe2_projects_ai_settings ON pe2_projects(use_global_ai_settings);

-- Add comment
COMMENT ON COLUMN pe2_projects.use_global_ai_settings IS 'Whether to use global AI settings or custom per-project settings';
COMMENT ON COLUMN pe2_projects.ai_model IS 'Custom AI model (e.g., claude-3-opus-20240229). NULL means use system default.';
COMMENT ON COLUMN pe2_projects.ai_provider IS 'AI provider (anthropic, openai, etc.)';
COMMENT ON COLUMN pe2_projects.cache_enabled IS 'Whether to enable response caching for this project';
COMMENT ON COLUMN pe2_projects.cache_ttl IS 'Cache time-to-live in seconds';
