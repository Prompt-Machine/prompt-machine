-- ========================================
-- Fix Permissions for AI Settings
-- ========================================

-- Add AI settings permissions with proper resource and action fields
INSERT INTO permissions (name, resource, action, description, category, created_at, updated_at)
VALUES
    ('ai_settings_view', 'ai_settings', 'view', 'View AI settings and configurations', 'AI Settings', NOW(), NOW()),
    ('ai_settings_manage', 'ai_settings', 'manage', 'Manage AI settings (Super Admin only)', 'AI Settings', NOW(), NOW()),
    ('ai_settings_api_keys', 'ai_settings', 'api_keys', 'Manage AI provider API keys', 'AI Settings', NOW(), NOW()),
    ('ai_settings_audit', 'ai_settings', 'audit', 'View AI settings audit logs', 'AI Settings', NOW(), NOW())
ON CONFLICT (name) DO NOTHING;

-- Check the role_permissions table structure and grant permissions
DO $$
DECLARE
    has_role_id BOOLEAN;
    super_admin_role_id UUID;
BEGIN
    -- Check if role_permissions has role_id column
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'role_permissions'
        AND column_name = 'role_id'
    ) INTO has_role_id;

    IF has_role_id THEN
        -- Get super admin role ID
        SELECT id INTO super_admin_role_id FROM roles WHERE name = 'super_admin';

        IF super_admin_role_id IS NOT NULL THEN
            -- Grant AI settings permissions to super admin role
            INSERT INTO role_permissions (role_id, permission_id)
            SELECT
                super_admin_role_id,
                p.id
            FROM permissions p
            WHERE p.name IN ('ai_settings_view', 'ai_settings_manage', 'ai_settings_api_keys', 'ai_settings_audit')
            ON CONFLICT DO NOTHING;

            RAISE NOTICE 'Permissions granted to super_admin role';
        ELSE
            RAISE NOTICE 'Super admin role not found';
        END IF;
    ELSE
        RAISE NOTICE 'role_permissions table does not have role_id column - skipping permission grants';
    END IF;
END $$;