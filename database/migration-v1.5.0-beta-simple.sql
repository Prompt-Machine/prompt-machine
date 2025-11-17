-- Prompt Machine v1.5.0-beta Migration (Simplified)
-- Media Handling & File Management System
-- Compatible with limited database permissions

-- ============================================================================
-- PHASE 1: File Storage & Management
-- ============================================================================

-- User files table
CREATE TABLE IF NOT EXISTS user_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,

    -- File information
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL UNIQUE,
    file_type VARCHAR(50) NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,

    -- Classification
    category VARCHAR(50) NOT NULL DEFAULT 'upload',
    media_type VARCHAR(50) NOT NULL DEFAULT 'other',

    -- Association
    tool_id UUID,
    project_execution_id UUID,

    -- File lifecycle
    is_temporary BOOLEAN DEFAULT false,
    is_public BOOLEAN DEFAULT false,

    -- Security
    virus_scan_status VARCHAR(50) DEFAULT 'pending',
    virus_scan_date TIMESTAMP,
    checksum VARCHAR(64),

    -- Metadata
    metadata JSONB DEFAULT '{}',

    -- Access tracking
    download_count INTEGER DEFAULT 0,
    last_accessed_at TIMESTAMP,

    -- Lifecycle dates
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP,
    deleted_at TIMESTAMP,

    CONSTRAINT positive_file_size CHECK (file_size >= 0)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_user_files_user_id ON user_files(user_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_files_category ON user_files(category) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_files_media_type ON user_files(media_type);
CREATE INDEX IF NOT EXISTS idx_user_files_tool_id ON user_files(tool_id) WHERE tool_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_files_expires ON user_files(expires_at) WHERE is_temporary = true AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_files_checksum ON user_files(checksum) WHERE checksum IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_files_created ON user_files(created_at DESC);

-- Add storage quota columns to users table (skip if they exist)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='storage_quota_mb') THEN
        ALTER TABLE users ADD COLUMN storage_quota_mb INTEGER DEFAULT 100;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='storage_used_mb') THEN
        ALTER TABLE users ADD COLUMN storage_used_mb DECIMAL(10,2) DEFAULT 0;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='max_file_size_mb') THEN
        ALTER TABLE users ADD COLUMN max_file_size_mb INTEGER DEFAULT 10;
    END IF;
END $$;

-- Create storage quota tracking function
CREATE OR REPLACE FUNCTION update_user_storage_usage()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE users
        SET storage_used_mb = storage_used_mb + (NEW.file_size / 1024.0 / 1024.0)
        WHERE id = NEW.user_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE users
        SET storage_used_mb = GREATEST(0, storage_used_mb - (OLD.file_size / 1024.0 / 1024.0))
        WHERE id = OLD.user_id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DROP TRIGGER IF EXISTS trg_update_storage_usage ON user_files;
CREATE TRIGGER trg_update_storage_usage
    AFTER INSERT OR DELETE ON user_files
    FOR EACH ROW
    EXECUTE FUNCTION update_user_storage_usage();

-- ============================================================================
-- PHASE 2: Tool Configuration Enhancements
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='projects' AND column_name='accepts_file_upload') THEN
        ALTER TABLE projects ADD COLUMN accepts_file_upload BOOLEAN DEFAULT false;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='projects' AND column_name='accepted_file_types') THEN
        ALTER TABLE projects ADD COLUMN accepted_file_types JSONB DEFAULT '[]';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='projects' AND column_name='max_upload_size_mb') THEN
        ALTER TABLE projects ADD COLUMN max_upload_size_mb INTEGER DEFAULT 10;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='projects' AND column_name='upload_required') THEN
        ALTER TABLE projects ADD COLUMN upload_required BOOLEAN DEFAULT false;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='projects' AND column_name='output_formats') THEN
        ALTER TABLE projects ADD COLUMN output_formats JSONB DEFAULT '{"pdf": false, "image": false, "gif": false, "video": false}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='projects' AND column_name='pdf_template') THEN
        ALTER TABLE projects ADD COLUMN pdf_template VARCHAR(50) DEFAULT 'simple';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='projects' AND column_name='enable_watermark') THEN
        ALTER TABLE projects ADD COLUMN enable_watermark BOOLEAN DEFAULT false;
    END IF;
