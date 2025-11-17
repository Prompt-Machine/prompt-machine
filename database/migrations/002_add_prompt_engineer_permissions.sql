-- ============================================================================
-- Prompt Machine v4.0.0rc - Prompt Engineer v3.5.0 Permissions Migration
-- Created: 2025-10-18
-- Description: Adds granular permissions for Prompt Engineer Enhanced Demo
-- ============================================================================

-- ============================================================================
-- ADD PROMPT ENGINEER SPECIFIC PERMISSIONS
-- ============================================================================

INSERT INTO permissions (name, resource, action, description, category, is_system) VALUES
-- Prompt Engineer Advanced Features
('analyze:tools', 'tools', 'analyze', 'Use AI to analyze tool requirements and suggest optimal configurations', 'tools', true),
('optimize:tools', 'tools', 'optimize', 'AI-powered tool optimization and prompt enhancement', 'tools', true),
('enable:tools', 'tools', 'enable', 'Enable or disable tools without permanent deletion', 'tools', true),
('export:tools', 'tools', 'export', 'Export tool configurations, prompts, and data', 'tools', true),
('clone:tools', 'tools', 'clone', 'Create copies of existing tools', 'tools', true),

-- Template Management
('view:templates', 'templates', 'view', 'View the tool templates library', 'tools', true),
('create:templates', 'templates', 'create', 'Create reusable tool templates for organization', 'tools', true),
('edit:templates', 'templates', 'edit', 'Edit existing tool templates', 'tools', true),
('delete:templates', 'templates', 'delete', 'Delete tool templates', 'tools', true),

-- Field Permissions
('view:premium_fields', 'fields', 'view_premium', 'Access premium field features and monetization options', 'tools', true),
('manage:field_permissions', 'fields', 'manage_permissions', 'Configure field-level access control and premium features', 'tools', true),

-- Calculation Engine
('use:calculations', 'calculations', 'use', 'Use calculation and scoring features in tools', 'tools', true),
('configure:calculations', 'calculations', 'configure', 'Configure calculation rules and algorithms', 'tools', true),

-- Advanced Analytics
('view:tool_metrics', 'analytics', 'view_metrics', 'View detailed tool performance metrics and usage statistics', 'analytics', true),
('export:tool_data', 'analytics', 'export_data', 'Export tool analytics and user interaction data', 'analytics', true)
ON CONFLICT (name) DO NOTHING;

-- ============================================================================
-- ASSIGN PERMISSIONS TO ROLES
-- ============================================================================

-- ------------------------------------
-- SUPERADMIN: ALL PERMISSIONS (already covered by bypass logic)
-- ------------------------------------
-- Superadmin role bypasses all permission checks, so no explicit assignment needed

-- ------------------------------------
-- ADMIN: FULL PROMPT ENGINEER ACCESS
-- ------------------------------------
INSERT INTO role_permissions (role, permission_id, client_id)
SELECT 'admin', id, NULL
FROM permissions
WHERE name IN (
    -- Core tool permissions (already assigned, but included for completeness)
    'view:tools', 'create:tools', 'edit:tools', 'delete:tools', 'deploy:tools',

    -- Advanced tool features
    'analyze:tools', 'optimize:tools', 'enable:tools', 'export:tools', 'clone:tools',

    -- Template management
    'view:templates', 'create:templates', 'edit:templates', 'delete:templates',

    -- Field permissions
    'view:premium_fields', 'manage:field_permissions',

    -- Calculation engine
    'use:calculations', 'configure:calculations',

    -- Advanced analytics
    'view:tool_metrics', 'export:tool_data'
)
ON CONFLICT (role, permission_id, client_id) DO NOTHING;

-- ------------------------------------
-- USER (FREE TIER): BASIC PERMISSIONS
-- ------------------------------------
INSERT INTO role_permissions (role, permission_id, client_id)
SELECT 'user', id, NULL
FROM permissions
WHERE name IN (
    -- Core tool permissions (limited)
    'view:tools',      -- Can view their own tools
    'create:tools',    -- Can create tools (quota limits apply)
    'edit:tools',      -- Can edit their own tools
    'enable:tools',    -- Can enable/disable their own tools

    -- Basic features
    'clone:tools',     -- Can clone existing tools
    'view:templates'   -- Can view template library
)
ON CONFLICT (role, permission_id, client_id) DO NOTHING;

-- ============================================================================
-- CREATE HELPER FUNCTION: Check if user has tool-specific permission
-- ============================================================================

CREATE OR REPLACE FUNCTION user_can_access_tool(
    p_user_id UUID,
    p_tool_id UUID,
    p_action VARCHAR(50)
) RETURNS BOOLEAN AS $$
DECLARE
    v_user_role VARCHAR(50);
    v_tool_owner UUID;
    v_tool_client UUID;
    v_is_public BOOLEAN;
    v_has_permission BOOLEAN;
