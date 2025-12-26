-- Migration: Add disable/enable feature for InstaVibe apps
-- Date: 2025-11-18
-- Description: Allows disabling apps without undeploying them. Shows custom message instead.

-- Add disable fields to instavibe_projects
ALTER TABLE instavibe_projects
ADD COLUMN IF NOT EXISTS is_disabled BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS disabled_message TEXT DEFAULT 'This app is currently unavailable. Please check back later.';

-- Create index for quick lookups
CREATE INDEX IF NOT EXISTS idx_instavibe_projects_disabled
ON instavibe_projects(is_disabled)
WHERE is_disabled = TRUE;

-- Add comment
COMMENT ON COLUMN instavibe_projects.is_disabled IS 'Whether the deployed app is disabled (shows message instead of tool)';
COMMENT ON COLUMN instavibe_projects.disabled_message IS 'Custom message to display when app is disabled';
