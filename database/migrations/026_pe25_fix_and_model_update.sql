-- =====================================================
-- PE25 FIX: Add missing columns and update AI models
-- Version: 2.5.1
-- Date: 2025-12-12
-- =====================================================

-- Add missing columns to pe25_deployments table
-- These columns were in the schema but not applied to the database
ALTER TABLE pe25_deployments ADD COLUMN IF NOT EXISTS ssl_enabled BOOLEAN DEFAULT true;
ALTER TABLE pe25_deployments ADD COLUMN IF NOT EXISTS analytics_enabled BOOLEAN DEFAULT true;
ALTER TABLE pe25_deployments ADD COLUMN IF NOT EXISTS deployed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Update the deployed_at for existing rows that have NULL
UPDATE pe25_deployments SET deployed_at = created_at WHERE deployed_at IS NULL;

-- =====================================================
-- Fix AI Model Configuration
-- claude-3-5-sonnet-20241022 is DEPRECATED by Anthropic (returns 404)
-- Replace with claude-sonnet-4-20250514
-- =====================================================

-- First, mark the deprecated model as inactive
UPDATE ai_model_configs
SET is_active = false,
    is_default = false,
    capabilities = jsonb_set(
        COALESCE(capabilities, '{}'::jsonb),
        '{deprecated}',
        'true'::jsonb
    ),
    updated_at = NOW()
WHERE model_name = 'claude-3-5-sonnet-20241022';

-- Insert or update the new Claude Sonnet 4 model
INSERT INTO ai_model_configs (
    model_name, provider, display_name, description,
    max_tokens, cost_per_1k_input_tokens, cost_per_1k_output_tokens,
    quality_score, speed_tier, capabilities, is_active, is_default
) VALUES (
    'claude-sonnet-4-20250514',
    'anthropic',
    'Claude Sonnet 4',
    'Latest Claude Sonnet with excellent reasoning and creativity',
    200000,
    0.003,
    0.015,
    9.5,
    'balanced',
    '{"vision": true, "tools": true, "context_window": 200000, "recommended_for": ["quality", "balanced"], "deprecated": false}'::jsonb,
    true,
    true
)
ON CONFLICT (model_name) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    max_tokens = EXCLUDED.max_tokens,
    cost_per_1k_input_tokens = EXCLUDED.cost_per_1k_input_tokens,
    cost_per_1k_output_tokens = EXCLUDED.cost_per_1k_output_tokens,
    quality_score = EXCLUDED.quality_score,
    speed_tier = EXCLUDED.speed_tier,
    capabilities = EXCLUDED.capabilities,
    is_active = true,
    is_default = true,
    updated_at = NOW();

-- Remove default from other models to ensure only one default
UPDATE ai_model_configs
SET is_default = false
WHERE model_name != 'claude-sonnet-4-20250514' AND is_default = true;

-- =====================================================
-- COMPLETION MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE 'PE25 Fix Migration Applied Successfully!';
    RAISE NOTICE 'Added: ssl_enabled, analytics_enabled, deployed_at columns to pe25_deployments';
    RAISE NOTICE 'Deprecated: claude-3-5-sonnet-20241022';
    RAISE NOTICE 'Added: claude-sonnet-4-20250514 as default model';
END $$;
