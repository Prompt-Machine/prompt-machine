-- ========================================
-- PDF Storage System Migration
-- Version: 4.0.0rc
-- ========================================
-- This migration adds PDF storage capabilities for user-generated content
-- Implements 10MB storage quota per user with future monetization options

-- Create user_pdf_storage table
CREATE TABLE IF NOT EXISTS user_pdf_storage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(512) NOT NULL,
    file_size BIGINT NOT NULL DEFAULT 0, -- Size in bytes
    mime_type VARCHAR(100) DEFAULT 'application/pdf',
    tool_name VARCHAR(255), -- Denormalized for quick access
    tool_slug VARCHAR(255), -- Denormalized for quick access
    metadata JSONB DEFAULT '{}', -- Stores input params, generation metadata, etc.

    -- Storage tracking
    created_at TIMESTAMP DEFAULT NOW(),
    accessed_at TIMESTAMP DEFAULT NOW(), -- Last time PDF was accessed
    download_count INTEGER DEFAULT 0, -- Track downloads

    -- Indexing for performance
    CONSTRAINT unique_file_path UNIQUE(file_path)
);

-- Create indexes for user_pdf_storage
CREATE INDEX IF NOT EXISTS idx_user_pdf_storage_user_id ON user_pdf_storage(user_id);
CREATE INDEX IF NOT EXISTS idx_user_pdf_storage_project_id ON user_pdf_storage(project_id);
CREATE INDEX IF NOT EXISTS idx_user_pdf_storage_created_at ON user_pdf_storage(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_pdf_storage_tool_slug ON user_pdf_storage(tool_slug);

-- Create user_storage_quota table
CREATE TABLE IF NOT EXISTS user_storage_quota (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    total_quota BIGINT NOT NULL DEFAULT 10485760, -- 10MB in bytes (10 * 1024 * 1024)
    used_space BIGINT NOT NULL DEFAULT 0, -- Current usage in bytes
    file_count INTEGER NOT NULL DEFAULT 0, -- Number of stored files

    -- Quota management
    quota_exceeded BOOLEAN DEFAULT FALSE,
    last_cleanup_at TIMESTAMP DEFAULT NOW(),

    -- Monetization
    is_premium BOOLEAN DEFAULT FALSE, -- Premium users get more storage
    premium_quota BIGINT DEFAULT NULL, -- Additional quota for premium users

    -- Tracking
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),

    CONSTRAINT check_non_negative_usage CHECK (used_space >= 0),
    CONSTRAINT check_non_negative_count CHECK (file_count >= 0)
);

-- Create index for user_storage_quota
CREATE INDEX IF NOT EXISTS idx_user_storage_quota_user_id ON user_storage_quota(user_id);
CREATE INDEX IF NOT EXISTS idx_user_storage_quota_exceeded ON user_storage_quota(quota_exceeded);

-- Create function to update storage usage
CREATE OR REPLACE FUNCTION update_storage_usage()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- Add file size to quota usage
        INSERT INTO user_storage_quota (user_id, used_space, file_count)
        VALUES (NEW.user_id, NEW.file_size, 1)
        ON CONFLICT (user_id)
        DO UPDATE SET
            used_space = user_storage_quota.used_space + NEW.file_size,
            file_count = user_storage_quota.file_count + 1,
            quota_exceeded = (user_storage_quota.used_space + NEW.file_size) > user_storage_quota.total_quota,
            updated_at = NOW();

        RETURN NEW;

    ELSIF TG_OP = 'DELETE' THEN
        -- Subtract file size from quota usage
        UPDATE user_storage_quota
        SET
            used_space = GREATEST(0, used_space - OLD.file_size),
            file_count = GREATEST(0, file_count - 1),
            quota_exceeded = (used_space - OLD.file_size) > total_quota,
            updated_at = NOW()
        WHERE user_id = OLD.user_id;

        RETURN OLD;

    ELSIF TG_OP = 'UPDATE' AND NEW.file_size != OLD.file_size THEN
        -- Handle file size changes (if file is replaced)
        UPDATE user_storage_quota
        SET
            used_space = used_space - OLD.file_size + NEW.file_size,
            quota_exceeded = (used_space - OLD.file_size + NEW.file_size) > total_quota,
            updated_at = NOW()
        WHERE user_id = NEW.user_id;

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for storage usage updates
DROP TRIGGER IF EXISTS trigger_update_storage_usage ON user_pdf_storage;
CREATE TRIGGER trigger_update_storage_usage
    AFTER INSERT OR UPDATE OR DELETE ON user_pdf_storage
    FOR EACH ROW
    EXECUTE FUNCTION update_storage_usage();

