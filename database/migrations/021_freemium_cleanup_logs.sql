-- ================================================================
-- Migration: Freemium Cleanup Logs Table
-- Description: Table to track automated cleanup job runs
-- Version: 1.0.0
-- Date: 2025-11-17
-- ================================================================

-- Create cleanup logs table
CREATE TABLE IF NOT EXISTS freemium_cleanup_logs (
    id SERIAL PRIMARY KEY,
    started_at TIMESTAMP NOT NULL,
    completed_at TIMESTAMP,
    duration_ms INTEGER,
    daily_usage_deleted INTEGER DEFAULT 0,
    monthly_usage_deleted INTEGER DEFAULT 0,
    session_usage_deleted INTEGER DEFAULT 0,
    conversion_events_deleted INTEGER DEFAULT 0,
    advertising_analytics_deleted INTEGER DEFAULT 0,
    total_deleted INTEGER DEFAULT 0,
    success BOOLEAN DEFAULT true,
    errors JSONB,
    archive_mode BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Add index for faster queries
CREATE INDEX IF NOT EXISTS idx_cleanup_logs_started ON freemium_cleanup_logs(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_cleanup_logs_success ON freemium_cleanup_logs(success);

-- Add comment
COMMENT ON TABLE freemium_cleanup_logs IS 'Tracks automated freemium database cleanup job executions';

-- Sample data (for testing)
INSERT INTO freemium_cleanup_logs (
    started_at,
    completed_at,
    duration_ms,
    daily_usage_deleted,
    monthly_usage_deleted,
    session_usage_deleted,
    conversion_events_deleted,
    advertising_analytics_deleted,
    total_deleted,
    success,
    archive_mode
) VALUES (
    NOW() - INTERVAL '1 day',
    NOW() - INTERVAL '1 day' + INTERVAL '5 seconds',
    5000,
    0,
    0,
    0,
    0,
    0,
    0,
    true,
    false
);
