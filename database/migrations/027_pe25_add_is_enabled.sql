-- =====================================================
-- PE25 Enhancement: Add is_enabled column for project toggle functionality
-- Version: 2.5.2
-- Date: 2025-12-13
-- =====================================================

-- Add is_enabled column to pe25_projects table
-- This allows users to enable/disable projects without archiving them
ALTER TABLE pe25_projects ADD COLUMN IF NOT EXISTS is_enabled BOOLEAN DEFAULT true;

-- Create an index for efficient filtering by enabled status
CREATE INDEX IF NOT EXISTS idx_pe25_projects_is_enabled ON pe25_projects(is_enabled);

-- Update existing projects to be enabled by default
UPDATE pe25_projects SET is_enabled = true WHERE is_enabled IS NULL;

-- =====================================================
-- COMPLETION MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE 'PE25 Enhancement Migration Applied Successfully!';
    RAISE NOTICE 'Added: is_enabled column to pe25_projects table';
    RAISE NOTICE 'Created: idx_pe25_projects_is_enabled index';
END $$;
