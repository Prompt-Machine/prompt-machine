-- Prompt Machine v1.5.0-beta Migration
-- Media Handling & File Management System
-- PostgreSQL 14+

-- ============================================================================
-- PHASE 1: File Storage & Management
-- ============================================================================

-- Create file category enum
CREATE TYPE file_category AS ENUM ('upload', 'download', 'generated', 'temp');

-- Create media type enum
CREATE TYPE media_type AS ENUM ('image', 'pdf', 'video', 'gif', 'document', 'data', 'other');

-- User files table - comprehensive file tracking
CREATE TABLE IF NOT EXISTS user_files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- File information
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL UNIQUE,
    file_type VARCHAR(50) NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,

    -- Classification
    category file_category NOT NULL DEFAULT 'upload',
    media_type media_type NOT NULL DEFAULT 'other',

    -- Association
    tool_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    project_execution_id UUID,

    -- File lifecycle
    is_temporary BOOLEAN DEFAULT false,
    is_public BOOLEAN DEFAULT false,

    -- Security
    virus_scan_status VARCHAR(50) DEFAULT 'pending', -- pending, clean, infected, error
    virus_scan_date TIMESTAMP,
    checksum VARCHAR(64), -- SHA-256 hash for deduplication

    -- Metadata
    metadata JSONB DEFAULT '{}',

    -- Access tracking
    download_count INTEGER DEFAULT 0,
    last_accessed_at TIMESTAMP,

    -- Lifecycle dates
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP,
    deleted_at TIMESTAMP,

    -- Indexes will be added below
    CONSTRAINT positive_file_size CHECK (file_size >= 0)
);

