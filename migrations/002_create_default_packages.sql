-- Migration: Create 4 Default Packages
-- Date: 2025-11-13
-- Description: Creates Super Admin, SAAS Admin, Standard Client, and Anonymous packages

-- ============================================================================
-- STEP 1: Create Package 1 - Super Admin Package
-- ============================================================================

DO $$
DECLARE
    super_admin_pkg_id uuid;
    instavibe_module_id uuid;
    pe_module_id uuid;
    marketplace_module_id uuid;
    analytics_module_id uuid;
    team_module_id uuid;
BEGIN
    -- Insert Super Admin package
    INSERT INTO monetization_packages (
        name, slug, description,
        price_monthly, price_yearly,
        trial_days, is_active, is_default, sort_order,
        is_customizable, allow_module_selection, allow_feature_selection
    ) VALUES (
        'Super Admin',
        'super-admin',
        'Platform owner with unlimited access to everything',
        NULL, NULL,
        0, true, false, 0,
        false, false, false
    )
    ON CONFLICT (slug) DO UPDATE SET
        name = EXCLUDED.name,
        description = EXCLUDED.description
    RETURNING id INTO super_admin_pkg_id;

    -- Get module IDs
    SELECT id INTO instavibe_module_id FROM modules WHERE slug = 'instavibe';
    SELECT id INTO pe_module_id FROM modules WHERE slug = 'prompt-engineer';
    SELECT id INTO marketplace_module_id FROM modules WHERE slug = 'marketplace';
    SELECT id INTO analytics_module_id FROM modules WHERE slug = 'analytics';
    SELECT id INTO team_module_id FROM modules WHERE slug = 'team-management';

    -- Add all modules to Super Admin package
    INSERT INTO package_modules (package_id, module_id, is_enabled)
    SELECT super_admin_pkg_id, m.id, true
    FROM modules m
    WHERE m.is_active = true
    ON CONFLICT (package_id, module_id) DO NOTHING;

    -- Add InstaVibe features (unlimited)
    INSERT INTO package_features (package_id, feature_id, feature_value)
    SELECT super_admin_pkg_id, mf.id,
        CASE
            WHEN mf.slug = 'project_limit' THEN '-1'::jsonb
            WHEN mf.feature_type = 'boolean' THEN 'true'::jsonb
            WHEN mf.feature_type = 'numeric' THEN '-1'::jsonb
            ELSE 'true'::jsonb
        END
    FROM module_features mf
    WHERE mf.module_id = instavibe_module_id AND mf.is_active = true
    ON CONFLICT (package_id, feature_id) DO UPDATE SET feature_value = EXCLUDED.feature_value;

    -- Add Prompt Engineer features (unlimited)
    INSERT INTO package_features (package_id, feature_id, feature_value)
    SELECT super_admin_pkg_id, mf.id,
        CASE
            WHEN mf.slug IN ('expertise_limit', 'max_response_length') THEN '-1'::jsonb
            WHEN mf.slug = 'available_llms' THEN '["gpt-3.5", "gpt-4", "claude-2", "claude-3", "claude-sonnet-4"]'::jsonb
            WHEN mf.feature_type = 'boolean' THEN 'true'::jsonb
            WHEN mf.feature_type = 'numeric' THEN '-1'::jsonb
            ELSE 'true'::jsonb
        END
    FROM module_features mf
    WHERE mf.module_id = pe_module_id AND mf.is_active = true
    ON CONFLICT (package_id, feature_id) DO UPDATE SET feature_value = EXCLUDED.feature_value;

    -- Add Marketplace features (unlimited)
    INSERT INTO package_features (package_id, feature_id, feature_value)
    SELECT super_admin_pkg_id, mf.id,
        CASE
            WHEN mf.slug = 'public_listings' THEN '-1'::jsonb
            WHEN mf.feature_type = 'boolean' THEN 'true'::jsonb
            WHEN mf.feature_type = 'numeric' THEN '-1'::jsonb
            ELSE 'true'::jsonb
        END
    FROM module_features mf
    WHERE mf.module_id = marketplace_module_id AND mf.is_active = true
    ON CONFLICT (package_id, feature_id) DO UPDATE SET feature_value = EXCLUDED.feature_value;

    RAISE NOTICE 'Created Super Admin package with ID: %', super_admin_pkg_id;
