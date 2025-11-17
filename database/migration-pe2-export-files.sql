-- ========================================
-- PE2 Export & File Management Migration
-- Adds support for PDF/Image export and Saved Files integration
-- ========================================

-- This migration ensures the generated_files table exists and is properly
-- integrated with PE2 projects for tracking PDF and image exports

-- Step 1: Ensure generated_files table exists (from existing migration)
-- If already run, this will be skipped
CREATE TABLE IF NOT EXISTS generated_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    file_type VARCHAR(50) NOT NULL, -- 'pdf', 'image', 'zip', 'template'
    file_path TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    original_filename TEXT,
    mime_type VARCHAR(100),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP, -- Optional expiration for temporary files
    download_count INTEGER DEFAULT 0,
    is_public BOOLEAN DEFAULT FALSE,
    share_token VARCHAR(32) UNIQUE
);

-- Step 2: Create indexes if they don't exist
CREATE INDEX IF NOT EXISTS idx_generated_files_user ON generated_files(user_id);
CREATE INDEX IF NOT EXISTS idx_generated_files_project ON generated_files(project_id);
CREATE INDEX IF NOT EXISTS idx_generated_files_created ON generated_files(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_generated_files_share_token ON generated_files(share_token) WHERE share_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_generated_files_file_type ON generated_files(file_type);

-- Step 3: Add PE2-specific index for filtering
CREATE INDEX IF NOT EXISTS idx_generated_files_pe2_source ON generated_files((metadata->>'source'))
WHERE metadata->>'source' = 'pe2';

CREATE INDEX IF NOT EXISTS idx_generated_files_pe2_project ON generated_files((metadata->>'pe2_project_id'))
WHERE metadata->>'pe2_project_id' IS NOT NULL;

-- Step 4: Add storage quota columns to users table (if not exists)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='storage_quota_bytes') THEN
        ALTER TABLE users ADD COLUMN storage_quota_bytes BIGINT DEFAULT 10485760; -- 10MB default
        COMMENT ON COLUMN users.storage_quota_bytes IS 'User storage quota in bytes (10MB = 10485760)';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='storage_used_bytes') THEN
        ALTER TABLE users ADD COLUMN storage_used_bytes BIGINT DEFAULT 0;
        COMMENT ON COLUMN users.storage_used_bytes IS 'Current storage usage in bytes';
    END IF;
END $$;

-- Step 5: Create/replace storage management functions
CREATE OR REPLACE FUNCTION update_user_storage_usage()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Add file size to user's storage
        UPDATE users
        SET storage_used_bytes = COALESCE(storage_used_bytes, 0) + NEW.file_size_bytes
        WHERE id = NEW.user_id AND NEW.user_id IS NOT NULL;
    ELSIF TG_OP = 'DELETE' THEN
        -- Subtract file size from user's storage
        UPDATE users
        SET storage_used_bytes = GREATEST(0, COALESCE(storage_used_bytes, 0) - OLD.file_size_bytes)
        WHERE id = OLD.user_id AND OLD.user_id IS NOT NULL;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 6: Create trigger for storage tracking
DROP TRIGGER IF EXISTS trg_update_storage_usage ON generated_files;
CREATE TRIGGER trg_update_storage_usage
AFTER INSERT OR DELETE ON generated_files
FOR EACH ROW
EXECUTE FUNCTION update_user_storage_usage();

-- Step 7: Create function to check storage capacity
CREATE OR REPLACE FUNCTION check_user_storage_capacity(
    p_user_id UUID,
    p_file_size_bytes BIGINT
)
RETURNS BOOLEAN AS $$
DECLARE
    v_storage_used BIGINT;
    v_storage_quota BIGINT;
BEGIN
    SELECT
        COALESCE(storage_used_bytes, 0),
        COALESCE(storage_quota_bytes, 10485760) -- Default 10MB
    INTO v_storage_used, v_storage_quota
    FROM users
    WHERE id = p_user_id;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    RETURN (v_storage_used + p_file_size_bytes) <= v_storage_quota;
END;
$$ LANGUAGE plpgsql;

-- Step 8: Create function to generate unique share token
CREATE OR REPLACE FUNCTION generate_share_token()
RETURNS VARCHAR(32) AS $$
DECLARE
    v_token VARCHAR(32);
    v_exists BOOLEAN;
BEGIN
    LOOP
        v_token := encode(gen_random_bytes(16), 'hex');
        SELECT EXISTS(SELECT 1 FROM generated_files WHERE share_token = v_token) INTO v_exists;
        EXIT WHEN NOT v_exists;
    END LOOP;
    RETURN v_token;
END;
$$ LANGUAGE plpgsql;

-- Step 9: Create cleanup function for expired files
CREATE OR REPLACE FUNCTION cleanup_expired_files()
RETURNS INTEGER AS $$
DECLARE
    v_deleted_count INTEGER;
BEGIN
    WITH deleted AS (
        DELETE FROM generated_files
        WHERE expires_at IS NOT NULL AND expires_at < NOW()
        RETURNING id
    )
    SELECT COUNT(*) INTO v_deleted_count FROM deleted;

    RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Step 10: Create view for user storage summary (PE2-specific)
