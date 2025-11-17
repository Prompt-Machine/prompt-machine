-- ========================================
-- Seed Data for Unified AI Settings
-- Populates initial data from .env values
-- ========================================

-- Note: API keys should be encrypted before insertion
-- This script uses placeholder values that need to be replaced
-- with actual encrypted values from the application

-- ========================================
-- SEED AI PROVIDERS
-- ========================================

-- Anthropic Provider
INSERT INTO ai_providers (
    provider_name,
    display_name,
    api_key_encrypted,
    api_key_iv,
    api_key_tag,
    is_enabled,
    is_primary,
    priority_order,
    rate_limit_requests,
    rate_limit_tokens,
    settings,
    verification_status
) VALUES (
    'anthropic',
    'Anthropic (Claude)',
    -- API key will be encrypted and inserted by the application
    'ENCRYPTED_BY_APP',
    'IV_BY_APP',
    'TAG_BY_APP',
    true,
    true,
    1,
    50, -- 50 requests per minute
    100000, -- 100k tokens per minute
    '{
        "default_model": "claude-3-haiku-20240307",
        "max_tokens": 4000,
        "temperature": 0.7,
        "api_version": "2023-06-01"
    }'::jsonb,
    'pending'
) ON CONFLICT (provider_name) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    is_enabled = EXCLUDED.is_enabled,
    settings = EXCLUDED.settings;

-- OpenAI Provider
INSERT INTO ai_providers (
    provider_name,
    display_name,
    api_key_encrypted,
    api_key_iv,
    api_key_tag,
    is_enabled,
    is_primary,
    priority_order,
    rate_limit_requests,
    rate_limit_tokens,
    settings,
    verification_status
) VALUES (
    'openai',
    'OpenAI (GPT)',
    -- API key will be encrypted and inserted by the application
    'ENCRYPTED_BY_APP',
    'IV_BY_APP',
    'TAG_BY_APP',
    true,
    false,
    2,
    60, -- 60 requests per minute
    150000, -- 150k tokens per minute
    '{
        "default_model": "gpt-4o-mini-2024-07-18",
        "max_tokens": 4000,
        "temperature": 0.7,
        "organization_id": null
    }'::jsonb,
    'pending'
) ON CONFLICT (provider_name) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    is_enabled = EXCLUDED.is_enabled,
    settings = EXCLUDED.settings;

-- Google Provider (placeholder for future)
INSERT INTO ai_providers (
    provider_name,
    display_name,
    api_key_encrypted,
    api_key_iv,
    api_key_tag,
    is_enabled,
    is_primary,
    priority_order,
    settings,
    verification_status
) VALUES (
    'google',
    'Google (Gemini)',
    NULL,
    NULL,
    NULL,
    false,
    false,
    3,
    '{
        "default_model": "gemini-pro",
        "max_tokens": 4000,
        "temperature": 0.7
    }'::jsonb,
    'pending'
) ON CONFLICT (provider_name) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    settings = EXCLUDED.settings;

-- ========================================
-- SEED AI MODELS
-- ========================================

-- Get provider IDs
DO $$
DECLARE
    anthropic_id UUID;
    openai_id UUID;
    google_id UUID;
BEGIN
    SELECT id INTO anthropic_id FROM ai_providers WHERE provider_name = 'anthropic';
    SELECT id INTO openai_id FROM ai_providers WHERE provider_name = 'openai';
    SELECT id INTO google_id FROM ai_providers WHERE provider_name = 'google';

    -- Anthropic Models
    INSERT INTO ai_models (provider_id, model_name, display_name, model_tier, max_tokens, max_context_window, cost_per_1k_input, cost_per_1k_output, supports_vision) VALUES
        (anthropic_id, 'claude-3-opus-20240229', 'Claude 3 Opus', 'ultra', 4096, 200000, 0.015, 0.075, true),
        (anthropic_id, 'claude-3-sonnet-20240229', 'Claude 3 Sonnet', 'premium', 4096, 200000, 0.003, 0.015, true),
        (anthropic_id, 'claude-3-haiku-20240307', 'Claude 3 Haiku', 'fast', 4096, 200000, 0.00025, 0.00125, true),
        (anthropic_id, 'claude-2.1', 'Claude 2.1', 'balanced', 4096, 200000, 0.008, 0.024, false),
        (anthropic_id, 'claude-instant-1.2', 'Claude Instant', 'fast', 4096, 100000, 0.00163, 0.00551, false)
    ON CONFLICT (provider_id, model_name) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        model_tier = EXCLUDED.model_tier,
        cost_per_1k_input = EXCLUDED.cost_per_1k_input,
        cost_per_1k_output = EXCLUDED.cost_per_1k_output;

    -- OpenAI Models
    INSERT INTO ai_models (provider_id, model_name, display_name, model_tier, max_tokens, max_context_window, cost_per_1k_input, cost_per_1k_output, supports_vision, supports_function_calling) VALUES
        (openai_id, 'gpt-4-turbo-preview', 'GPT-4 Turbo', 'ultra', 4096, 128000, 0.01, 0.03, true, true),
        (openai_id, 'gpt-4', 'GPT-4', 'premium', 8192, 8192, 0.03, 0.06, false, true),
        (openai_id, 'gpt-4o', 'GPT-4o', 'premium', 4096, 128000, 0.005, 0.015, true, true),
        (openai_id, 'gpt-4o-mini-2024-07-18', 'GPT-4o Mini', 'balanced', 16384, 128000, 0.00015, 0.0006, true, true),
        (openai_id, 'gpt-3.5-turbo', 'GPT-3.5 Turbo', 'fast', 4096, 16384, 0.0005, 0.0015, false, true),
        (openai_id, 'gpt-3.5-turbo-16k', 'GPT-3.5 Turbo 16K', 'fast', 4096, 16384, 0.003, 0.004, false, true)
    ON CONFLICT (provider_id, model_name) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        model_tier = EXCLUDED.model_tier,
        cost_per_1k_input = EXCLUDED.cost_per_1k_input,
        cost_per_1k_output = EXCLUDED.cost_per_1k_output;

    -- Google Models (Future)
    INSERT INTO ai_models (provider_id, model_name, display_name, model_tier, max_tokens, max_context_window, cost_per_1k_input, cost_per_1k_output, supports_vision) VALUES
        (google_id, 'gemini-pro', 'Gemini Pro', 'balanced', 2048, 32768, 0.00025, 0.0005, false),
        (google_id, 'gemini-pro-vision', 'Gemini Pro Vision', 'premium', 2048, 32768, 0.00025, 0.0005, true)
    ON CONFLICT (provider_id, model_name) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        model_tier = EXCLUDED.model_tier,
        cost_per_1k_input = EXCLUDED.cost_per_1k_input,
        cost_per_1k_output = EXCLUDED.cost_per_1k_output;

