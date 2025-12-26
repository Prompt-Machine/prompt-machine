-- Migration: Add PE 2.5 (Prompt Engineer v2.5) Module
-- Date: 2024-12-16
-- Description: Adds Prompt Engineer v2.5 Beta as a monetizable module

-- ============================================================
-- Add PE 2.5 to modules table
-- ============================================================

INSERT INTO modules (name, slug, description, version, icon, is_active, is_core, settings)
VALUES (
    'Prompt Engineer v2.5 Beta',
    'pe25',
    'Advanced AI tool builder with multi-layer prompt architecture, field configuration, assessment scoring, and one-click deployment. Build sophisticated AI-powered tools through a guided 4-step workflow.',
    '2.5.0-beta',
    'fa-wand-magic-sparkles',
    true,
    false,
    '{
        "status": "beta",
        "features": [
            "guided_builder",
            "ai_chat_assistant",
            "multi_layer_prompts",
            "field_configuration",
            "assessment_tools",
            "one_click_deploy",
            "template_library",
            "test_runs"
        ],
        "limits": {
            "free_tier_projects": 3,
            "pro_tier_projects": 25,
            "enterprise_tier_projects": -1
        },
        "ai_models": {
            "chat_assistant": "claude-3-5-sonnet-20241022",
            "tool_generation": "claude-3-5-sonnet-20241022"
        }
    }'
)
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    version = EXCLUDED.version,
    icon = EXCLUDED.icon,
    settings = EXCLUDED.settings,
    is_active = EXCLUDED.is_active,
    updated_at = CURRENT_TIMESTAMP;

-- ============================================================
-- Add PE 2.5 module features
-- ============================================================

-- Feature: AI Chat Assistant
INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'AI Chat Assistant',
    'ai_chat_assistant',
    'AI-powered conversational assistant that helps build tools through natural conversation',
    'boolean',
    '{"default": true}'::jsonb
FROM modules m WHERE m.slug = 'pe25'
ON CONFLICT (module_id, slug) DO NOTHING;

-- Feature: Multi-Layer Prompts
INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Multi-Layer Prompts',
    'multi_layer_prompts',
    'Create sophisticated prompt architectures with multiple specialist layers',
    'boolean',
    '{"default": false, "is_premium": true}'::jsonb
FROM modules m WHERE m.slug = 'pe25'
ON CONFLICT (module_id, slug) DO NOTHING;

-- Feature: Project Limit
INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Project Limit',
    'project_limit',
    'Maximum number of PE 2.5 projects allowed',
    'numeric',
    '{"default": 3, "free": 3, "pro": 25}'::jsonb
FROM modules m WHERE m.slug = 'pe25'
ON CONFLICT (module_id, slug) DO NOTHING;

-- Feature: Assessment Tools
INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Assessment Tools',
    'assessment_tools',
    'Build assessment and scoring tools with weighted field calculations',
    'boolean',
    '{"default": false, "is_premium": true}'::jsonb
FROM modules m WHERE m.slug = 'pe25'
ON CONFLICT (module_id, slug) DO NOTHING;

-- Feature: Template Library
INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Template Library',
    'template_library',
    'Access to pre-built tool templates for quick starts',
    'boolean',
    '{"default": true}'::jsonb
FROM modules m WHERE m.slug = 'pe25'
ON CONFLICT (module_id, slug) DO NOTHING;

-- Feature: Premium Templates
INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Premium Templates',
    'premium_templates',
    'Access to advanced professional tool templates',
    'boolean',
    '{"default": false, "is_premium": true}'::jsonb
FROM modules m WHERE m.slug = 'pe25'
ON CONFLICT (module_id, slug) DO NOTHING;

-- Feature: Test Run Limit
INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Test Run Limit',
    'test_run_limit',
    'Maximum test runs per day',
    'numeric',
    '{"default": 10, "free": 10, "pro": 100}'::jsonb
FROM modules m WHERE m.slug = 'pe25'
ON CONFLICT (module_id, slug) DO NOTHING;

-- Feature: Deployment Limit
INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Deployment Limit',
    'deployment_limit',
    'Maximum number of deployed tools',
    'numeric',
    '{"default": 2, "free": 2, "pro": 15}'::jsonb
FROM modules m WHERE m.slug = 'pe25'
ON CONFLICT (module_id, slug) DO NOTHING;

-- Feature: Custom Subdomain
INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Custom Subdomain',
    'custom_subdomain',
    'Deploy tools to custom subdomains',
    'boolean',
    '{"default": true}'::jsonb
FROM modules m WHERE m.slug = 'pe25'
ON CONFLICT (module_id, slug) DO NOTHING;

-- Feature: Advanced Field Types
INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Advanced Field Types',
    'advanced_field_types',
    'Access to slider, radio, and advanced input field types',
    'boolean',
    '{"default": false, "is_premium": true}'::jsonb
FROM modules m WHERE m.slug = 'pe25'
ON CONFLICT (module_id, slug) DO NOTHING;

-- ============================================================
-- Add PE 2.5 module to existing packages (Super Admin and SAAS Admin)
-- ============================================================

-- Add to Super Admin package (all modules)
INSERT INTO package_modules (package_id, module_id, is_enabled)
SELECT p.id, m.id, true
FROM monetization_packages p, modules m
WHERE p.slug = 'super-admin' AND m.slug = 'pe25'
ON CONFLICT DO NOTHING;

-- Add to SAAS Admin package
INSERT INTO package_modules (package_id, module_id, is_enabled)
SELECT p.id, m.id, true
FROM monetization_packages p, modules m
WHERE p.slug = 'saas-admin' AND m.slug = 'pe25'
ON CONFLICT DO NOTHING;

-- ============================================================
-- Verification
-- ============================================================

DO $$
DECLARE
    module_count INTEGER;
    feature_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO module_count FROM modules WHERE slug = 'pe25';
    SELECT COUNT(*) INTO feature_count FROM module_features mf
        JOIN modules m ON mf.module_id = m.id WHERE m.slug = 'pe25';

    RAISE NOTICE 'PE 2.5 Module Migration Complete:';
    RAISE NOTICE '  - Module exists: %', module_count > 0;
    RAISE NOTICE '  - Features added: %', feature_count;

    IF module_count = 0 THEN
        RAISE WARNING 'PE 2.5 module was not created - check for errors';
    END IF;
END $$;
