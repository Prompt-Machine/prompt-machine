-- Migration: Output Gallery System
-- Description: Add tables and functionality for public tool output gallery with story/feed format
-- Version: 4.1.0
-- Date: 2025-10-22

-- ============================================================================
-- 1. CREATE TOOL EXECUTION RESULTS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS tool_execution_results (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    session_id UUID,

    -- Input/Output Data
    inputs JSONB NOT NULL DEFAULT '{}'::jsonb,
    output TEXT NOT NULL,
    output_length INTEGER GENERATED ALWAYS AS (length(output)) STORED,

    -- AI Generation Metadata
    tokens_used JSONB DEFAULT '{}'::jsonb, -- {input_tokens, output_tokens, total}
    model_used VARCHAR(100),
    cost DECIMAL(10, 6),
    generation_time_ms INTEGER,

    -- Sharing & SEO
    share_token VARCHAR(64) UNIQUE NOT NULL,
    slug VARCHAR(255),
    is_public BOOLEAN DEFAULT TRUE,

    -- Engagement Metrics
    view_count INTEGER DEFAULT 0,
    vote_count INTEGER DEFAULT 0,
    share_count INTEGER DEFAULT 0,
    favorite_count INTEGER DEFAULT 0,

    -- User Interactions
    is_favorite BOOLEAN DEFAULT FALSE,
    rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
    tags TEXT[] DEFAULT ARRAY[]::TEXT[],
    notes TEXT,

    -- Moderation
    is_flagged BOOLEAN DEFAULT FALSE,
    flag_count INTEGER DEFAULT 0,
    moderation_status VARCHAR(20) DEFAULT 'approved' CHECK (moderation_status IN ('approved', 'pending', 'rejected', 'hidden')),

    -- Additional Metadata
    metadata JSONB DEFAULT '{}'::jsonb,
    ip_address INET,
    user_agent TEXT,

    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_viewed_at TIMESTAMP,

    -- Constraints
    CONSTRAINT valid_output_length CHECK (length(output) > 0)
);

-- Indexes for performance
CREATE INDEX idx_tool_exec_results_project ON tool_execution_results(project_id);
CREATE INDEX idx_tool_exec_results_user ON tool_execution_results(user_id);
CREATE INDEX idx_tool_exec_results_session ON tool_execution_results(session_id);
CREATE INDEX idx_tool_exec_results_share_token ON tool_execution_results(share_token);
CREATE INDEX idx_tool_exec_results_created ON tool_execution_results(created_at DESC);
CREATE INDEX idx_tool_exec_results_public ON tool_execution_results(is_public) WHERE is_public = TRUE;
CREATE INDEX idx_tool_exec_results_votes ON tool_execution_results(vote_count DESC);
CREATE INDEX idx_tool_exec_results_views ON tool_execution_results(view_count DESC);

-- Composite indexes for common queries
CREATE INDEX idx_tool_exec_results_trending ON tool_execution_results(is_public, moderation_status, created_at DESC, vote_count DESC)
    WHERE is_public = TRUE AND moderation_status = 'approved';

-- GIN index for tags search
CREATE INDEX idx_tool_exec_results_tags ON tool_execution_results USING GIN(tags);

-- Full-text search index on output
CREATE INDEX idx_tool_exec_results_output_search ON tool_execution_results USING GIN(to_tsvector('english', output));

COMMENT ON TABLE tool_execution_results IS 'Stores all tool execution results for public gallery, sharing, and analytics';
COMMENT ON COLUMN tool_execution_results.share_token IS 'Unique short token for shareable URLs (e.g., /o/abc123)';
COMMENT ON COLUMN tool_execution_results.slug IS 'SEO-friendly slug derived from output content';
COMMENT ON COLUMN tool_execution_results.vote_count IS 'Cached count of votes/likes (denormalized for performance)';