END $$;

-- ============================================================================
-- STEP 2: Create Package 2 - SAAS Admin Package
-- ============================================================================

DO $$
DECLARE
    saas_admin_pkg_id uuid;
    instavibe_module_id uuid;
    pe_module_id uuid;
    marketplace_module_id uuid;
    analytics_module_id uuid;
    team_module_id uuid;
BEGIN
    -- Insert SAAS Admin package
    INSERT INTO monetization_packages (
        name, slug, description,
        price_monthly, price_yearly,
        trial_days, is_active, is_default, sort_order,
        is_customizable, allow_module_selection, allow_feature_selection
    ) VALUES (
        'SAAS Admin',
        'saas-admin',
        'For organizations that want to resell Prompt Machine to their own customers',
        299.00, 2990.00,
        14, true, false, 1,
        false, false, false
    )
    ON CONFLICT (slug) DO UPDATE SET
        name = EXCLUDED.name,
        description = EXCLUDED.description,
        price_monthly = EXCLUDED.price_monthly,
        price_yearly = EXCLUDED.price_yearly
    RETURNING id INTO saas_admin_pkg_id;

    -- Get module IDs
    SELECT id INTO instavibe_module_id FROM modules WHERE slug = 'instavibe';
    SELECT id INTO pe_module_id FROM modules WHERE slug = 'prompt-engineer';
    SELECT id INTO marketplace_module_id FROM modules WHERE slug = 'marketplace';
    SELECT id INTO analytics_module_id FROM modules WHERE slug = 'analytics';
    SELECT id INTO team_module_id FROM modules WHERE slug = 'team-management';

    -- Add modules to SAAS Admin package
    INSERT INTO package_modules (package_id, module_id, is_enabled)
    VALUES
        (saas_admin_pkg_id, instavibe_module_id, true),
        (saas_admin_pkg_id, pe_module_id, true),
        (saas_admin_pkg_id, marketplace_module_id, true),
        (saas_admin_pkg_id, analytics_module_id, true),
        (saas_admin_pkg_id, team_module_id, true)
    ON CONFLICT (package_id, module_id) DO NOTHING;

    -- Add InstaVibe features (500 projects)
    INSERT INTO package_features (package_id, feature_id, feature_value)
    SELECT saas_admin_pkg_id, mf.id,
        CASE
            WHEN mf.slug = 'project_limit' THEN '500'::jsonb
            WHEN mf.feature_type = 'boolean' THEN 'true'::jsonb
            WHEN mf.feature_type = 'numeric' THEN '100'::jsonb
            ELSE 'true'::jsonb
        END
    FROM module_features mf
    WHERE mf.module_id = instavibe_module_id AND mf.is_active = true
    ON CONFLICT (package_id, feature_id) DO UPDATE SET feature_value = EXCLUDED.feature_value;

    -- Add Prompt Engineer features
    INSERT INTO package_features (package_id, feature_id, feature_value)
    SELECT saas_admin_pkg_id, mf.id,
        CASE
            WHEN mf.slug = 'expertise_limit' THEN '50'::jsonb
            WHEN mf.slug = 'max_response_length' THEN '10000'::jsonb
            WHEN mf.slug = 'available_llms' THEN '["gpt-3.5", "gpt-4", "claude-2", "claude-3"]'::jsonb
            WHEN mf.feature_type = 'boolean' THEN 'true'::jsonb
            WHEN mf.feature_type = 'numeric' THEN '50'::jsonb
            ELSE 'true'::jsonb
        END
    FROM module_features mf
    WHERE mf.module_id = pe_module_id AND mf.is_active = true
    ON CONFLICT (package_id, feature_id) DO UPDATE SET feature_value = EXCLUDED.feature_value;

    -- Add Marketplace features (100 listings)
    INSERT INTO package_features (package_id, feature_id, feature_value)
    SELECT saas_admin_pkg_id, mf.id,
        CASE
            WHEN mf.slug = 'public_listings' THEN '100'::jsonb
            WHEN mf.slug = 'custom_domains' THEN 'true'::jsonb
            WHEN mf.feature_type = 'boolean' THEN 'true'::jsonb
            WHEN mf.feature_type = 'numeric' THEN '100'::jsonb
            ELSE 'true'::jsonb
        END
    FROM module_features mf
    WHERE mf.module_id = marketplace_module_id AND mf.is_active = true
    ON CONFLICT (package_id, feature_id) DO UPDATE SET feature_value = EXCLUDED.feature_value;

    RAISE NOTICE 'Created SAAS Admin package with ID: %', saas_admin_pkg_id;
