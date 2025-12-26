-- Migration to set InstaVibe projects to public by default
-- Created: 2025-11-19
-- Purpose: Make newly created InstaVibe apps public by default for better discoverability

-- Change the default value of is_public column to true
ALTER TABLE instavibe_projects
ALTER COLUMN is_public SET DEFAULT true;

-- Update any existing draft projects that haven't been explicitly set to private
-- Only update projects that are in 'ready' or 'deployed' status and haven't been explicitly set
UPDATE instavibe_projects
SET is_public = true
WHERE status IN ('ready', 'deployed')
AND is_public = false
AND created_at > CURRENT_DATE - INTERVAL '7 days';  -- Only recent projects to avoid changing old preferences

-- Add comment to column for documentation
COMMENT ON COLUMN instavibe_projects.is_public IS 'Whether the app is publicly visible. Defaults to true for better discoverability.';