-- ============================================================================
-- 2. CREATE OUTPUT VOTES TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS output_votes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    output_id UUID NOT NULL REFERENCES tool_execution_results(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,

    -- Anonymous voting support
    ip_address INET,
    fingerprint VARCHAR(255), -- Browser fingerprint for anonymous users

    -- Vote metadata
    vote_type VARCHAR(20) DEFAULT 'like' CHECK (vote_type IN ('like', 'dislike')),

    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- Constraints: One vote per user OR one vote per IP (for anonymous)
    CONSTRAINT unique_user_vote UNIQUE NULLS NOT DISTINCT (output_id, user_id),
    CONSTRAINT unique_ip_vote UNIQUE NULLS NOT DISTINCT (output_id, ip_address)
        DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX idx_output_votes_output ON output_votes(output_id);
CREATE INDEX idx_output_votes_user ON output_votes(user_id);
CREATE INDEX idx_output_votes_created ON output_votes(created_at);

COMMENT ON TABLE output_votes IS 'Tracks user votes/likes on tool outputs';
COMMENT ON COLUMN output_votes.fingerprint IS 'Browser fingerprint for tracking anonymous votes';

-- ============================================================================
-- 3. CREATE OUTPUT FAVORITES TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS output_favorites (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    output_id UUID NOT NULL REFERENCES tool_execution_results(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Organization
    collection_name VARCHAR(255),
    notes TEXT,

    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- Constraints
    CONSTRAINT unique_user_favorite UNIQUE (output_id, user_id)
);

CREATE INDEX idx_output_favorites_user ON output_favorites(user_id);
CREATE INDEX idx_output_favorites_output ON output_favorites(output_id);
CREATE INDEX idx_output_favorites_collection ON output_favorites(user_id, collection_name);

COMMENT ON TABLE output_favorites IS 'User-saved favorite outputs';

-- ============================================================================
-- 4. CREATE OUTPUT FLAGS TABLE (Moderation)
-- ============================================================================

CREATE TABLE IF NOT EXISTS output_flags (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    output_id UUID NOT NULL REFERENCES tool_execution_results(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,

    -- Flag details
    reason VARCHAR(50) NOT NULL CHECK (reason IN ('spam', 'inappropriate', 'offensive', 'copyright', 'other')),
    description TEXT,

    -- Moderation
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed', 'actioned')),
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMP,
    moderator_notes TEXT,

    -- Tracking
    ip_address INET,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_output_flags_output ON output_flags(output_id);
CREATE INDEX idx_output_flags_status ON output_flags(status) WHERE status = 'pending';

COMMENT ON TABLE output_flags IS 'User-reported inappropriate outputs for moderation';

-- ============================================================================
-- 5. ALTER EXISTING TABLES
-- ============================================================================

-- Add public gallery flag to projects
ALTER TABLE projects
ADD COLUMN IF NOT EXISTS enable_public_gallery BOOLEAN DEFAULT FALSE;

ALTER TABLE projects
ADD COLUMN IF NOT EXISTS gallery_settings JSONB DEFAULT '{
    "enabled": false,
    "auto_publish": true,
    "require_moderation": false,
    "display_attribution": true,
    "allow_sharing": true
}'::jsonb;

CREATE INDEX idx_projects_public_gallery ON projects(enable_public_gallery) WHERE enable_public_gallery = TRUE;

COMMENT ON COLUMN projects.enable_public_gallery IS 'Whether outputs from this tool appear in public gallery';
COMMENT ON COLUMN projects.gallery_settings IS 'Gallery configuration: auto_publish, moderation, attribution, sharing';

-- ============================================================================
-- 6. CREATE FUNCTIONS
-- ============================================================================

-- Function to generate unique share token
CREATE OR REPLACE FUNCTION generate_share_token() RETURNS VARCHAR(64) AS $$
DECLARE
    chars TEXT := 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    result TEXT := '';
    i INTEGER;
BEGIN
    FOR i IN 1..12 LOOP
        result := result || substr(chars, floor(random() * length(chars) + 1)::integer, 1);
    END LOOP;
    RETURN result;
END;
$$ LANGUAGE plpgsql;

-- Function to update vote count (denormalized for performance)
CREATE OR REPLACE FUNCTION update_output_vote_count() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE tool_execution_results
        SET vote_count = vote_count + 1, updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.output_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE tool_execution_results
        SET vote_count = GREATEST(vote_count - 1, 0), updated_at = CURRENT_TIMESTAMP
        WHERE id = OLD.output_id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Trigger for vote count updates
DROP TRIGGER IF EXISTS trigger_update_vote_count ON output_votes;
CREATE TRIGGER trigger_update_vote_count
    AFTER INSERT OR DELETE ON output_votes
    FOR EACH ROW EXECUTE FUNCTION update_output_vote_count();

-- Function to update favorite count
CREATE OR REPLACE FUNCTION update_output_favorite_count() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE tool_execution_results
        SET favorite_count = favorite_count + 1, updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.output_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE tool_execution_results
        SET favorite_count = GREATEST(favorite_count - 1, 0), updated_at = CURRENT_TIMESTAMP
        WHERE id = OLD.output_id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Trigger for favorite count updates
DROP TRIGGER IF EXISTS trigger_update_favorite_count ON output_favorites;
CREATE TRIGGER trigger_update_favorite_count
    AFTER INSERT OR DELETE ON output_favorites
    FOR EACH ROW EXECUTE FUNCTION update_output_favorite_count();

-- Function to update flag count
CREATE OR REPLACE FUNCTION update_output_flag_count() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE tool_execution_results
        SET flag_count = flag_count + 1, updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.output_id;

        -- Auto-hide if too many flags (threshold: 3)
        UPDATE tool_execution_results
        SET moderation_status = 'pending', is_public = FALSE
        WHERE id = NEW.output_id AND flag_count >= 3;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Trigger for flag count updates
DROP TRIGGER IF EXISTS trigger_update_flag_count ON output_flags;
CREATE TRIGGER trigger_update_flag_count
    AFTER INSERT ON output_flags
    FOR EACH ROW EXECUTE FUNCTION update_output_flag_count();

-- Function to calculate trending score
-- Algorithm: (votes * 0.5 + shares * 0.3 + views * 0.0001) / age_in_hours^1.5
CREATE OR REPLACE FUNCTION calculate_trending_score(
    p_vote_count INTEGER,
    p_share_count INTEGER,
    p_view_count INTEGER,
    p_created_at TIMESTAMP
) RETURNS DECIMAL AS $$
DECLARE
    age_hours DECIMAL;
    engagement_score DECIMAL;
    time_decay DECIMAL;
BEGIN
    -- Calculate age in hours (minimum 1 to avoid division by zero)
    age_hours := GREATEST(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - p_created_at)) / 3600, 1);

    -- Calculate engagement score (weighted)
    engagement_score := (p_vote_count * 0.5) + (p_share_count * 0.3) + (p_view_count * 0.0001);

    -- Apply time decay (higher exponent = faster decay)
    time_decay := POWER(age_hours, 1.5);

    RETURN engagement_score / time_decay;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to get trending outputs
CREATE OR REPLACE FUNCTION get_trending_outputs(
    p_limit INTEGER DEFAULT 50,
    p_hours INTEGER DEFAULT 48
) RETURNS TABLE (
    id UUID,
    trending_score DECIMAL
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        ter.id,
        calculate_trending_score(
            ter.vote_count,
            ter.share_count,
            ter.view_count,
            ter.created_at
        ) as score
    FROM tool_execution_results ter
    WHERE
        ter.is_public = TRUE
        AND ter.moderation_status = 'approved'
        AND ter.created_at > CURRENT_TIMESTAMP - (p_hours || ' hours')::INTERVAL
    ORDER BY score DESC
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to increment view count (with deduplication by IP)
CREATE OR REPLACE FUNCTION increment_view_count(
    p_output_id UUID,
    p_ip_address INET DEFAULT NULL
) RETURNS VOID AS $$
BEGIN
    UPDATE tool_execution_results
    SET
        view_count = view_count + 1,
        last_viewed_at = CURRENT_TIMESTAMP
    WHERE id = p_output_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 7. CREATE VIEWS FOR COMMON QUERIES
-- ============================================================================

-- View: Public gallery feed
CREATE OR REPLACE VIEW public_gallery_feed AS
SELECT
    ter.id,
    ter.project_id,
    ter.output,
    ter.share_token,
    ter.slug,
    ter.vote_count,
    ter.share_count,
    ter.view_count,
    ter.favorite_count,
    ter.created_at,
    ter.tokens_used,
    ter.model_used,
    p.name as tool_name,
    p.slug as tool_slug,
    p.description as tool_description,
    p.icon as tool_icon,
    u.email as creator_email,
    u.display_name as creator_name,
    calculate_trending_score(ter.vote_count, ter.share_count, ter.view_count, ter.created_at) as trending_score
FROM tool_execution_results ter
INNER JOIN projects p ON p.id = ter.project_id
LEFT JOIN users u ON u.id = ter.user_id
WHERE
    ter.is_public = TRUE
    AND ter.moderation_status = 'approved'
    AND p.enable_public_gallery = TRUE;

COMMENT ON VIEW public_gallery_feed IS 'Denormalized view of all public gallery outputs with tool and user info';

-- ============================================================================
-- 8. SEED DATA (Optional)
-- ============================================================================

-- Enable public gallery for existing demo tools (if any)
-- UPDATE projects SET enable_public_gallery = TRUE WHERE slug IN ('joke-generator', 'random-facts', 'story-writer');

-- ============================================================================
-- 9. GRANT PERMISSIONS
-- ============================================================================

-- Grant appropriate permissions (adjust based on your user roles)
-- GRANT SELECT, INSERT, UPDATE ON tool_execution_results TO promptmachine_app;
-- GRANT SELECT, INSERT, DELETE ON output_votes TO promptmachine_app;
-- GRANT SELECT, INSERT, DELETE ON output_favorites TO promptmachine_app;
-- GRANT SELECT, INSERT ON output_flags TO promptmachine_app;

-- ============================================================================
-- MIGRATION COMPLETE
-- ============================================================================

-- Verify tables were created
DO $$
BEGIN
    RAISE NOTICE 'Migration complete! Created tables:';
    RAISE NOTICE '  - tool_execution_results';
    RAISE NOTICE '  - output_votes';
    RAISE NOTICE '  - output_favorites';
    RAISE NOTICE '  - output_flags';
    RAISE NOTICE 'Updated projects table with enable_public_gallery';
    RAISE NOTICE 'Created views: public_gallery_feed';
    RAISE NOTICE 'Created functions: generate_share_token, calculate_trending_score, get_trending_outputs';
END $$;
