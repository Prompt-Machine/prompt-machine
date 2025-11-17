-- ============================================================================
-- TOOL FREEMIUM FEATURES SYSTEM
-- Enables per-tool feature flags and usage limits for Flow 1 monetization
-- ============================================================================

-- ============================================================================
-- TOOL FEATURE FLAGS TABLE
-- Defines which features are available for different user tiers per tool
-- ============================================================================

CREATE TABLE IF NOT EXISTS tool_feature_flags (
    id SERIAL PRIMARY KEY,
    tool_id UUID NOT NULL,
    module_type VARCHAR(50) NOT NULL, -- 'instavibe' or 'pe2'
    feature_key VARCHAR(100) NOT NULL, -- e.g., 'word_limit', 'advanced_mode', 'export_pdf'
    feature_name VARCHAR(200) NOT NULL,
    feature_description TEXT,

    -- Free tier configuration
    free_enabled BOOLEAN DEFAULT false,
    free_value JSONB, -- For numeric limits: {"limit": 500}, for boolean: {"enabled": true}

    -- Authenticated (logged in) tier configuration
    authenticated_enabled BOOLEAN DEFAULT true,
    authenticated_value JSONB, -- {"limit": 1000}

    -- Pro tier configuration
    pro_enabled BOOLEAN DEFAULT true,
    pro_value JSONB, -- {"limit": 5000}

    -- Enterprise tier configuration
    enterprise_enabled BOOLEAN DEFAULT true,
    enterprise_value JSONB, -- {"limit": -1} (-1 = unlimited)

    -- Feature metadata
    is_active BOOLEAN DEFAULT true,
    requires_payment BOOLEAN DEFAULT false, -- True if feature requires payment (not just login)
    upgrade_message TEXT, -- Message shown to users who don't have access
    upgrade_cta VARCHAR(200), -- Call-to-action text (e.g., "Upgrade to Pro")

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(tool_id, feature_key)
);

CREATE INDEX idx_tool_feature_flags_tool ON tool_feature_flags(tool_id);
CREATE INDEX idx_tool_feature_flags_module ON tool_feature_flags(module_type);
CREATE INDEX idx_tool_feature_flags_active ON tool_feature_flags(is_active);

COMMENT ON TABLE tool_feature_flags IS 'Defines feature availability and limits for different user tiers per tool';
COMMENT ON COLUMN tool_feature_flags.free_value IS 'JSONB value for free tier - can store limits, booleans, or complex config';
COMMENT ON COLUMN tool_feature_flags.requires_payment IS 'If true, requires paid subscription; if false, login is sufficient';

-- ============================================================================
-- TOOL USAGE LIMITS TABLE
-- Defines usage limits (daily, monthly, lifetime) per tool and user tier
-- ============================================================================

CREATE TABLE IF NOT EXISTS tool_usage_limits (
    id SERIAL PRIMARY KEY,
    tool_id UUID NOT NULL,
    module_type VARCHAR(50) NOT NULL,
    limit_key VARCHAR(100) NOT NULL, -- e.g., 'daily_uses', 'monthly_generations', 'total_words'
    limit_name VARCHAR(200) NOT NULL,
    limit_description TEXT,

    -- Limit type and period
    limit_type VARCHAR(50) NOT NULL, -- 'count', 'tokens', 'words', 'api_calls', 'storage_mb'
    period VARCHAR(50) NOT NULL, -- 'daily', 'monthly', 'lifetime', 'per_session'

    -- Free tier limits
    free_limit INTEGER, -- NULL = no access, -1 = unlimited, positive number = limit
    free_enabled BOOLEAN DEFAULT false,

    -- Authenticated tier limits
    authenticated_limit INTEGER,
    authenticated_enabled BOOLEAN DEFAULT true,

    -- Pro tier limits
    pro_limit INTEGER,
    pro_enabled BOOLEAN DEFAULT true,

    -- Enterprise tier limits
    enterprise_limit INTEGER, -- Usually -1 (unlimited)
    enterprise_enabled BOOLEAN DEFAULT true,

    -- Enforcement settings
    is_active BOOLEAN DEFAULT true,
    enforce_limit BOOLEAN DEFAULT true, -- If false, limit is advisory only
    grace_percentage INTEGER DEFAULT 0, -- Allow X% over limit before hard block

    -- User messaging
    limit_reached_message TEXT,
    upgrade_message TEXT,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(tool_id, limit_key)
);

CREATE INDEX idx_tool_usage_limits_tool ON tool_usage_limits(tool_id);
CREATE INDEX idx_tool_usage_limits_module ON tool_usage_limits(module_type);
CREATE INDEX idx_tool_usage_limits_active ON tool_usage_limits(is_active);