END $$;

-- ========================================
-- UPDATE MODULE SETTINGS WITH PROVIDER IDS
-- ========================================

DO $$
DECLARE
    anthropic_id UUID;
    openai_id UUID;
BEGIN
    SELECT id INTO anthropic_id FROM ai_providers WHERE provider_name = 'anthropic';
    SELECT id INTO openai_id FROM ai_providers WHERE provider_name = 'openai';

    -- Set InstaVibe to use fast Claude model
    UPDATE ai_module_settings
    SET
        preferred_provider_id = anthropic_id,
        preferred_model = 'claude-3-haiku-20240307',
        custom_settings = '{
            "temperature": 0.8,
            "max_tokens": 2000,
            "streaming": false,
            "system_prompt": "You are a creative social media content generator."
        }'::jsonb
    WHERE module_name = 'instavibe';

    -- Set PE2 to use premium Claude model
    UPDATE ai_module_settings
    SET
        preferred_provider_id = anthropic_id,
        preferred_model = 'claude-3-sonnet-20240229',
        custom_settings = '{
            "temperature": 0.5,
            "max_tokens": 4000,
            "streaming": true,
            "system_prompt": "You are an expert prompt engineer helping to create and optimize prompts."
        }'::jsonb
    WHERE module_name = 'pe2';

    -- Set Code Assistant to use GPT-4
    UPDATE ai_module_settings
    SET
        preferred_provider_id = openai_id,
        preferred_model = 'gpt-4o-mini-2024-07-18',
        custom_settings = '{
            "temperature": 0.3,
            "max_tokens": 4000,
            "streaming": true,
            "system_prompt": "You are an expert programming assistant."
        }'::jsonb
    WHERE module_name = 'code_assistant';

END $$;

-- ========================================
-- CREATE INITIAL USAGE TRACKING ENTRIES
-- ========================================

-- Add some sample usage data for testing the cost analytics
-- This would normally be populated by actual usage
INSERT INTO ai_usage_tracking (
    user_id,
    module_name,
    provider_id,
    model_name,
    request_id,
    request_type,
    tokens_input,
    tokens_output,
    tokens_total,
    cost_input,
    cost_output,
    cost_total,
    latency_ms,
    was_cached,
    was_successful,
    created_at
)
SELECT
    NULL as user_id,
    'sample_module' as module_name,
    (SELECT id FROM ai_providers WHERE provider_name = 'anthropic') as provider_id,
    'claude-3-haiku-20240307' as model_name,
    'sample_' || gen_random_uuid()::text as request_id,
    'completion' as request_type,
    100 as tokens_input,
    200 as tokens_output,
    300 as tokens_total,
    0.000025 as cost_input,
    0.00025 as cost_output,
    0.000275 as cost_total,
    500 as latency_ms,
    false as was_cached,
    true as was_successful,
    NOW() - (random() * interval '30 days') as created_at
FROM generate_series(1, 10);

-- ========================================
-- SUCCESS MESSAGE
-- ========================================
DO $$
BEGIN
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'AI Settings Seed Data Complete';
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'Providers seeded: anthropic, openai, google';
    RAISE NOTICE 'Models added for each provider';
    RAISE NOTICE 'Module settings configured';
    RAISE NOTICE 'Sample usage data added';
    RAISE NOTICE '';
    RAISE NOTICE 'NOTE: API keys need to be encrypted by the application';
    RAISE NOTICE '==========================================';
END $$;