-- Create indexes for performance
CREATE INDEX idx_user_files_user_id ON user_files(user_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_user_files_category ON user_files(category) WHERE deleted_at IS NULL;
CREATE INDEX idx_user_files_media_type ON user_files(media_type);
CREATE INDEX idx_user_files_tool_id ON user_files(tool_id) WHERE tool_id IS NOT NULL;
CREATE INDEX idx_user_files_expires ON user_files(expires_at) WHERE is_temporary = true AND deleted_at IS NULL;
CREATE INDEX idx_user_files_checksum ON user_files(checksum) WHERE checksum IS NOT NULL;
CREATE INDEX idx_user_files_created ON user_files(created_at DESC);

-- Add storage quota columns to users table
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS storage_quota_mb INTEGER DEFAULT 100,
    ADD COLUMN IF NOT EXISTS storage_used_mb DECIMAL(10,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS max_file_size_mb INTEGER DEFAULT 10;

-- Create storage quota function
CREATE OR REPLACE FUNCTION update_user_storage_usage()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Add file size to user's storage
        UPDATE users
        SET storage_used_mb = storage_used_mb + (NEW.file_size / 1024.0 / 1024.0)
        WHERE id = NEW.user_id;
    ELSIF TG_OP = 'DELETE' THEN
        -- Subtract file size from user's storage
        UPDATE users
        SET storage_used_mb = GREATEST(0, storage_used_mb - (OLD.file_size / 1024.0 / 1024.0))
        WHERE id = OLD.user_id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for storage tracking
DROP TRIGGER IF EXISTS trg_update_storage_usage ON user_files;
CREATE TRIGGER trg_update_storage_usage
    AFTER INSERT OR DELETE ON user_files
    FOR EACH ROW
    EXECUTE FUNCTION update_user_storage_usage();

-- ============================================================================
-- PHASE 2: Tool Configuration Enhancements
-- ============================================================================

-- Add file upload configuration to projects table
ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS accepts_file_upload BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS accepted_file_types JSONB DEFAULT '[]',
    ADD COLUMN IF NOT EXISTS max_upload_size_mb INTEGER DEFAULT 10,
    ADD COLUMN IF NOT EXISTS upload_required BOOLEAN DEFAULT false;

-- Add output format options to projects table
ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS output_formats JSONB DEFAULT '{"pdf": false, "image": false, "gif": false, "video": false}',
    ADD COLUMN IF NOT EXISTS pdf_template VARCHAR(50) DEFAULT 'simple',
    ADD COLUMN IF NOT EXISTS enable_watermark BOOLEAN DEFAULT false;

-- ============================================================================
-- PHASE 3: Media Generation Tracking
-- ============================================================================

-- Media generation logs table
CREATE TABLE IF NOT EXISTS media_generation_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tool_id UUID REFERENCES projects(id) ON DELETE SET NULL,

    -- Generation details
    media_type media_type NOT NULL,
    generation_method VARCHAR(100), -- 'ai', 'programmatic', 'conversion'

    -- Input/output files
    input_file_id UUID REFERENCES user_files(id) ON DELETE SET NULL,
    output_file_id UUID REFERENCES user_files(id) ON DELETE SET NULL,

    -- Processing details
    processing_time_ms INTEGER,
    status VARCHAR(50) DEFAULT 'pending', -- pending, processing, completed, failed
    error_message TEXT,

    -- AI usage (if applicable)
    ai_model VARCHAR(100),
    ai_tokens_used INTEGER,
    ai_cost DECIMAL(10,4),

    -- Metadata
    generation_params JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_media_gen_user_id ON media_generation_logs(user_id);
CREATE INDEX idx_media_gen_tool_id ON media_generation_logs(tool_id);
CREATE INDEX idx_media_gen_status ON media_generation_logs(status);
CREATE INDEX idx_media_gen_created ON media_generation_logs(created_at DESC);

-- ============================================================================
-- PHASE 4: File Sharing & Access Control
-- ============================================================================

-- File share links table (for secure sharing)
CREATE TABLE IF NOT EXISTS file_share_links (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    file_id UUID NOT NULL REFERENCES user_files(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Share details
    share_token VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255), -- Optional password protection

    -- Access control
    max_downloads INTEGER,
    download_count INTEGER DEFAULT 0,
    expires_at TIMESTAMP,

    -- Tracking
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_accessed_at TIMESTAMP
);

CREATE INDEX idx_file_shares_token ON file_share_links(share_token) WHERE is_active = true;
CREATE INDEX idx_file_shares_file_id ON file_share_links(file_id);
CREATE INDEX idx_file_shares_expires ON file_share_links(expires_at) WHERE is_active = true;

-- ============================================================================
-- PHASE 5: RBAC Permissions for File Operations
-- ============================================================================

-- Insert new permissions for file operations
INSERT INTO permissions (name, resource, action, description, is_system)
VALUES
    ('upload:files', 'files', 'upload', 'Can upload files to tools', true),
    ('download:files', 'files', 'download', 'Can download generated files', true),
    ('delete:files', 'files', 'delete', 'Can delete own files', true),
    ('manage:files', 'files', 'manage', 'Can manage all user files (admin)', true),
    ('generate:pdf', 'media', 'generate', 'Can generate PDF outputs', true),
    ('generate:image', 'media', 'generate', 'Can generate image outputs', true),
    ('generate:gif', 'media', 'generate', 'Can generate GIF outputs', true),
    ('generate:video', 'media', 'generate', 'Can generate video outputs', true),
    ('share:files', 'files', 'share', 'Can create file share links', true)
ON CONFLICT (name) DO NOTHING;

-- Grant permissions to roles
-- User role: basic file operations
INSERT INTO role_permissions (role, permission_id)
SELECT 'user', id FROM permissions
WHERE name IN (
    'upload:files',
    'download:files',
    'delete:files',
    'generate:pdf',
    'generate:image',
    'share:files'
)
ON CONFLICT DO NOTHING;

-- Admin role: all file operations except video (premium)
INSERT INTO role_permissions (role, permission_id)
SELECT 'admin', id FROM permissions
WHERE name IN (
    'upload:files',
    'download:files',
    'delete:files',
    'manage:files',
    'generate:pdf',
    'generate:image',
    'generate:gif',
    'share:files'
)
ON CONFLICT DO NOTHING;

-- Superadmin role: everything (has all permissions by default)
INSERT INTO role_permissions (role, permission_id)
SELECT 'superadmin', id FROM permissions
WHERE resource IN ('files', 'media')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- PHASE 6: Storage Quotas by Subscription Tier
-- ============================================================================

-- Update subscription plans with file storage limits
-- This assumes subscription_plans table exists
ALTER TABLE subscription_plans
    ADD COLUMN IF NOT EXISTS storage_quota_mb INTEGER DEFAULT 100,
    ADD COLUMN IF NOT EXISTS max_file_size_mb INTEGER DEFAULT 10,
    ADD COLUMN IF NOT EXISTS max_files_per_tool INTEGER DEFAULT 5;

-- Default quotas (will be updated via seed data)
UPDATE subscription_plans
SET
    storage_quota_mb = CASE slug
        WHEN 'free' THEN 100
        WHEN 'basic' THEN 500
        WHEN 'pro' THEN 5120
        WHEN 'enterprise' THEN 51200
        ELSE 100
    END,
    max_file_size_mb = CASE slug
        WHEN 'free' THEN 10
        WHEN 'basic' THEN 50
        WHEN 'pro' THEN 100
        WHEN 'enterprise' THEN 500
        ELSE 10
    END,
    max_files_per_tool = CASE slug
        WHEN 'free' THEN 5
        WHEN 'basic' THEN 20
        WHEN 'pro' THEN 100
        WHEN 'enterprise' THEN -1
        ELSE 5
    END
WHERE slug IN ('free', 'basic', 'pro', 'enterprise');

-- ============================================================================
-- PHASE 7: Analytics & Tracking
-- ============================================================================

-- Add file operation events to analytics
-- Assumes analytics_events table exists
-- Events will be tracked: file_upload, file_download, pdf_generated, media_generated

-- ============================================================================
-- PHASE 8: Utility Functions
-- ============================================================================

-- Function to check user storage quota
CREATE OR REPLACE FUNCTION check_user_storage_quota(
    p_user_id UUID,
    p_file_size BIGINT
) RETURNS BOOLEAN AS $$
DECLARE
    v_quota_mb INTEGER;
    v_used_mb DECIMAL(10,2);
    v_new_total_mb DECIMAL(10,2);
BEGIN
    -- Get user's quota and current usage
    SELECT storage_quota_mb, storage_used_mb
    INTO v_quota_mb, v_used_mb
    FROM users
    WHERE id = p_user_id;

    -- Calculate new total
    v_new_total_mb := v_used_mb + (p_file_size / 1024.0 / 1024.0);

    -- Check if within quota
    RETURN v_new_total_mb <= v_quota_mb;
END;
$$ LANGUAGE plpgsql;

-- Function to get user file statistics
CREATE OR REPLACE FUNCTION get_user_file_stats(p_user_id UUID)
RETURNS TABLE (
    total_files BIGINT,
    total_size_mb DECIMAL(10,2),
    uploads_count BIGINT,
    downloads_count BIGINT,
    generated_count BIGINT,
    quota_mb INTEGER,
    quota_used_percent DECIMAL(5,2)
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        COUNT(*)::BIGINT as total_files,
        COALESCE(SUM(file_size) / 1024.0 / 1024.0, 0)::DECIMAL(10,2) as total_size_mb,
        COUNT(*) FILTER (WHERE category = 'upload')::BIGINT as uploads_count,
        COUNT(*) FILTER (WHERE category = 'download')::BIGINT as downloads_count,
        COUNT(*) FILTER (WHERE category = 'generated')::BIGINT as generated_count,
        u.storage_quota_mb as quota_mb,
        CASE
            WHEN u.storage_quota_mb > 0 THEN
                (u.storage_used_mb / u.storage_quota_mb * 100)::DECIMAL(5,2)
            ELSE 0
        END as quota_used_percent
    FROM user_files uf
    RIGHT JOIN users u ON u.id = p_user_id
    WHERE (uf.user_id = p_user_id OR uf.user_id IS NULL)
        AND (uf.deleted_at IS NULL OR uf.deleted_at IS NULL)
    GROUP BY u.storage_quota_mb, u.storage_used_mb;
END;
$$ LANGUAGE plpgsql;

-- Function to cleanup expired temporary files
CREATE OR REPLACE FUNCTION cleanup_expired_temp_files()
RETURNS INTEGER AS $$
DECLARE
    v_deleted_count INTEGER;
BEGIN
    -- Mark expired temp files as deleted
    UPDATE user_files
    SET deleted_at = CURRENT_TIMESTAMP
    WHERE is_temporary = true
        AND expires_at < CURRENT_TIMESTAMP
        AND deleted_at IS NULL;

    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

    RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- PHASE 9: Version Tracking
-- ============================================================================

-- Update system version
INSERT INTO system_settings (key, value, value_type, description)
VALUES (
    'prompt_engineer_version',
    '1.5.0-beta',
    'string',
    'Prompt Engineer module version with media handling capabilities'
)
ON CONFLICT (key) DO UPDATE
SET value = '1.5.0-beta',
    updated_at = CURRENT_TIMESTAMP;

-- Track migration
INSERT INTO system_settings (key, value, value_type, description)
VALUES (
    'last_migration',
    'v1.5.0-beta',
    'string',
    'Last applied database migration'
)
ON CONFLICT (key) DO UPDATE
SET value = 'v1.5.0-beta',
    updated_at = CURRENT_TIMESTAMP;

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Verify tables created
DO $$
BEGIN
    ASSERT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user_files'),
        'Table user_files not created';
    ASSERT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'media_generation_logs'),
        'Table media_generation_logs not created';
    ASSERT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'file_share_links'),
        'Table file_share_links not created';

    RAISE NOTICE 'Migration v1.5.0-beta completed successfully!';
END $$;

-- Show summary
SELECT
    'user_files' as table_name,
    COUNT(*) as row_count
FROM user_files
UNION ALL
SELECT 'media_generation_logs', COUNT(*) FROM media_generation_logs
UNION ALL
SELECT 'file_share_links', COUNT(*) FROM file_share_links;
