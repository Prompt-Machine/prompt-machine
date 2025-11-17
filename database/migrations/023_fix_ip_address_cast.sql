-- Migration 023: Fix IP Address Type Casting
-- Fixes the atomic_check_and_track_usage function to properly cast IP addresses
--
-- Date: 2025-11-16
-- Author: Claude Code (Quick Fix)

BEGIN;

-- Update the atomic function to cast ip_address to INET type
CREATE OR REPLACE FUNCTION atomic_check_and_track_usage(
    p_tool_id UUID,
    p_user_id UUID,
    p_session_id VARCHAR,
    p_limit_key VARCHAR,
    p_user_tier VARCHAR,
    p_requested_amount NUMERIC DEFAULT 1,
    p_usage_count INTEGER DEFAULT 1,
    p_metadata JSONB DEFAULT '{}'::jsonb,
    p_ip_address VARCHAR DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL,
    p_referer TEXT DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
    v_limit_config RECORD;
    v_current_usage NUMERIC;
    v_limit INTEGER;
    v_grace_limit NUMERIC;
    v_period_start TIMESTAMP;
    v_allowed BOOLEAN;
    v_usage_id BIGINT;
    v_ip_inet INET;
BEGIN
    -- Cast IP address to INET type (handles NULL gracefully)
    BEGIN
        v_ip_inet := p_ip_address::INET;
    EXCEPTION WHEN OTHERS THEN
        v_ip_inet := NULL;  -- Invalid IP = NULL
    END;

    -- Validate inputs
    IF p_requested_amount <= 0 OR p_requested_amount > 10000 THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'tracked', false,
            'error', 'Invalid requested_amount'
        );
    END IF;

    IF p_user_tier NOT IN ('free', 'authenticated', 'pro', 'enterprise') THEN
        p_user_tier := 'free';
    END IF;

    IF p_user_id IS NULL AND (p_session_id IS NULL OR p_session_id = '') THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'tracked', false,
            'error', 'Invalid session'
        );
    END IF;

    -- Get limit configuration WITH ROW-LEVEL LOCK
    SELECT * INTO v_limit_config
    FROM tool_usage_limits
    WHERE tool_id = p_tool_id
      AND limit_key = p_limit_key
      AND is_active = true
    FOR UPDATE;

    -- If no limit configured, allow and track
    IF NOT FOUND THEN
        v_period_start := NOW();

        INSERT INTO tool_feature_usage (
            tool_id, user_id, session_id, limit_key,
            usage_count, usage_value, metadata,
            period, period_start,
            ip_address, user_agent, referer,
            created_at
        ) VALUES (
            p_tool_id, p_user_id, p_session_id, p_limit_key,
            p_usage_count, p_requested_amount, p_metadata,
            'lifetime', v_period_start,
            v_ip_inet, p_user_agent, p_referer,
            NOW()
        ) RETURNING id INTO v_usage_id;

        RETURN jsonb_build_object(
            'allowed', true,
            'tracked', true,
            'unlimited', true,
            'usage_id', v_usage_id
        );
    END IF;

    -- Get limit based on tier
    v_limit := CASE p_user_tier
        WHEN 'free' THEN v_limit_config.free_limit
        WHEN 'authenticated' THEN v_limit_config.authenticated_limit
        WHEN 'pro' THEN v_limit_config.pro_limit
        WHEN 'enterprise' THEN v_limit_config.enterprise_limit
        ELSE v_limit_config.free_limit
    END;

    -- -1 = unlimited
    IF v_limit = -1 THEN
        v_period_start := CASE v_limit_config.period
            WHEN 'daily' THEN DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC')
            WHEN 'monthly' THEN DATE_TRUNC('month', NOW() AT TIME ZONE 'UTC')
            WHEN 'lifetime' THEN TIMESTAMP '1970-01-01 00:00:00 UTC'
            ELSE NOW() AT TIME ZONE 'UTC'
        END;

        INSERT INTO tool_feature_usage (
            tool_id, user_id, session_id, limit_key,
            usage_count, usage_value, metadata,
            period, period_start,
            ip_address, user_agent, referer,
            created_at
        ) VALUES (
            p_tool_id, p_user_id, p_session_id, p_limit_key,
            p_usage_count, p_requested_amount, p_metadata,
            v_limit_config.period, v_period_start,
            v_ip_inet, p_user_agent, p_referer,
            NOW()
        ) RETURNING id INTO v_usage_id;

        RETURN jsonb_build_object(
            'allowed', true,
            'tracked', true,
            'unlimited', true,
            'usage_id', v_usage_id
        );
    END IF;

    -- NULL = no access
    IF v_limit IS NULL THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'tracked', false,
            'reason', 'no_access'
        );
    END IF;

    -- Get current usage
    BEGIN
        v_current_usage := get_current_usage(
            p_tool_id, p_user_id, p_session_id,
            p_limit_key, v_limit_config.period
        );
    EXCEPTION WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'tracked', false,
            'error', 'Failed to get usage'
        );
    END;

    -- Calculate grace limit
    v_grace_limit := v_limit * (1 + (v_limit_config.grace_percentage::NUMERIC / 100));

    -- Check if allowed
    v_allowed := (v_current_usage + p_requested_amount) <= v_grace_limit;

    -- If NOT allowed, return without tracking
    IF NOT v_allowed THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'tracked', false,
            'reason', 'limit_exceeded',
            'current_usage', v_current_usage,
            'limit', v_limit,
            'remaining', GREATEST(0, v_limit - v_current_usage)
        );
    END IF;

    -- ALLOWED: Track usage
    v_period_start := CASE v_limit_config.period
        WHEN 'daily' THEN DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC')
        WHEN 'monthly' THEN DATE_TRUNC('month', NOW() AT TIME ZONE 'UTC')
        WHEN 'lifetime' THEN TIMESTAMP '1970-01-01 00:00:00 UTC'
        ELSE NOW() AT TIME ZONE 'UTC'
    END;

    INSERT INTO tool_feature_usage (
        tool_id, user_id, session_id, limit_key,
        usage_count, usage_value, metadata,
        period, period_start,
        ip_address, user_agent, referer,
        created_at
    ) VALUES (
        p_tool_id, p_user_id, p_session_id, p_limit_key,
        p_usage_count, p_requested_amount, p_metadata,
        v_limit_config.period, v_period_start,
        v_ip_inet, p_user_agent, p_referer,
        NOW()
    ) RETURNING id INTO v_usage_id;

    v_current_usage := v_current_usage + p_requested_amount;

    -- Return result
    IF v_current_usage > v_limit THEN
        RETURN jsonb_build_object(
            'allowed', true,
            'tracked', true,
            'usage_id', v_usage_id,
            'reason', 'within_grace',
            'current_usage', v_current_usage,
            'limit', v_limit,
            'using_grace', true
        );
    ELSE
        RETURN jsonb_build_object(
            'allowed', true,
            'tracked', true,
            'usage_id', v_usage_id,
            'reason', 'within_limit',
            'current_usage', v_current_usage,
            'limit', v_limit,
            'remaining', v_limit - v_current_usage
        );
    END IF;

EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object(
        'allowed', false,
        'tracked', false,
        'error', 'Database error',
        'message', SQLERRM
    );
END;
$$ LANGUAGE plpgsql;

COMMIT;

DO $$
BEGIN
    RAISE NOTICE 'Migration 023 completed - IP address casting fixed';
END $$;
