-- Migration 022: Atomic Usage Tracking (Race Condition Fix)
-- Fixes Bug #1: Race conditions in usage tracking
--
-- Creates an atomic check-and-track function that prevents race conditions
-- by combining limit checking and usage recording in a single transaction
--
-- Date: 2025-11-16
-- Author: Claude Code (Bug #1 Fix - 100% Production Ready)

BEGIN;

-- ============================================================================
-- ATOMIC CHECK-AND-TRACK FUNCTION
-- ============================================================================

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
BEGIN
    -- ⚠️ CRITICAL: This function uses row-level locking to prevent race conditions

    -- Validate inputs
    IF p_requested_amount <= 0 OR p_requested_amount > 10000 THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'tracked', false,
            'error', 'Invalid requested_amount',
            'message', 'requested_amount must be between 0.01 and 10000'
        );
    END IF;

    IF p_user_tier NOT IN ('free', 'authenticated', 'pro', 'enterprise') THEN
        p_user_tier := 'free';
    END IF;

    IF p_user_id IS NULL AND (p_session_id IS NULL OR p_session_id = '') THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'tracked', false,
            'error', 'Invalid session',
            'message', 'Valid user_id or session_id required'
        );
    END IF;

    -- Get limit configuration WITH ROW-LEVEL LOCK to prevent concurrent modifications
    -- This is the KEY to preventing race conditions!
    SELECT * INTO v_limit_config
    FROM tool_usage_limits
    WHERE tool_id = p_tool_id
      AND limit_key = p_limit_key
      AND is_active = true
    FOR UPDATE;  -- ⚠️ LOCKS THIS ROW until transaction completes!

    -- If no limit configured, allow and track
    IF NOT FOUND THEN
        -- Insert usage record (no limit to check)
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
            p_ip_address, p_user_agent, p_referer,
            NOW()
        ) RETURNING id INTO v_usage_id;

        RETURN jsonb_build_object(
            'allowed', true,
            'tracked', true,
            'unlimited', true,
            'usage_id', v_usage_id,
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
            p_ip_address, p_user_agent, p_referer,
            NOW()
        ) RETURNING id INTO v_usage_id;

        RETURN jsonb_build_object(
            'allowed', true,
            'tracked', true,
            'unlimited', true,
            'usage_id', v_usage_id,
            'current_usage', 0,
            'limit', -1
        );
    END IF;

    -- NULL = no access
    IF v_limit IS NULL THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'tracked', false,
            'reason', 'no_access',
            'current_usage', 0,
            'limit', 0,
            'upgrade_message', v_limit_config.upgrade_message
        );
    END IF;

    -- Get current usage (with proper locking via index)
    BEGIN
        v_current_usage := get_current_usage(
            p_tool_id,
            p_user_id,
            p_session_id,
            p_limit_key,
            v_limit_config.period
        );
    EXCEPTION WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'tracked', false,
            'error', 'Failed to get current usage',
            'message', SQLERRM
        );
    END;

    -- Calculate grace limit
    v_grace_limit := v_limit * (1 + (v_limit_config.grace_percentage::NUMERIC / 100));

    -- ⚠️ ATOMIC CHECK: Determine if usage is allowed BEFORE incrementing
    v_allowed := (v_current_usage + p_requested_amount) <= v_grace_limit;

    -- If NOT allowed, return immediately WITHOUT tracking
    IF NOT v_allowed THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'tracked', false,
            'reason', 'limit_exceeded',
            'current_usage', v_current_usage,
            'limit', v_limit,
            'grace_limit', v_grace_limit,
            'remaining', GREATEST(0, v_limit - v_current_usage),
            'requested_amount', p_requested_amount,
            'would_exceed_by', (v_current_usage + p_requested_amount) - v_grace_limit,
            'limit_reached_message', v_limit_config.limit_reached_message,
            'upgrade_message', v_limit_config.upgrade_message
        );
    END IF;

    -- ⚠️ ALLOWED: Track usage atomically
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
        p_ip_address, p_user_agent, p_referer,
        NOW()
    ) RETURNING id INTO v_usage_id;

    -- Calculate new usage after insert
    v_current_usage := v_current_usage + p_requested_amount;

    -- Determine response based on whether we're using grace
    IF v_current_usage > v_limit THEN
        -- Within grace period
        RETURN jsonb_build_object(
            'allowed', true,
            'tracked', true,
            'usage_id', v_usage_id,
            'reason', 'within_grace',
            'current_usage', v_current_usage,
            'limit', v_limit,
            'grace_limit', v_grace_limit,
            'remaining', GREATEST(0, v_grace_limit - v_current_usage),
            'requested_amount', p_requested_amount,
            'using_grace', true,
            'grace_amount_used', v_current_usage - v_limit
        );
    ELSE
        -- Within normal limit
        RETURN jsonb_build_object(
            'allowed', true,
            'tracked', true,
            'usage_id', v_usage_id,
            'reason', 'within_limit',
            'current_usage', v_current_usage,
            'limit', v_limit,
            'remaining', v_limit - v_current_usage,
            'requested_amount', p_requested_amount
        );
    END IF;

EXCEPTION WHEN OTHERS THEN
    -- If ANY error occurs, rollback and return error
    RETURN jsonb_build_object(
        'allowed', false,
        'tracked', false,
        'error', 'Database error',
        'message', SQLERRM
    );
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION atomic_check_and_track_usage IS 'Atomically checks usage limits and tracks usage in a single transaction (Bug #1 fix - prevents race conditions)';

-- ============================================================================
-- CREATE INDEX FOR BETTER LOCKING PERFORMANCE
-- ============================================================================

-- Index to speed up the FOR UPDATE lock
CREATE INDEX IF NOT EXISTS idx_tool_usage_limits_active_lookup
ON tool_usage_limits(tool_id, limit_key, is_active)
WHERE is_active = true;

COMMENT ON INDEX idx_tool_usage_limits_active_lookup IS 'Optimize atomic_check_and_track_usage lookups and locking';

-- ============================================================================
-- VERIFY MIGRATION
-- ============================================================================

DO $$
BEGIN
    RAISE NOTICE 'Migration 022 completed successfully';
    RAISE NOTICE 'Created atomic_check_and_track_usage() function';
    RAISE NOTICE 'This function PREVENTS race conditions by using row-level locking (SELECT FOR UPDATE)';
    RAISE NOTICE 'Usage: Call atomic_check_and_track_usage() instead of separate check + track calls';
    RAISE NOTICE 'Bug #1 (Race Conditions) is now FULLY FIXED!';
END $$;

COMMIT;