COMMENT ON TABLE tool_usage_limits IS 'Defines usage limits per tool for different user tiers with flexible time periods';
COMMENT ON COLUMN tool_usage_limits.grace_percentage IS 'Allow users to exceed limit by X% before hard blocking (e.g., 10 = 10% grace)';

-- ============================================================================
-- TOOL FEATURE USAGE TRACKING TABLE
-- Tracks actual usage against limits for enforcement
-- ============================================================================

CREATE TABLE IF NOT EXISTS tool_feature_usage (
    id BIGSERIAL PRIMARY KEY,
    tool_id UUID NOT NULL,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    session_id VARCHAR(255), -- For anonymous users
    limit_key VARCHAR(100) NOT NULL, -- References tool_usage_limits.limit_key

    -- Usage data
    usage_count INTEGER DEFAULT 1,
    usage_value NUMERIC(10, 2), -- For token counts, word counts, MB used, etc.
    metadata JSONB, -- Additional tracking data

    -- Time tracking
    period VARCHAR(50) NOT NULL, -- 'daily', 'monthly', 'lifetime', 'session'
    period_start TIMESTAMP NOT NULL,
    period_end TIMESTAMP,

    -- Request metadata
    ip_address INET,
    user_agent TEXT,
    referer TEXT,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_tool_feature_usage_tool_user ON tool_feature_usage(tool_id, user_id);
CREATE INDEX idx_tool_feature_usage_tool_session ON tool_feature_usage(tool_id, session_id);
CREATE INDEX idx_tool_feature_usage_limit_key ON tool_feature_usage(limit_key);
CREATE INDEX idx_tool_feature_usage_period ON tool_feature_usage(period, period_start, period_end);
CREATE INDEX idx_tool_feature_usage_created ON tool_feature_usage(created_at);

COMMENT ON TABLE tool_feature_usage IS 'Tracks actual usage of tool features for limit enforcement and analytics';
COMMENT ON COLUMN tool_feature_usage.period_start IS 'Start of the tracking period (e.g., beginning of day/month)';
COMMENT ON COLUMN tool_feature_usage.period_end IS 'End of tracking period, NULL for current period';

-- ============================================================================
-- TOOL CONVERSION EVENTS TABLE
-- Tracks when users hit limits and are shown upgrade prompts
-- ============================================================================

CREATE TABLE IF NOT EXISTS tool_conversion_events (
    id BIGSERIAL PRIMARY KEY,
    tool_id UUID NOT NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    session_id VARCHAR(255),

    -- Event details
    event_type VARCHAR(50) NOT NULL, -- 'limit_reached', 'upgrade_prompt_shown', 'upgrade_clicked', 'upgraded'
    trigger_feature VARCHAR(100), -- Which feature triggered the event
    trigger_limit_key VARCHAR(100), -- Which limit was hit
    current_tier VARCHAR(50), -- 'free', 'authenticated', 'pro', 'enterprise'
    target_tier VARCHAR(50), -- Tier being promoted

    -- Conversion funnel tracking
    prompt_shown BOOLEAN DEFAULT false,
    prompt_clicked BOOLEAN DEFAULT false,
    conversion_completed BOOLEAN DEFAULT false,
    conversion_value NUMERIC(10, 2), -- Value of conversion (e.g., subscription price)

    -- Metadata
    metadata JSONB,
    ip_address INET,
    user_agent TEXT,
    referer TEXT,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_tool_conversion_tool ON tool_conversion_events(tool_id);
CREATE INDEX idx_tool_conversion_user ON tool_conversion_events(user_id);
CREATE INDEX idx_tool_conversion_session ON tool_conversion_events(session_id);
CREATE INDEX idx_tool_conversion_event_type ON tool_conversion_events(event_type);
CREATE INDEX idx_tool_conversion_created ON tool_conversion_events(created_at);

COMMENT ON TABLE tool_conversion_events IS 'Tracks conversion funnel from limit hits to upgrades for optimization';

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Function to get current usage for a user/tool/limit
CREATE OR REPLACE FUNCTION get_current_usage(
    p_tool_id UUID,
    p_user_id UUID,
    p_session_id VARCHAR,
    p_limit_key VARCHAR,
    p_period VARCHAR
) RETURNS NUMERIC AS $$
DECLARE
    v_period_start TIMESTAMP;
    v_usage NUMERIC;
BEGIN
    -- Calculate period start based on period type
    v_period_start := CASE p_period
        WHEN 'daily' THEN DATE_TRUNC('day', NOW())
        WHEN 'monthly' THEN DATE_TRUNC('month', NOW())
        WHEN 'lifetime' THEN '1970-01-01'::TIMESTAMP
        ELSE NOW() -- session
    END;

    -- Get usage, prioritizing user_id over session_id
    IF p_user_id IS NOT NULL THEN
        SELECT COALESCE(SUM(usage_value), 0) INTO v_usage
        FROM tool_feature_usage
        WHERE tool_id = p_tool_id
          AND user_id = p_user_id
          AND limit_key = p_limit_key
          AND period = p_period
          AND period_start >= v_period_start
          AND (period_end IS NULL OR period_end > NOW());
    ELSIF p_session_id IS NOT NULL THEN
        SELECT COALESCE(SUM(usage_value), 0) INTO v_usage
        FROM tool_feature_usage
        WHERE tool_id = p_tool_id
          AND session_id = p_session_id
          AND limit_key = p_limit_key
          AND period = p_period
          AND period_start >= v_period_start
          AND (period_end IS NULL OR period_end > NOW());
    ELSE
        v_usage := 0;
    END IF;

    RETURN v_usage;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION get_current_usage IS 'Returns current usage for a user/session against a specific limit';

-- Function to check if usage exceeds limit
CREATE OR REPLACE FUNCTION check_usage_limit(
    p_tool_id UUID,
    p_user_id UUID,
    p_session_id VARCHAR,
    p_limit_key VARCHAR,
    p_user_tier VARCHAR,
    p_requested_amount NUMERIC DEFAULT 1
) RETURNS JSONB AS $$
DECLARE
    v_limit_config RECORD;
    v_current_usage NUMERIC;
    v_limit INTEGER;
    v_grace_limit NUMERIC;
    v_result JSONB;
BEGIN
    -- Get limit configuration
    SELECT * INTO v_limit_config
    FROM tool_usage_limits
    WHERE tool_id = p_tool_id
      AND limit_key = p_limit_key
      AND is_active = true;

    IF NOT FOUND THEN
        -- No limit configured = unlimited
        RETURN jsonb_build_object(
            'allowed', true,
            'unlimited', true,
            'current_usage', 0,
            'limit', -1
        );
    END IF;

    -- Get limit based on user tier
    v_limit := CASE p_user_tier
        WHEN 'free' THEN v_limit_config.free_limit
        WHEN 'authenticated' THEN v_limit_config.authenticated_limit
        WHEN 'pro' THEN v_limit_config.pro_limit
        WHEN 'enterprise' THEN v_limit_config.enterprise_limit
        ELSE v_limit_config.free_limit
    END;

    -- -1 = unlimited
    IF v_limit = -1 THEN
        RETURN jsonb_build_object(
            'allowed', true,
            'unlimited', true,
            'current_usage', 0,
            'limit', -1
        );
    END IF;

    -- NULL = no access
    IF v_limit IS NULL THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'reason', 'no_access',
            'current_usage', 0,
            'limit', 0,
            'upgrade_message', v_limit_config.upgrade_message
        );
    END IF;

    -- Get current usage
    v_current_usage := get_current_usage(
        p_tool_id,
        p_user_id,
        p_session_id,
        p_limit_key,
        v_limit_config.period
    );

    -- Calculate grace limit
    v_grace_limit := v_limit * (1 + (v_limit_config.grace_percentage::NUMERIC / 100));

    -- Check if new usage would exceed limit
    IF (v_current_usage + p_requested_amount) <= v_grace_limit THEN
        RETURN jsonb_build_object(
            'allowed', true,
            'current_usage', v_current_usage,
            'limit', v_limit,
            'grace_limit', v_grace_limit,
            'remaining', v_limit - v_current_usage,
            'period', v_limit_config.period
        );
    ELSE
        RETURN jsonb_build_object(
            'allowed', false,
            'reason', 'limit_exceeded',
            'current_usage', v_current_usage,
            'limit', v_limit,
            'grace_limit', v_grace_limit,
            'period', v_limit_config.period,
            'limit_reached_message', v_limit_config.limit_reached_message,
            'upgrade_message', v_limit_config.upgrade_message
        );
    END IF;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION check_usage_limit IS 'Checks if a user has exceeded their usage limit for a specific feature';

-- ============================================================================
-- SAMPLE DATA FOR TESTING
-- ============================================================================

-- Example: Word limit for a story generator tool
-- INSERT INTO tool_feature_flags (
--     tool_id, module_type, feature_key, feature_name, feature_description,
--     free_enabled, free_value,
--     authenticated_enabled, authenticated_value,
--     pro_enabled, pro_value,
--     enterprise_enabled, enterprise_value,
--     requires_payment, upgrade_message, upgrade_cta
-- ) VALUES (
--     'your-tool-uuid', 'instavibe', 'word_limit', 'Maximum Story Length',
--     'Maximum number of words that can be generated in a single story',
--     true, '{"limit": 500}'::jsonb,
--     true, '{"limit": 2000}'::jsonb,
--     true, '{"limit": 10000}'::jsonb,
--     true, '{"limit": -1}'::jsonb,
--     true,
--     'You''ve reached the free tier limit of 500 words. Upgrade to Pro for up to 10,000 words per story!',
--     'Upgrade to Pro'
-- );

COMMIT;