END $$;

-- ============================================================================
-- PHASE 3: Media Generation Tracking
-- ============================================================================

CREATE TABLE IF NOT EXISTS media_generation_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    tool_id UUID,

    -- Generation details
    media_type VARCHAR(50) NOT NULL,
    generation_method VARCHAR(100),

    -- Input/output files
    input_file_id UUID,
    output_file_id UUID,

    -- Processing details
    processing_time_ms INTEGER,
    status VARCHAR(50) DEFAULT 'pending',
    error_message TEXT,

    -- AI usage
    ai_model VARCHAR(100),
    ai_tokens_used INTEGER,
    ai_cost DECIMAL(10,4),

    -- Metadata
    generation_params JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_media_gen_user_id ON media_generation_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_media_gen_tool_id ON media_generation_logs(tool_id);
CREATE INDEX IF NOT EXISTS idx_media_gen_status ON media_generation_logs(status);
CREATE INDEX IF NOT EXISTS idx_media_gen_created ON media_generation_logs(created_at DESC);

-- ============================================================================
-- PHASE 4: File Sharing & Access Control
-- ============================================================================

CREATE TABLE IF NOT EXISTS file_share_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_id UUID NOT NULL,
    user_id UUID NOT NULL,

    -- Share details
    share_token VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),

    -- Access control
    max_downloads INTEGER,
    download_count INTEGER DEFAULT 0,
    expires_at TIMESTAMP,

    -- Tracking
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_accessed_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_file_shares_token ON file_share_links(share_token) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_file_shares_file_id ON file_share_links(file_id);
CREATE INDEX IF NOT EXISTS idx_file_shares_expires ON file_share_links(expires_at) WHERE is_active = true;

-- ============================================================================
-- PHASE 5: RBAC Permissions (insert only if permissions table exists)
-- ============================================================================

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='permissions') THEN
        -- Insert file permissions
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

        -- Grant to user role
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

        -- Grant to admin role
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

        -- Grant to superadmin role
        INSERT INTO role_permissions (role, permission_id)
        SELECT 'superadmin', id FROM permissions
        WHERE resource IN ('files', 'media')
        ON CONFLICT DO NOTHING;
    END IF;
END $$;

-- ============================================================================
-- PHASE 6: Utility Functions
-- ============================================================================

CREATE OR REPLACE FUNCTION check_user_storage_quota(
    p_user_id UUID,
    p_file_size BIGINT
) RETURNS BOOLEAN AS $$
DECLARE
    v_quota_mb INTEGER;
    v_used_mb DECIMAL(10,2);
    v_new_total_mb DECIMAL(10,2);
BEGIN
    SELECT storage_quota_mb, storage_used_mb
    INTO v_quota_mb, v_used_mb
    FROM users
    WHERE id = p_user_id;

    v_new_total_mb := v_used_mb + (p_file_size / 1024.0 / 1024.0);

    RETURN v_new_total_mb <= v_quota_mb;
END;
$$ LANGUAGE plpgsql;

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

CREATE OR REPLACE FUNCTION cleanup_expired_temp_files()
RETURNS INTEGER AS $$
DECLARE
    v_deleted_count INTEGER;
BEGIN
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
-- Summary
-- ============================================================================

SELECT
    'Migration v1.5.0-beta completed!' as message,
    (SELECT COUNT(*) FROM user_files) as user_files_count,
    (SELECT COUNT(*) FROM media_generation_logs) as media_logs_count,
    (SELECT COUNT(*) FROM file_share_links) as share_links_count;
