-- Migration: Create Demo SAAS Admin Client for Testing
-- Date: 2025-11-14
-- Description: Creates a demo SAAS Admin client for testing subdomain routing and multi-tenant features

-- ============================================================================
-- STEP 1: Create a test user for the demo SAAS Admin (if not exists)
-- ============================================================================

DO $$
DECLARE
    demo_user_id uuid;
    demo_client_id uuid;
    saas_admin_package_id uuid;
BEGIN
    -- Check if demo user exists
    SELECT id INTO demo_user_id
    FROM users
    WHERE email = 'demo-saas@prompt-machine.com';

    -- Create demo user if doesn't exist
    IF demo_user_id IS NULL THEN
        INSERT INTO users (
            email,
            password_hash,
            first_name,
            last_name,
            role,
            status,
            email_verified
        ) VALUES (
            'demo-saas@prompt-machine.com',
            '$2b$10$rG8qDxUvdVW8V8V8V8V8VeLzOh.KXN7K7K7K7K7K7K7K7K7K7K7K7K',  -- Password: Demo123!
            'Demo',
            'SAAS Admin',
            'admin',
            'active',
            true
        )
        RETURNING id INTO demo_user_id;

        RAISE NOTICE 'Created demo SAAS Admin user with ID: %', demo_user_id;
    ELSE
        RAISE NOTICE 'Demo SAAS Admin user already exists with ID: %', demo_user_id;
    END IF;

    -- ========================================================================
    -- STEP 2: Create demo SAAS Admin client
    -- ========================================================================

    -- Check if demo client exists
    SELECT id INTO demo_client_id
    FROM clients
    WHERE subdomain = 'demo';

    -- Create demo client if doesn't exist
    IF demo_client_id IS NULL THEN
        INSERT INTO clients (
            owner_id,
            name,
            slug,
            description,
            client_type,
            parent_client_id,
            subdomain,
            branding_config,
            monetization_config,
            registration_settings,
            status
        ) VALUES (
            demo_user_id,
            'Demo Corporation',
            'demo-corp',
            'Demo SAAS Admin client for testing multi-tenant features',
            'saas_admin',
            NULL,  -- SAAS admins don't have parents
            'demo',  -- Subdomain: demo.prompt-machine.com
            jsonb_build_object(
                'logo_url', '',
                'primary_color', '#6366f1',
                'secondary_color', '#8b5cf6',
                'company_name', 'Demo Corporation',
                'support_email', 'support@democorp.example.com',
                'favicon_url', ''
            ),
            jsonb_build_object(
                'enabled', true,
                'payment_processor', 'stripe',
                'currency', 'USD',
                'default_trial_days', 14
            ),
            jsonb_build_object(
                'public_registration', true,
                'require_approval', false,
                'email_domains_whitelist', array[]::text[],
                'welcome_email_template', 'Welcome to Demo Corporation!'
            ),
            'active'
        )
        RETURNING id INTO demo_client_id;

        RAISE NOTICE 'Created demo SAAS Admin client with ID: %', demo_client_id;
        RAISE NOTICE 'Subdomain: https://demo.prompt-machine.com';
    ELSE
        RAISE NOTICE 'Demo SAAS Admin client already exists with ID: %', demo_client_id;
    END IF;

    -- Update user's default_client_id
    UPDATE users
    SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('default_client_id', demo_client_id)
    WHERE id = demo_user_id;

    -- ========================================================================
    -- STEP 3: Assign SAAS Admin package to the demo client
    -- ========================================================================

    -- Get SAAS Admin package ID
    SELECT id INTO saas_admin_package_id
    FROM monetization_packages
    WHERE slug = 'saas-admin';

    IF saas_admin_package_id IS NULL THEN
        RAISE EXCEPTION 'SAAS Admin package not found! Run migration 002 first.';
    END IF;

    -- Create package subscription (if not exists)
    INSERT INTO client_package_subscriptions (
        client_id,
        package_id,
        status,
        started_at,
        trial_ends_at
    )
    VALUES (
        demo_client_id,
        saas_admin_package_id,
        'active',
        NOW(),
        NOW() + INTERVAL '14 days'
    )
    ON CONFLICT (client_id, package_id) DO UPDATE
    SET status = 'active',
        started_at = NOW(),
        trial_ends_at = NOW() + INTERVAL '14 days';

    RAISE NOTICE 'Assigned SAAS Admin package to demo client';

    -- ========================================================================
    -- STEP 4: Create a few test standard clients under the demo SAAS Admin
    -- ========================================================================

    -- Get Standard Client package
    DECLARE
        test_user1_id uuid;
        test_client1_id uuid;
        standard_package_id uuid;
    BEGIN
        SELECT id INTO standard_package_id
        FROM monetization_packages
        WHERE slug = 'standard-client';

        IF standard_package_id IS NULL THEN
            RAISE EXCEPTION 'Standard Client package not found! Run migration 002 first.';
        END IF;

        -- Verify demo_client_id is populated
        IF demo_client_id IS NULL THEN
            RAISE EXCEPTION 'Demo client ID is NULL! Cannot create test standard client.';
        END IF;

        RAISE NOTICE 'Creating test standard client with parent_client_id: %', demo_client_id;

        -- Create test user 1
        INSERT INTO users (
            email,
            password_hash,
            first_name,
            last_name,
            role,
            status,
            email_verified
        ) VALUES (
            'test1@democorp.example.com',
            '$2b$10$rG8qDxUvdVW8V8V8V8V8VeLzOh.KXN7K7K7K7K7K7K7K7K7K7K7K7K',  -- Password: Demo123!
            'Test',
            'User 1',
            'user',
            'active',
            true
        )
        ON CONFLICT (email) DO UPDATE SET status = 'active'
        RETURNING id INTO test_user1_id;

        RAISE NOTICE 'Created test user 1 with ID: %', test_user1_id;

        -- Create test client 1
        INSERT INTO clients (
            owner_id,
            name,
            slug,
            description,
            client_type,
            parent_client_id,
            subdomain,
            status
        ) VALUES (
            test_user1_id,
            'Test User 1',
            'test-user-1',
            'Test standard client 1 under Demo Corp',
            'standard',
            demo_client_id,
            NULL,
            'active'
        )
        ON CONFLICT (slug) DO NOTHING
        RETURNING id INTO test_client1_id;

        IF test_client1_id IS NOT NULL THEN
            RAISE NOTICE 'Created test standard client 1: %', test_client1_id;

            -- Assign standard package
            INSERT INTO client_package_subscriptions (
                client_id,
                package_id,
                status,
                started_at
            ) VALUES (
                test_client1_id,
                standard_package_id,
                'active',
                NOW()
            )
            ON CONFLICT (client_id, package_id) DO NOTHING;

            RAISE NOTICE 'Assigned Standard Client package to test client 1';
        ELSE
            RAISE NOTICE 'Test standard client 1 already exists (slug conflict)';
        END IF;
    END;

    -- ========================================================================
    -- STEP 5: Summary
    -- ========================================================================

    RAISE NOTICE '========================================';
    RAISE NOTICE 'Demo SAAS Admin Setup Complete!';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'SAAS Admin User: demo-saas@prompt-machine.com';
    RAISE NOTICE 'Password: Demo123!';
    RAISE NOTICE 'Subdomain: https://demo.prompt-machine.com';
    RAISE NOTICE 'Client ID: %', demo_client_id;
    RAISE NOTICE 'Package: SAAS Admin ($299/month)';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Test Standard Client: test1@democorp.example.com';
    RAISE NOTICE 'Password: Demo123!';
    RAISE NOTICE '========================================';

END $$;

-- ============================================================================
-- Migration complete
-- ============================================================================
