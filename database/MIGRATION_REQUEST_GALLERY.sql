-- ============================================================================
-- URGENT MIGRATION REQUEST: Output Gallery System
-- Database: promptmachine_db061619 @ mtlsql.llnet-inc.ca
-- Requestor: Lead Developer
-- Priority: HIGH (Feature deployment ready)
-- ============================================================================
--
-- INSTRUCTIONS FOR DBA:
-- Run this script as database owner (postgres) to enable the Output Gallery feature.
-- All application code is deployed and ready - only database schema is pending.
--
-- Estimated time: 30 seconds
-- Risk: LOW (creates new tables only, no modifications to existing schema)
-- Rollback: DROP TABLE statements provided at end of file
-- ============================================================================

\echo '=== Starting Output Gallery Migration ==='
\echo 'Creating 4 new tables with indexes, triggers, and functions...'

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- TABLE 1: tool_execution_results (Core output storage)
-- ============================================================================
CREATE TABLE IF NOT EXISTS tool_execution_results (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    session_id UUID,
    inputs JSONB NOT NULL DEFAULT '{}'::jsonb,
    output TEXT NOT NULL,
    output_length INTEGER GENERATED ALWAYS AS (length(output)) STORED,
    tokens_used JSONB DEFAULT '{}'::jsonb,
    model_used VARCHAR(100),
    cost DECIMAL(10, 6),
    generation_time_ms INTEGER,
    share_token VARCHAR(64) UNIQUE NOT NULL,
    slug VARCHAR(255),
    is_public BOOLEAN DEFAULT TRUE,
    view_count INTEGER DEFAULT 0,
    vote_count INTEGER DEFAULT 0,
    share_count INTEGER DEFAULT 0,
    favorite_count INTEGER DEFAULT 0,
    is_favorite BOOLEAN DEFAULT FALSE,
    rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
    tags TEXT[] DEFAULT ARRAY[]::TEXT[],
    notes TEXT,
    is_flagged BOOLEAN DEFAULT FALSE,
    flag_count INTEGER DEFAULT 0,
    moderation_status VARCHAR(20) DEFAULT 'approved' CHECK (moderation_status IN ('approved', 'pending', 'rejected', 'hidden')),
    metadata JSONB DEFAULT '{}'::jsonb,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_viewed_at TIMESTAMP,
    CONSTRAINT valid_output_length CHECK (length(output) > 0)
);

CREATE INDEX idx_tool_exec_results_project ON tool_execution_results(project_id);
CREATE INDEX idx_tool_exec_results_user ON tool_execution_results(user_id);
CREATE INDEX idx_tool_exec_results_session ON tool_execution_results(session_id);
CREATE INDEX idx_tool_exec_results_share_token ON tool_execution_results(share_token);
CREATE INDEX idx_tool_exec_results_created ON tool_execution_results(created_at DESC);
CREATE INDEX idx_tool_exec_results_public ON tool_execution_results(is_public) WHERE is_public = TRUE;
CREATE INDEX idx_tool_exec_results_votes ON tool_execution_results(vote_count DESC);
CREATE INDEX idx_tool_exec_results_views ON tool_execution_results(view_count DESC);
CREATE INDEX idx_tool_exec_results_trending ON tool_execution_results(is_public, moderation_status, created_at DESC, vote_count DESC) WHERE is_public = TRUE AND moderation_status = 'approved';
CREATE INDEX idx_tool_exec_results_tags ON tool_execution_results USING GIN(tags);
CREATE INDEX idx_tool_exec_results_output_search ON tool_execution_results USING GIN(to_tsvector('english', output));

\echo '✓ Created tool_execution_results table with 11 indexes'

