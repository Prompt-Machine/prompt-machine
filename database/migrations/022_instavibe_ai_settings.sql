-- Migration: Add AI settings for InstaVibe apps
-- Date: 2025-11-18
-- Description: Allows per-app AI customization (model, temperature, max_tokens, etc.)

-- Add ai_settings column to instavibe_projects
ALTER TABLE instavibe_projects
ADD COLUMN IF NOT EXISTS ai_settings JSONB DEFAULT '{}'::jsonb;

-- Create index for JSONB queries
CREATE INDEX IF NOT EXISTS idx_instavibe_projects_ai_settings
ON instavibe_projects USING gin(ai_settings);

-- Add comment
COMMENT ON COLUMN instavibe_projects.ai_settings IS 'Per-app AI customization settings (model, temperature, max_tokens, system_prompt, etc.)';

-- Example ai_settings structure:
-- {
--   "model": "claude-sonnet-4",
--   "temperature": 0.7,
--   "max_tokens": 2000,
--   "top_p": 0.9,
--   "system_prompt": "",
--   "frequency_penalty": 0,
--   "presence_penalty": 0
-- }