END $$;

-- ============================================================================
-- STEP 3: Create Package 3 - Standard Client Package
-- ============================================================================

DO $$
DECLARE
    standard_pkg_id uuid;
    instavibe_module_id uuid;
    pe_module_id uuid;
    marketplace_module_id uuid;
BEGIN
    -- Insert Standard Client package
    INSERT INTO monetization_packages (
        name, slug, description,
        price_monthly, price_yearly,
        trial_days, is_active, is_default, sort_order,
        is_customizable, allow_module_selection, allow_feature_selection
    ) VALUES (
        'Standard Client',
        'standard-client',
        'For end users - configured by their SAAS Admin',
        0.00, 0.00,
        0, true, true, 2,
        false, false, false
    )
    ON CONFLICT (slug) DO UPDATE SET
        name = EXCLUDED.name,
        description = EXCLUDED.description
    RETURNING id INTO standard_pkg_id;

    -- Get module IDs
    SELECT id INTO instavibe_module_id FROM modules WHERE slug = 'instavibe';
    SELECT id INTO pe_module_id FROM modules WHERE slug = 'prompt-engineer';
    SELECT id INTO marketplace_module_id FROM modules WHERE slug = 'marketplace';

    -- Add modules
    INSERT INTO package_modules (package_id, module_id, is_enabled)
    VALUES
        (standard_pkg_id, instavibe_module_id, true),
        (standard_pkg_id, pe_module_id, true),
        (standard_pkg_id, marketplace_module_id, true)
    ON CONFLICT (package_id, module_id) DO NOTHING;

    -- Add InstaVibe features (10 projects)
    INSERT INTO package_features (package_id, feature_id, feature_value)
    SELECT standard_pkg_id, mf.id,
        CASE
            WHEN mf.slug = 'project_limit' THEN '10'::jsonb
            WHEN mf.slug = 'conversational_builder' THEN 'true'::jsonb
            WHEN mf.slug IN ('advanced_code_generation', 'premium_templates', 'seo_optimization') THEN 'false'::jsonb
            WHEN mf.feature_type = 'boolean' THEN 'false'::jsonb
            WHEN mf.feature_type = 'numeric' THEN '10'::jsonb
            ELSE 'false'::jsonb
        END
    FROM module_features mf
    WHERE mf.module_id = instavibe_module_id AND mf.is_active = true
    ON CONFLICT (package_id, feature_id) DO UPDATE SET feature_value = EXCLUDED.feature_value;

    -- Add Prompt Engineer features (basic)
    INSERT INTO package_features (package_id, feature_id, feature_value)
    SELECT standard_pkg_id, mf.id,
        CASE
            WHEN mf.slug = 'expertise_limit' THEN '3'::jsonb
            WHEN mf.slug = 'max_response_length' THEN '2000'::jsonb
            WHEN mf.slug = 'available_llms' THEN '["gpt-3.5"]'::jsonb
            WHEN mf.slug IN ('custom_expertise', 'advanced_fields') THEN 'false'::jsonb
            WHEN mf.feature_type = 'boolean' THEN 'false'::jsonb
            WHEN mf.feature_type = 'numeric' THEN '3'::jsonb
            ELSE 'false'::jsonb
        END
    FROM module_features mf
    WHERE mf.module_id = pe_module_id AND mf.is_active = true
    ON CONFLICT (package_id, feature_id) DO UPDATE SET feature_value = EXCLUDED.feature_value;

    -- Add Marketplace features (5 listings)
    INSERT INTO package_features (package_id, feature_id, feature_value)
    SELECT standard_pkg_id, mf.id,
        CASE
            WHEN mf.slug = 'public_listings' THEN '5'::jsonb
            WHEN mf.slug = 'custom_domains' THEN 'false'::jsonb
            WHEN mf.feature_type = 'boolean' THEN 'true'::jsonb
            WHEN mf.feature_type = 'numeric' THEN '5'::jsonb
            ELSE 'true'::jsonb
        END
    FROM module_features mf
    WHERE mf.module_id = marketplace_module_id AND mf.is_active = true
    ON CONFLICT (package_id, feature_id) DO UPDATE SET feature_value = EXCLUDED.feature_value;

    RAISE NOTICE 'Created Standard Client package with ID: %', standard_pkg_id;
