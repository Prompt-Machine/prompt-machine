-- InstaVibe v1.0.0-beta Migration Fixes
-- Correct module features and permissions for actual schema

-- ============================================================
-- FIX MODULE FEATURES
-- ============================================================

-- Add InstaVibe module features with correct schema
INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Conversational Builder',
    'conversational_builder',
    'AI-powered conversational interface for building web applications',
    'boolean',
    '{"default": true, "is_premium": false}'::jsonb
FROM modules m WHERE m.slug = 'instavibe'
ON CONFLICT (module_id, slug) DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Advanced Code Generation',
    'advanced_code_generation',
    'Generate complex interactive applications with multi-agent AI architecture',
    'boolean',
    '{"default": false, "is_premium": true}'::jsonb
FROM modules m WHERE m.slug = 'instavibe'
ON CONFLICT (module_id, slug) DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Project Limit',
    'project_limit',
    'Maximum number of InstaVibe projects allowed',
    'numeric',
    '{"default": 3, "is_premium": false, "free": 3, "pro": 50, "enterprise": -1}'::jsonb
FROM modules m WHERE m.slug = 'instavibe'
ON CONFLICT (module_id, slug) DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'SEO Optimization',
    'seo_optimization',
    'Advanced SEO features including meta tags, structured data, and sitemaps',
    'boolean',
    '{"default": false, "is_premium": true}'::jsonb
FROM modules m WHERE m.slug = 'instavibe'
ON CONFLICT (module_id, slug) DO NOTHING;

INSERT INTO module_features (module_id, name, slug, description, feature_type, settings)
SELECT
    m.id,
    'Premium Templates',
    'premium_templates',
    'Access to advanced application templates and patterns',
    'boolean',
    '{"default": false, "is_premium": true}'::jsonb
FROM modules m WHERE m.slug = 'instavibe'
ON CONFLICT (module_id, slug) DO NOTHING;

-- ============================================================
-- FIX PERMISSIONS (using resource:action format)
-- ============================================================

-- Add permissions for InstaVibe module (correct schema: resource, action)
INSERT INTO permissions (name, resource, action, description, category)
VALUES
    ('View InstaVibe Projects', 'instavibe', 'view', 'View InstaVibe projects and applications', 'instavibe'),
    ('Create InstaVibe Projects', 'instavibe', 'create', 'Create new InstaVibe applications', 'instavibe'),
    ('Edit InstaVibe Projects', 'instavibe', 'edit', 'Edit existing InstaVibe applications', 'instavibe'),
    ('Delete InstaVibe Projects', 'instavibe', 'delete', 'Delete InstaVibe applications', 'instavibe'),
    ('Deploy InstaVibe Projects', 'instavibe', 'deploy', 'Deploy InstaVibe applications to subdomains', 'instavibe'),
    ('Publish InstaVibe Projects', 'instavibe', 'publish', 'Publish InstaVibe applications to marketplace', 'instavibe')
ON CONFLICT (name) DO NOTHING;

-- Assign permissions to roles
INSERT INTO role_permissions (role, permission_id)
SELECT 'user', p.id FROM permissions p WHERE p.resource = 'instavibe' AND p.action IN ('view', 'create', 'edit', 'delete')
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role, permission_id)
SELECT 'admin', p.id FROM permissions p WHERE p.resource = 'instavibe'
ON CONFLICT DO NOTHING;

-- ============================================================
-- VERIFY INSTALLATION
-- ============================================================

DO $$
DECLARE
    module_count INTEGER;
    feature_count INTEGER;
    permission_count INTEGER;
    template_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO module_count FROM modules WHERE slug = 'instavibe';
    SELECT COUNT(*) INTO feature_count FROM module_features mf
        JOIN modules m ON mf.module_id = m.id WHERE m.slug = 'instavibe';
    SELECT COUNT(*) INTO permission_count FROM permissions WHERE resource = 'instavibe';
    SELECT COUNT(*) INTO template_count FROM instavibe_templates;

    RAISE NOTICE '========================================';
    RAISE NOTICE 'InstaVibe v1.0.0-beta Installation Status';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Module registered: % (expected: 1)', module_count;
    RAISE NOTICE 'Features added: % (expected: 5)', feature_count;
    RAISE NOTICE 'Permissions added: % (expected: 6)', permission_count;
    RAISE NOTICE 'Templates seeded: % (expected: 6)', template_count;
    RAISE NOTICE '========================================';

    IF module_count = 0 THEN
        RAISE WARNING 'Module not found - check modules table';
    END IF;
    IF feature_count < 5 THEN
        RAISE WARNING 'Missing features - expected 5, got %', feature_count;
    END IF;
    IF permission_count < 6 THEN
        RAISE WARNING 'Missing permissions - expected 6, got %', permission_count;
    END IF;
    IF template_count < 6 THEN
        RAISE WARNING 'Missing templates - expected 6, got %', template_count;
    END IF;
END $$;
