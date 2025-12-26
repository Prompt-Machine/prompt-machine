-- =====================================================
-- AI Content Monetizer Module Registration
-- Migration 040: Register module in package system
-- =====================================================

-- Add monetizer module to modules table
INSERT INTO modules (name, slug, description, version, icon, is_active, is_core, settings)
VALUES (
    'AI Content Monetizer',
    'monetizer',
    'Generate and monetize affiliate content with AI. Create product reviews, comparisons, guides, and landing pages. Integrate affiliate programs and deploy monetized content pages.',
    '1.0.0-beta',
    'fa-coins',
    true,
    false,
    '{
        "status": "beta",
        "features": [
            "campaign_management",
            "content_generation",
            "affiliate_integration",
            "deployment",
            "analytics",
            "template_library"
        ],
        "limits": {
            "free_tier_pages": 3,
            "pro_tier_pages": 50,
            "enterprise_tier_pages": -1
        }
    }'::jsonb
)
ON CONFLICT (slug) DO UPDATE SET
    description = EXCLUDED.description,
    version = EXCLUDED.version,
    icon = EXCLUDED.icon,
    settings = EXCLUDED.settings,
    updated_at = CURRENT_TIMESTAMP;

-- Add module features
INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT m.id, 'Campaign Management', 'campaign_management', 'Create and manage content campaigns', 'boolean', '{"default": true}'::jsonb
FROM modules m WHERE m.slug = 'monetizer'
ON CONFLICT DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT m.id, 'AI Content Generation', 'content_generation', 'Generate content with AI including web research', 'boolean', '{"default": true}'::jsonb
FROM modules m WHERE m.slug = 'monetizer'
ON CONFLICT DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT m.id, 'Affiliate Integration', 'affiliate_integration', 'Connect and manage affiliate programs', 'boolean', '{"default": true}'::jsonb
FROM modules m WHERE m.slug = 'monetizer'
ON CONFLICT DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT m.id, 'One-Click Deployment', 'deployment', 'Deploy content pages to subdomains', 'boolean', '{"default": true}'::jsonb
FROM modules m WHERE m.slug = 'monetizer'
ON CONFLICT DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT m.id, 'Analytics Dashboard', 'monetizer_analytics', 'Track views, clicks, and revenue', 'boolean', '{"default": true}'::jsonb
FROM modules m WHERE m.slug = 'monetizer'
ON CONFLICT DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT m.id, 'Max Content Pages', 'max_content_pages', 'Maximum number of content pages allowed', 'numeric', '{"default": 3, "is_premium": true}'::jsonb
FROM modules m WHERE m.slug = 'monetizer'
ON CONFLICT DO NOTHING;

-- Add monetizer to admin packages (super-admin and saas-admin)
INSERT INTO package_modules (package_id, module_id, is_enabled)
SELECT p.id, m.id, true
FROM monetization_packages p, modules m
WHERE p.slug IN ('super-admin', 'saas-admin', 'admin', 'enterprise', 'professional', 'pro')
AND m.slug = 'monetizer'
ON CONFLICT DO NOTHING;

COMMENT ON TABLE modules IS 'Registry of all available modules in the system';