BEGIN
    -- Get user role
    SELECT role INTO v_user_role FROM users WHERE id = p_user_id;

    -- Superadmin always has access
    IF v_user_role = 'superadmin' THEN
        RETURN true;
    END IF;

    -- Get tool details
    SELECT user_id, client_id, is_public
    INTO v_tool_owner, v_tool_client, v_is_public
    FROM projects
    WHERE id = p_tool_id;

    -- If tool not found, deny access
    IF v_tool_owner IS NULL THEN
        RETURN false;
    END IF;

    -- Public tools: Anyone with view permission can view
    IF v_is_public AND p_action = 'view' THEN
        RETURN user_has_permission(p_user_id, 'view:tools', NULL);
    END IF;

    -- Check if user owns the tool
    IF v_tool_owner = p_user_id THEN
        -- Owner must still have the required permission
        RETURN user_has_permission(p_user_id, p_action || ':tools', NULL);
    END IF;

    -- Check if user is admin in the same organization
    IF v_user_role = 'admin' AND v_tool_client IS NOT NULL THEN
        -- Check if user is part of the same client organization
        SELECT EXISTS(
            SELECT 1 FROM client_team_members
            WHERE user_id = p_user_id AND client_id = v_tool_client
        ) INTO v_has_permission;

        IF v_has_permission THEN
            -- Admin has permission AND is in same org
            RETURN user_has_permission(p_user_id, p_action || ':tools', v_tool_client);
        END IF;
    END IF;

    -- Default: deny access
    RETURN false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION user_can_access_tool IS 'Checks if a user can perform a specific action on a tool, considering ownership, role, and organization membership';

-- ============================================================================
-- CREATE HELPER FUNCTION: Get user's accessible tools
-- ============================================================================

CREATE OR REPLACE FUNCTION get_user_tools(
    p_user_id UUID,
    p_include_public BOOLEAN DEFAULT false
) RETURNS TABLE(
    project_id UUID,
    project_name VARCHAR(255),
    project_slug VARCHAR(255),
    user_id UUID,
    client_id UUID,
    is_public BOOLEAN,
    access_level VARCHAR(50)
) AS $$
DECLARE
    v_user_role VARCHAR(50);
    v_user_clients UUID[];
BEGIN
    -- Get user role and client memberships
    SELECT u.role, array_agg(ctm.client_id)
    INTO v_user_role, v_user_clients
    FROM users u
    LEFT JOIN client_team_members ctm ON ctm.user_id = u.id
    WHERE u.id = p_user_id
    GROUP BY u.id, u.role;

    -- Superadmin sees ALL tools
    IF v_user_role = 'superadmin' THEN
        RETURN QUERY
        SELECT
            p.id,
            p.name,
            p.slug,
            p.user_id,
            p.client_id,
            p.is_public,
            'superadmin'::VARCHAR(50) as access_level
        FROM projects p
        ORDER BY p.created_at DESC;
        RETURN;
    END IF;

    -- Admin sees all tools in their organization(s)
    IF v_user_role = 'admin' THEN
        RETURN QUERY
        SELECT
            p.id,
            p.name,
            p.slug,
            p.user_id,
            p.client_id,
            p.is_public,
            CASE
                WHEN p.user_id = p_user_id THEN 'owner'
                ELSE 'admin'
            END::VARCHAR(50) as access_level
        FROM projects p
        WHERE
            p.user_id = p_user_id  -- Own tools
            OR p.client_id = ANY(v_user_clients)  -- Organization tools
            OR (p.is_public = true AND p_include_public = true)  -- Public tools if requested
        ORDER BY p.created_at DESC;
        RETURN;
    END IF;

    -- Regular user sees only their own tools (and public if requested)
    RETURN QUERY
    SELECT
        p.id,
        p.name,
        p.slug,
        p.user_id,
        p.client_id,
        p.is_public,
        CASE
            WHEN p.user_id = p_user_id THEN 'owner'
            ELSE 'public'
        END::VARCHAR(50) as access_level
    FROM projects p
    WHERE
        p.user_id = p_user_id  -- Own tools
        OR (p.is_public = true AND p_include_public = true)  -- Public tools if requested
    ORDER BY p.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_user_tools IS 'Returns all tools accessible to a user based on ownership, role, and organization membership';

-- ============================================================================
-- CREATE VIEW: User Tool Access Summary
-- ============================================================================