END $$;

-- ============================================================================
-- STEP 4: Create Package 4 - Anonymous Package
-- ============================================================================

DO $$
DECLARE
    anonymous_pkg_id uuid;
    instavibe_module_id uuid;
    pe_module_id uuid;
    marketplace_module_id uuid;
BEGIN
    -- Insert Anonymous package
    INSERT INTO monetization_packages (
        name, slug, description,
        price_monthly, price_yearly,
        trial_days, is_active, is_default, sort_order,
        is_customizable, allow_module_selection, allow_feature_selection
    ) VALUES (
        'Anonymous',
        'anonymous',
        'For unauthenticated visitors - read-only access to public content',
        0.00, 0.00,
        0, true, false, 99,
        false, false, false
    )
    ON CONFLICT (slug) DO UPDATE SET
        name = EXCLUDED.name,
        description = EXCLUDED.description
    RETURNING id INTO anonymous_pkg_id;

    -- Get module IDs
    SELECT id INTO instavibe_module_id FROM modules WHERE slug = 'instavibe';
    SELECT id INTO pe_module_id FROM modules WHERE slug = 'prompt-engineer';
    SELECT id INTO marketplace_module_id FROM modules WHERE slug = 'marketplace';

    -- Add only marketplace module (view-only)
    INSERT INTO package_modules (package_id, module_id, is_enabled)
    VALUES (anonymous_pkg_id, marketplace_module_id, true)
    ON CONFLICT (package_id, module_id) DO NOTHING;

    -- Add InstaVibe features (0 projects, view only)
    INSERT INTO package_features (package_id, feature_id, feature_value)
    SELECT anonymous_pkg_id, mf.id,
        CASE
            WHEN mf.slug = 'project_limit' THEN '0'::jsonb
            ELSE 'false'::jsonb
        END
    FROM module_features mf
    WHERE mf.module_id = instavibe_module_id AND mf.is_active = true
    ON CONFLICT (package_id, feature_id) DO UPDATE SET feature_value = EXCLUDED.feature_value;

    -- Add Prompt Engineer features (0 access, view only)
    INSERT INTO package_features (package_id, feature_id, feature_value)
    SELECT anonymous_pkg_id, mf.id,
        CASE
            WHEN mf.slug IN ('expertise_limit', 'max_response_length') THEN '0'::jsonb
            WHEN mf.slug = 'available_llms' THEN '[]'::jsonb
            ELSE 'false'::jsonb
        END
    FROM module_features mf
    WHERE mf.module_id = pe_module_id AND mf.is_active = true
    ON CONFLICT (package_id, feature_id) DO UPDATE SET feature_value = EXCLUDED.feature_value;

    -- Add Marketplace features (browse only)
    INSERT INTO package_features (package_id, feature_id, feature_value)
    SELECT anonymous_pkg_id, mf.id,
        CASE
            WHEN mf.slug = 'public_listings' THEN '0'::jsonb
            ELSE 'false'::jsonb
        END
    FROM module_features mf
    WHERE mf.module_id = marketplace_module_id AND mf.is_active = true
    ON CONFLICT (package_id, feature_id) DO UPDATE SET feature_value = EXCLUDED.feature_value;

    RAISE NOTICE 'Created Anonymous package with ID: %', anonymous_pkg_id;
END $$;

-- ============================================================================
-- STEP 5: Verify packages created
-- ============================================================================

DO $$
DECLARE
    package_count integer;
BEGIN
    SELECT COUNT(*) INTO package_count
    FROM monetization_packages
    WHERE slug IN ('super-admin', 'saas-admin', 'standard-client', 'anonymous');

    RAISE NOTICE 'Total packages created/updated: %', package_count;

    IF package_count < 4 THEN
        RAISE WARNING 'Expected 4 packages, but only found %. Check for errors above.', package_count;
    END IF;
END $$;

-- ============================================================================
-- Migration complete
-- ============================================================================