CREATE OR REPLACE VIEW user_pe2_storage_summary AS
SELECT
    u.id AS user_id,
    u.email,
    u.storage_quota_bytes,
    COALESCE(u.storage_used_bytes, 0) AS storage_used_bytes,
    u.storage_quota_bytes - COALESCE(u.storage_used_bytes, 0) AS storage_available_bytes,
    ROUND((COALESCE(u.storage_used_bytes, 0)::NUMERIC / NULLIF(u.storage_quota_bytes, 0)::NUMERIC) * 100, 2) AS storage_used_percent,
    COUNT(gf.id) FILTER (WHERE gf.metadata->>'source' = 'pe2')::INTEGER AS pe2_total_files,
    COUNT(gf.id) FILTER (WHERE gf.metadata->>'source' = 'pe2' AND gf.file_type = 'pdf')::INTEGER AS pe2_pdf_files,
    COUNT(gf.id) FILTER (WHERE gf.metadata->>'source' = 'pe2' AND gf.file_type = 'image')::INTEGER AS pe2_image_files,
    SUM(gf.file_size_bytes) FILTER (WHERE gf.metadata->>'source' = 'pe2')::BIGINT AS pe2_storage_used
FROM users u
LEFT JOIN generated_files gf ON gf.user_id = u.id
GROUP BY u.id, u.email, u.storage_quota_bytes, u.storage_used_bytes;

-- Step 11: Ensure PE2 projects have export columns
DO $$
BEGIN
    -- These columns should already exist from pe2-schema.sql
    -- This is just a safety check
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='pe2_projects' AND column_name='enable_pdf_export') THEN
        ALTER TABLE pe2_projects ADD COLUMN enable_pdf_export BOOLEAN DEFAULT false;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='pe2_projects' AND column_name='enable_image_generation') THEN
        ALTER TABLE pe2_projects ADD COLUMN enable_image_generation BOOLEAN DEFAULT false;
    END IF;
END $$;

-- Step 12: Create helper function to get PE2 file statistics
CREATE OR REPLACE FUNCTION get_pe2_project_file_stats(p_project_id INTEGER)
RETURNS TABLE (
    total_files BIGINT,
    total_pdfs BIGINT,
    total_images BIGINT,
    total_size_bytes BIGINT,
    unique_users BIGINT,
    most_recent_file TIMESTAMP
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        COUNT(*)::BIGINT AS total_files,
        COUNT(*) FILTER (WHERE file_type = 'pdf')::BIGINT AS total_pdfs,
        COUNT(*) FILTER (WHERE file_type = 'image')::BIGINT AS total_images,
        COALESCE(SUM(file_size_bytes), 0)::BIGINT AS total_size_bytes,
        COUNT(DISTINCT user_id)::BIGINT AS unique_users,
        MAX(created_at) AS most_recent_file
    FROM generated_files
    WHERE metadata->>'pe2_project_id' = p_project_id::TEXT
    AND metadata->>'source' = 'pe2';
END;
$$ LANGUAGE plpgsql;

-- Step 13: Add comments for documentation
COMMENT ON TABLE generated_files IS 'Stores metadata for user-generated files including PE2 PDF and image exports';
COMMENT ON COLUMN generated_files.file_type IS 'Type of file: pdf, image, zip, template';
COMMENT ON COLUMN generated_files.file_path IS 'Relative path to file in storage system';
COMMENT ON COLUMN generated_files.metadata IS 'JSON metadata including PE2 project info: {source, pe2_project_id, pe2_project_name, pe2_inputs, etc}';
COMMENT ON COLUMN generated_files.share_token IS 'Unique token for public sharing via /api/pe2-runtime/download/:token';
COMMENT ON COLUMN generated_files.is_public IS 'Whether file can be accessed via share_token without authentication';

COMMENT ON FUNCTION check_user_storage_capacity IS 'Check if user has sufficient storage quota for a new file';
COMMENT ON FUNCTION generate_share_token IS 'Generate unique 32-character hex token for file sharing';
COMMENT ON FUNCTION cleanup_expired_files IS 'Delete files past their expiration date, returns count deleted';
COMMENT ON FUNCTION get_pe2_project_file_stats IS 'Get file generation statistics for a PE2 project';

COMMENT ON VIEW user_pe2_storage_summary IS 'Summary of user storage usage with PE2-specific metrics';

-- Step 14: Create sample data update (optional - for testing)
-- Update existing users to have storage quota if they don't
UPDATE users
SET storage_quota_bytes = 10485760  -- 10MB
WHERE storage_quota_bytes IS NULL OR storage_quota_bytes = 0;

-- Step 15: Grant necessary permissions (adjust as needed for your setup)
-- GRANT SELECT, INSERT, DELETE ON generated_files TO your_app_user;
-- GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO your_app_user;

-- Migration complete
DO $$
BEGIN
    RAISE NOTICE 'PE2 Export & File Management migration completed successfully';
    RAISE NOTICE 'Features enabled:';
    RAISE NOTICE '  - PDF export with save-to-files support';
    RAISE NOTICE '  - AI image generation with storage';
    RAISE NOTICE '  - User storage quota management';
    RAISE NOTICE '  - File sharing via tokens';
    RAISE NOTICE '  - PE2-specific file tracking and analytics';
END $$;