-- Create function to get user storage stats
CREATE OR REPLACE FUNCTION get_user_storage_stats(p_user_id UUID)
RETURNS TABLE (
    total_quota BIGINT,
    used_space BIGINT,
    available_space BIGINT,
    file_count INTEGER,
    quota_exceeded BOOLEAN,
    usage_percentage NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        q.total_quota,
        q.used_space,
        (q.total_quota - q.used_space) AS available_space,
        q.file_count,
        q.quota_exceeded,
        ROUND((q.used_space::NUMERIC / q.total_quota::NUMERIC) * 100, 2) AS usage_percentage
    FROM user_storage_quota q
    WHERE q.user_id = p_user_id;

    -- If no quota record exists, return defaults
    IF NOT FOUND THEN
        RETURN QUERY
        SELECT
            10485760::BIGINT AS total_quota, -- 10MB
            0::BIGINT AS used_space,
            10485760::BIGINT AS available_space,
            0::INTEGER AS file_count,
            FALSE AS quota_exceeded,
            0.0::NUMERIC AS usage_percentage;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Create function to get user's PDF files organized by tool
CREATE OR REPLACE FUNCTION get_user_pdfs_by_tool(p_user_id UUID)
RETURNS TABLE (
    tool_slug VARCHAR,
    tool_name VARCHAR,
    file_count INTEGER,
    total_size BIGINT,
    files JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        pdf.tool_slug,
        pdf.tool_name,
        COUNT(*)::INTEGER AS file_count,
        SUM(pdf.file_size)::BIGINT AS total_size,
        jsonb_agg(
            jsonb_build_object(
                'id', pdf.id,
                'file_name', pdf.file_name,
                'file_size', pdf.file_size,
                'created_at', pdf.created_at,
                'accessed_at', pdf.accessed_at,
                'download_count', pdf.download_count,
                'metadata', pdf.metadata
            ) ORDER BY pdf.created_at DESC
        ) AS files
    FROM user_pdf_storage pdf
    WHERE pdf.user_id = p_user_id
    GROUP BY pdf.tool_slug, pdf.tool_name
    ORDER BY MAX(pdf.created_at) DESC;
END;
$$ LANGUAGE plpgsql;

-- Add comment documentation
COMMENT ON TABLE user_pdf_storage IS 'Stores PDF files generated by tools for logged-in users. Organized by tool for easy management.';
COMMENT ON TABLE user_storage_quota IS 'Tracks storage quota usage per user. Default 10MB, expandable for premium users.';
COMMENT ON FUNCTION update_storage_usage() IS 'Trigger function that automatically updates storage quota when PDFs are added/removed.';
COMMENT ON FUNCTION get_user_storage_stats(UUID) IS 'Returns comprehensive storage statistics for a user including quota, usage, and percentages.';
COMMENT ON FUNCTION get_user_pdfs_by_tool(UUID) IS 'Returns all PDFs for a user organized by the tool that created them.';

-- Insert default quotas for existing users (optional - can be done via application)
-- INSERT INTO user_storage_quota (user_id, total_quota, used_space, file_count)
-- SELECT id, 10485760, 0, 0 FROM users
-- ON CONFLICT (user_id) DO NOTHING;

COMMIT;