CREATE OR REPLACE VIEW user_tool_permissions AS
SELECT
    u.id as user_id,
    u.email,
    u.role,
    p.id as tool_id,
    p.name as tool_name,
    p.slug as tool_slug,
    p.user_id as tool_owner_id,
    p.is_public,
    CASE
        WHEN u.role = 'superadmin' THEN true
        WHEN p.user_id = u.id THEN true
        WHEN u.role = 'admin' AND p.client_id IN (
            SELECT client_id FROM client_team_members WHERE user_id = u.id
        ) THEN true
        ELSE false
    END as can_view,
    CASE
        WHEN u.role = 'superadmin' THEN true
        WHEN p.user_id = u.id THEN true
        WHEN u.role = 'admin' AND p.client_id IN (
            SELECT client_id FROM client_team_members WHERE user_id = u.id
        ) THEN true
        ELSE false
    END as can_edit,
    CASE
        WHEN u.role = 'superadmin' THEN true
        WHEN p.user_id = u.id THEN EXISTS(
            SELECT 1 FROM role_permissions rp
            JOIN permissions perm ON perm.id = rp.permission_id
            WHERE rp.role = u.role AND perm.name = 'delete:tools'
        )
        WHEN u.role = 'admin' AND p.client_id IN (
            SELECT client_id FROM client_team_members WHERE user_id = u.id
        ) THEN true
        ELSE false
    END as can_delete,
    CASE
        WHEN u.role = 'superadmin' THEN 'superadmin'
        WHEN p.user_id = u.id THEN 'owner'
        WHEN u.role = 'admin' THEN 'admin'
        WHEN p.is_public = true THEN 'public'
        ELSE 'no_access'
    END as access_level
FROM users u
CROSS JOIN projects p;

COMMENT ON VIEW user_tool_permissions IS 'Materialized view showing user access levels for all tools (useful for admin dashboards)';

-- ============================================================================
-- CREATE INDEXES FOR PERFORMANCE
-- ============================================================================

-- Index for tool ownership queries
CREATE INDEX IF NOT EXISTS idx_projects_user_id_created ON projects(user_id, created_at DESC);

-- Index for client-scoped tool queries
CREATE INDEX IF NOT EXISTS idx_projects_client_id ON projects(client_id) WHERE client_id IS NOT NULL;

-- Index for public tool queries
CREATE INDEX IF NOT EXISTS idx_projects_public ON projects(is_public) WHERE is_public = true;

-- Composite index for permission lookups
CREATE INDEX IF NOT EXISTS idx_role_permissions_role_permission ON role_permissions(role, permission_id);

-- ============================================================================
-- SAMPLE QUERIES FOR TESTING
-- ============================================================================

-- Test 1: Check if a specific user can edit a specific tool
-- SELECT user_can_access_tool(
--     '00000000-0000-0000-0000-000000000001'::uuid,  -- user_id
--     '00000000-0000-0000-0000-000000000002'::uuid,  -- tool_id
--     'edit'  -- action
-- );

-- Test 2: Get all tools accessible to a user
-- SELECT * FROM get_user_tools('00000000-0000-0000-0000-000000000001'::uuid, true);

-- Test 3: View permission summary for a user
-- SELECT * FROM user_tool_permissions
-- WHERE user_id = '00000000-0000-0000-0000-000000000001'::uuid
-- AND can_edit = true;

-- ============================================================================
-- MIGRATION COMPLETE
-- ============================================================================

DO $$
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Prompt Engineer v3.5.0 Permissions Migration Complete';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Added 14 new permissions:';
    RAISE NOTICE '  - analyze:tools, optimize:tools, enable:tools';
    RAISE NOTICE '  - export:tools, clone:tools';
    RAISE NOTICE '  - Template management (4 permissions)';
    RAISE NOTICE '  - Field permissions (2 permissions)';
    RAISE NOTICE '  - Calculation engine (2 permissions)';
    RAISE NOTICE '  - Advanced analytics (2 permissions)';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Assigned permissions to roles:';
    RAISE NOTICE '  - Admin: Full access to all PE features';
    RAISE NOTICE '  - User (free): Basic tool creation and viewing';
    RAISE NOTICE '  - Superadmin: Bypass all checks (implicit)';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Created helper functions:';
    RAISE NOTICE '  - user_can_access_tool(user_id, tool_id, action)';
    RAISE NOTICE '  - get_user_tools(user_id, include_public)';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Created views:';
    RAISE NOTICE '  - user_tool_permissions (access summary)';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Next steps:';
    RAISE NOTICE '  1. Update route middleware to use new permissions';
    RAISE NOTICE '  2. Implement frontend permission gates';
    RAISE NOTICE '  3. Test with different user roles';
    RAISE NOTICE '  4. Review audit logs for access patterns';
    RAISE NOTICE '========================================';
END $$;