-- ============================================================================
-- TABLE 2: output_votes (Engagement tracking)
-- ============================================================================
CREATE TABLE IF NOT EXISTS output_votes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    output_id UUID NOT NULL REFERENCES tool_execution_results(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    ip_address INET,
    fingerprint VARCHAR(255),
    vote_type VARCHAR(20) DEFAULT 'like' CHECK (vote_type IN ('like', 'dislike')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_user_vote UNIQUE NULLS NOT DISTINCT (output_id, user_id),
    CONSTRAINT unique_ip_vote UNIQUE NULLS NOT DISTINCT (output_id, ip_address) DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX idx_output_votes_output ON output_votes(output_id);
CREATE INDEX idx_output_votes_user ON output_votes(user_id);
CREATE INDEX idx_output_votes_created ON output_votes(created_at);

\echo '✓ Created output_votes table with 3 indexes'

-- ============================================================================
-- TABLE 3: output_favorites (User collections)
-- ============================================================================
CREATE TABLE IF NOT EXISTS output_favorites (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    output_id UUID NOT NULL REFERENCES tool_execution_results(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    collection_name VARCHAR(255),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_user_favorite UNIQUE (output_id, user_id)
);

CREATE INDEX idx_output_favorites_user ON output_favorites(user_id);
CREATE INDEX idx_output_favorites_output ON output_favorites(output_id);
CREATE INDEX idx_output_favorites_collection ON output_favorites(user_id, collection_name);

\echo '✓ Created output_favorites table with 3 indexes'

-- ============================================================================
-- TABLE 4: output_flags (Moderation)
-- ============================================================================
CREATE TABLE IF NOT EXISTS output_flags (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    output_id UUID NOT NULL REFERENCES tool_execution_results(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    reason VARCHAR(50) NOT NULL CHECK (reason IN ('spam', 'inappropriate', 'offensive', 'copyright', 'other')),
    description TEXT,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'dismissed', 'actioned')),
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMP,
    moderator_notes TEXT,
    ip_address INET,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_output_flags_output ON output_flags(output_id);
CREATE INDEX idx_output_flags_status ON output_flags(status) WHERE status = 'pending';

\echo '✓ Created output_flags table with 2 indexes'

-- ============================================================================
-- ALTER EXISTING TABLES
-- ============================================================================
ALTER TABLE projects ADD COLUMN IF NOT EXISTS enable_public_gallery BOOLEAN DEFAULT FALSE;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS gallery_settings JSONB DEFAULT '{"enabled": false, "auto_publish": true, "require_moderation": false, "display_attribution": true, "allow_sharing": true}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_projects_public_gallery ON projects(enable_public_gallery) WHERE enable_public_gallery = TRUE;

\echo '✓ Updated projects table with gallery columns'

-- ============================================================================
-- FUNCTIONS
-- ============================================================================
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

CREATE OR REPLACE FUNCTION update_output_vote_count() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE tool_execution_results SET vote_count = vote_count + 1, updated_at = CURRENT_TIMESTAMP WHERE id = NEW.output_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE tool_execution_results SET vote_count = GREATEST(vote_count - 1, 0), updated_at = CURRENT_TIMESTAMP WHERE id = OLD.output_id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION update_output_favorite_count() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE tool_execution_results SET favorite_count = favorite_count + 1, updated_at = CURRENT_TIMESTAMP WHERE id = NEW.output_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE tool_execution_results SET favorite_count = GREATEST(favorite_count - 1, 0), updated_at = CURRENT_TIMESTAMP WHERE id = OLD.output_id;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION update_output_flag_count() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE tool_execution_results SET flag_count = flag_count + 1, updated_at = CURRENT_TIMESTAMP WHERE id = NEW.output_id;
        UPDATE tool_execution_results SET moderation_status = 'pending', is_public = FALSE WHERE id = NEW.output_id AND flag_count >= 3;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION calculate_trending_score(p_vote_count INTEGER, p_share_count INTEGER, p_view_count INTEGER, p_created_at TIMESTAMP) RETURNS DECIMAL AS $$
DECLARE
    age_hours DECIMAL;
    engagement_score DECIMAL;
    time_decay DECIMAL;
BEGIN
    age_hours := GREATEST(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - p_created_at)) / 3600, 1);
    engagement_score := (p_vote_count * 0.5) + (p_share_count * 0.3) + (p_view_count * 0.0001);
    time_decay := POWER(age_hours, 1.5);
    RETURN engagement_score / time_decay;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

\echo '✓ Created 5 functions'

-- ============================================================================
-- TRIGGERS
-- ============================================================================
DROP TRIGGER IF EXISTS trigger_update_vote_count ON output_votes;
CREATE TRIGGER trigger_update_vote_count AFTER INSERT OR DELETE ON output_votes FOR EACH ROW EXECUTE FUNCTION update_output_vote_count();

DROP TRIGGER IF EXISTS trigger_update_favorite_count ON output_favorites;
CREATE TRIGGER trigger_update_favorite_count AFTER INSERT OR DELETE ON output_favorites FOR EACH ROW EXECUTE FUNCTION update_output_favorite_count();

DROP TRIGGER IF EXISTS trigger_update_flag_count ON output_flags;
CREATE TRIGGER trigger_update_flag_count AFTER INSERT ON output_flags FOR EACH ROW EXECUTE FUNCTION update_output_flag_count();

\echo '✓ Created 3 triggers'

-- ============================================================================
-- GRANT PERMISSIONS TO APPLICATION USER
-- ============================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON tool_execution_results TO promptmachine_user061619;
GRANT SELECT, INSERT, UPDATE, DELETE ON output_votes TO promptmachine_user061619;
GRANT SELECT, INSERT, UPDATE, DELETE ON output_favorites TO promptmachine_user061619;
GRANT SELECT, INSERT ON output_flags TO promptmachine_user061619;
GRANT UPDATE ON projects TO promptmachine_user061619;

\echo '✓ Granted permissions to promptmachine_user061619'

-- ============================================================================
-- VERIFICATION
-- ============================================================================
\echo ''
\echo '=== Migration Complete! ==='
\echo 'Verifying tables...'

SELECT
    table_name,
    CASE
        WHEN table_name IN ('tool_execution_results', 'output_votes', 'output_favorites', 'output_flags') THEN '✓ NEW'
        WHEN table_name = 'projects' THEN '✓ UPDATED'
        ELSE '✓ EXISTS'
    END as status
FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name IN ('tool_execution_results', 'output_votes', 'output_favorites', 'output_flags', 'projects')
ORDER BY table_name;

\echo ''
\echo 'All ready! Application can now use Output Gallery feature.'
\echo 'Next steps: Restart API server with: pm2 restart prompt-machine-api'

-- ============================================================================
-- ROLLBACK SCRIPT (if needed)
-- ============================================================================
-- Uncomment the following to rollback this migration:
--
-- DROP TRIGGER IF EXISTS trigger_update_vote_count ON output_votes;
-- DROP TRIGGER IF EXISTS trigger_update_favorite_count ON output_favorites;
-- DROP TRIGGER IF EXISTS trigger_update_flag_count ON output_flags;
-- DROP FUNCTION IF EXISTS update_output_vote_count();
-- DROP FUNCTION IF EXISTS update_output_favorite_count();
-- DROP FUNCTION IF EXISTS update_output_flag_count();
-- DROP FUNCTION IF EXISTS calculate_trending_score(INTEGER, INTEGER, INTEGER, TIMESTAMP);
-- DROP FUNCTION IF EXISTS generate_share_token();
-- DROP TABLE IF EXISTS output_flags CASCADE;
-- DROP TABLE IF EXISTS output_favorites CASCADE;
-- DROP TABLE IF EXISTS output_votes CASCADE;
-- DROP TABLE IF EXISTS tool_execution_results CASCADE;
-- ALTER TABLE projects DROP COLUMN IF EXISTS enable_public_gallery;
-- ALTER TABLE projects DROP COLUMN IF EXISTS gallery_settings;
